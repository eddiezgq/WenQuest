"""第 191 轮：课程完成 → 企业质量 ERP 的培训记录（wenquest-ops docs/integration-api.md 第 4 章）。

The platform administrator connects a company's quality ERP: a name, its address, a token with the scope
training:send (wqo_...), and the email domain of the company's people (acme.com). From then on, when someone whose
login email is in that domain completes a course, the ERP gets

  POST <address>/api/integration/v1/training
  {"person": email, "name": full name, "course": course name, "course_id": short name,
   "completed_on": "YYYY-MM-DD", "grade": course total in % (only if there is one)}

and a person there accepts it into the training register. Nothing else about the learner is sent. The platform has
no course validity and no certificates yet, so valid_until and certificate are not sent.

How a completion gets here: the local_wenquest observer notes it in Moodle (only while training_sync is on, which this
module switches on while at least one ERP is connected). Every five minutes the gateway fetches the notes with the
wqservice account, stores them in its own queue (training.db) and acknowledges them, which removes them in Moodle.
One Moodle completion record is sent once. A failed send is retried after 1, 5 and 30 minutes; refusals the ERP
means (400, 401, 403, 413, 422) are not retried. What is given up is listed for the administrator, who may send it
again.

  GET    /api/v1/admin/training-erp                    connections (token shown as its last 4) and what failed
  POST   /api/v1/admin/training-erp                    connect one
  DELETE /api/v1/admin/training-erp/{cid}              disconnect (its unsent items are dropped)
  POST   /api/v1/admin/training-erp/items/{iid}/resend send a given-up item again

US server only: on a China server (region cn) learner data does not leave the country, and these answer 404.
The token is kept encrypted with the server's secret key; it is never logged or shown again.
"""

import asyncio
import base64
import hashlib
import json
import logging
import re
import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends
from pydantic import BaseModel, Field

from .moodle import EngineError
from .session import Session

log = logging.getLogger("wenquest.training")

RETRY = (60, 300, 1800)           # after the 1st, 2nd and 3rd failure; the 4th gives up
PULL_EVERY = 300
FINAL = {400: "bad_request", 401: "token_refused", 403: "scope_refused", 413: "too_large", 422: "rejected"}
PATH = "/api/integration/v1/training"
DOMAIN_RE = re.compile(r"^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")


class ConnIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    url: str = Field(min_length=8, max_length=300)
    token: str = Field(min_length=8, max_length=300)
    domain: str = Field(min_length=3, max_length=253)


def payload(row: dict) -> dict:
    """The training record for one completion fetched from Moodle."""
    day = datetime.fromtimestamp(int(row["timecompleted"]), timezone.utc).date().isoformat()
    out = {"person": row["email"], "name": row["fullname"], "course": row["course"], "course_id": row["shortname"],
           "completed_on": day}
    g = str(row.get("grade") or "").strip()
    if g:
        try:
            v = float(g)
            out["grade"] = int(v) if v.is_integer() else v
        except ValueError:
            pass
    return out


def register(app, m) -> None:
    state = m.state
    last_pull = {"t": 0.0}

    def us() -> bool:
        return state.settings.region.strip().lower() != "cn"

    def need_us() -> None:
        if not us():
            raise EngineError("not_found", "only on the US server", 404)

    def fernet() -> Fernet:
        key = hashlib.sha256(("wq-training:" + state.settings.secret_key).encode()).digest()
        return Fernet(base64.urlsafe_b64encode(key))

    def db() -> sqlite3.Connection:
        d = Path(state.settings.data_dir)
        d.mkdir(parents=True, exist_ok=True)
        c = sqlite3.connect(str(d / "training.db"), isolation_level=None)
        c.row_factory = sqlite3.Row
        c.execute("""create table if not exists conn(id integer primary key autoincrement, name text, url text, token text,
                     last4 text, domain text unique, created integer)""")
        c.execute("""create table if not exists item(id integer primary key, completionid integer unique, conn_id integer,
                     payload text, status text, attempts integer default 0, next_at integer default 0, error text,
                     sent_at integer, created integer)""")
        return c

    def conns(c) -> list[dict]:
        return [dict(r) for r in c.execute("select * from conn order by id")]

    def match(cs: list[dict], email: str) -> dict | None:
        dom = email.rsplit("@", 1)[-1].strip().lower() if "@" in email else ""
        for x in cs:
            if dom == x["domain"] or dom.endswith("." + x["domain"]):
                return x
        return None

    async def switch(on: bool) -> None:
        await m.accounts_svc("local_wenquest_training_sync", enabled=1 if on else 0)

    # ------------------------------------------------------------------ the sender

    async def pull() -> int:
        """Fetch completions noted in Moodle, keep the ones for a connected company, acknowledge them all."""
        with db() as c:
            cs = conns(c)
        if not cs:
            return 0
        r = await m.accounts_svc("local_wenquest_training_pending", limit=200)
        items = r.get("items") or []
        if not items:
            return 0
        now = int(time.time())
        kept = 0
        with db() as c:
            for it in items:
                x = match(cs, it.get("email") or "")
                if x is None:
                    continue                      # not someone of a connected company: nothing to send
                cur = c.execute("insert or ignore into item(completionid, conn_id, payload, status, next_at, created) "
                                "values(?,?,?,?,?,?)",
                                (int(it["completionid"]), x["id"], json.dumps(payload(it), ensure_ascii=False),
                                 "queued", now, now))
                kept += cur.rowcount
        params = {f"ids[{i}]": int(it["id"]) for i, it in enumerate(items)}
        await m.accounts_svc("local_wenquest_training_ack", **params)
        return kept

    async def send_one(x: dict, row: sqlite3.Row) -> tuple[str, str]:
        """Post one record. Returns (status, error): sent, retry or failed."""
        try:
            token = fernet().decrypt(x["token"].encode()).decode()
        except InvalidToken:
            return "failed", "token_unreadable"
        try:
            resp = await state.http.post(x["url"].rstrip("/") + PATH, json=json.loads(row["payload"]),
                                         headers={"Authorization": f"Bearer {token}"}, timeout=20)
        except httpx.HTTPError as exc:
            return "retry", f"no_answer: {type(exc).__name__}"
        if 200 <= resp.status_code < 300:
            return "sent", ""
        detail = ""
        try:
            detail = str((resp.json() or {}).get("detail") or "")[:300]
        except ValueError:
            pass
        if resp.status_code in FINAL:
            return "failed", f"{resp.status_code} {FINAL[resp.status_code]}" + (f": {detail}" if detail else "")
        return "retry", f"{resp.status_code}" + (f": {detail}" if detail else "")

    async def push() -> dict:
        now = int(time.time())
        out = {"sent": 0, "retry": 0, "failed": 0}
        with db() as c:
            cs = {x["id"]: x for x in conns(c)}
            due = list(c.execute("select * from item where status in ('queued','retry') and next_at<=? order by id",
                                 (now,)))
        for row in due:
            x = cs.get(row["conn_id"])
            if x is None:
                continue
            st, err = await send_one(x, row)
            n = row["attempts"] + 1
            if st == "retry" and n > len(RETRY):
                st = "failed"
            nxt = now + RETRY[n - 1] if st == "retry" else 0
            with db() as c:
                c.execute("update item set status=?, attempts=?, next_at=?, error=?, sent_at=? where id=?",
                          (st, n, nxt, err, now if st == "sent" else None, row["id"]))
            if st != "sent":
                log.warning("training record %s to %s: %s", row["completionid"], x["name"], err)
            out[st] += 1
        return out

    async def tick(force_pull: bool = False) -> dict:
        if not us():
            return {}
        got = 0
        if force_pull or time.time() - last_pull["t"] >= PULL_EVERY:
            last_pull["t"] = time.time()
            got = await pull()
        return {"pulled": got, **(await push())}

    async def loop() -> None:
        while True:
            await asyncio.sleep(60)
            try:
                await tick()
            except Exception:  # keep the loop alive
                log.exception("training records: send failed")

    m.training_tick = tick
    m.training_loop = loop

    # ------------------------------------------------------------------ administration

    def out_conn(x: dict, c) -> dict:
        cnt = {r[0]: r[1] for r in c.execute("select status, count(*) from item where conn_id=? group by status",
                                             (x["id"],))}
        return {"id": x["id"], "name": x["name"], "url": x["url"], "domain": x["domain"], "token": "…" + x["last4"],
                "created": x["created"], "sent": cnt.get("sent", 0), "waiting": cnt.get("queued", 0) + cnt.get("retry", 0),
                "failed": cnt.get("failed", 0)}

    @app.get("/api/v1/admin/training-erp")
    async def list_conns(sess: Annotated[Session, Depends(m.current)]):
        need_us()
        await m.accounts_require_admin(sess)
        with db() as c:
            cs = [out_conn(x, c) for x in conns(c)]
            failed = []
            for r in c.execute("select * from item where status='failed' order by id desc limit 200"):
                p = json.loads(r["payload"])
                failed.append({"id": r["id"], "conn_id": r["conn_id"], "person": p["person"], "course": p["course"],
                               "completed_on": p["completed_on"], "attempts": r["attempts"], "error": r["error"]})
        return {"connections": cs, "failed": failed}

    @app.post("/api/v1/admin/training-erp")
    async def add_conn(body: ConnIn, sess: Annotated[Session, Depends(m.current)]):
        need_us()
        await m.accounts_require_admin(sess)
        url = body.url.strip().rstrip("/")
        if not (re.match(r"^https://[^\s/]+", url) or re.match(r"^http://(localhost|127\.0\.0\.1)(:\d+)?(/|$)", url)):
            raise EngineError("bad_url", "the address must start with https:// (http:// only for this machine)", 400)
        dom = body.domain.strip().lower().lstrip("@")
        if not DOMAIN_RE.match(dom):
            raise EngineError("bad_domain", "an email domain such as acme.com", 400)
        tok = body.token.strip()
        with db() as c:
            if c.execute("select 1 from conn where domain=?", (dom,)).fetchone():
                raise EngineError("domain_taken", "this email domain is already connected", 409)
            first = not conns(c)
        if first:
            await switch(True)            # first, so a Moodle that cannot be reached leaves nothing half done
        with db() as c:
            cur = c.execute("insert into conn(name, url, token, last4, domain, created) values(?,?,?,?,?,?)",
                            (body.name.strip(), url, fernet().encrypt(tok.encode()).decode(), tok[-4:], dom,
                             int(time.time())))
            x = dict(c.execute("select * from conn where id=?", (cur.lastrowid,)).fetchone())
            return out_conn(x, c)

    @app.delete("/api/v1/admin/training-erp/{cid}")
    async def remove_conn(cid: int, sess: Annotated[Session, Depends(m.current)]):
        need_us()
        await m.accounts_require_admin(sess)
        with db() as c:
            if not c.execute("select 1 from conn where id=?", (cid,)).fetchone():
                raise EngineError("not_found", "no such connection", 404)
            c.execute("delete from item where conn_id=? and status!='sent'", (cid,))
            c.execute("delete from conn where id=?", (cid,))
            left = bool(conns(c))
        if not left:
            await switch(False)
        return {"removed": cid}

    @app.post("/api/v1/admin/training-erp/items/{iid}/resend")
    async def resend(iid: int, sess: Annotated[Session, Depends(m.current)]):
        need_us()
        await m.accounts_require_admin(sess)
        with db() as c:
            r = c.execute("select * from item where id=?", (iid,)).fetchone()
            if not r or r["status"] != "failed":
                raise EngineError("not_found", "no such given-up record", 404)
            c.execute("update item set status='queued', attempts=0, next_at=0, error=NULL where id=?", (iid,))
        res = await push()
        with db() as c:
            st = c.execute("select status, error from item where id=?", (iid,)).fetchone()
        return {"status": st["status"], "error": st["error"], "run": res}
