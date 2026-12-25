"""Lab records on this computer (第 207 轮 E 段，细则第五节 3、7 条).

The lab kit sends a record ("记入报告": time, scene, parameters, readings, report values) to the portal, which hands it
to this module. A record is always kept here first (<data>/records/<ITEM>.jsonl). If the learning platform opened this
item with a ticket, the record is also sent to the platform; otherwise the student exports a .wqlab file and uploads it.

Nothing leaves this computer except a record sent with a platform ticket, and only to a platform address on the
allow-list (https, wenquestrobotics.com or a host named in WQLAB_PLATFORMS).
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
from pathlib import Path
from urllib.parse import urlparse

import httpx

ITEM = re.compile(r"^[A-Z]\d{1,2}-\d{1,2}$")
TICKET = re.compile(r"^[A-Za-z0-9_=.-]{20,2000}$")
MAX_RECORDS = 500                      # per item; older ones roll off
MAX_TEXT = 4000
MAX_VALUES = 200
TICKET_LIFE = 24 * 3600


def allowed_platform(url: str) -> str | None:
    """The platform base URL if it is one we may send to, else None."""
    try:
        u = urlparse(url)
    except ValueError:
        return None
    host = (u.hostname or "").lower()
    extra = {h.strip().lower() for h in os.environ.get("WQLAB_PLATFORMS", "").split(",") if h.strip()}
    if u.scheme != "https" or not host or u.username or u.password:
        return None
    if host == "wenquestrobotics.com" or host.endswith(".wenquestrobotics.com") or host in extra:
        return f"https://{host}" + (f":{u.port}" if u.port else "")
    return None


def clean(rec: dict) -> dict:
    """Keep only what the kit sends, as plain strings and numbers of bounded size."""
    def s(v):
        return str(v if v is not None else "")[:MAX_TEXT]
    vals = rec.get("values") if isinstance(rec.get("values"), dict) else {}
    values = {}
    for k, v in list(vals.items())[:MAX_VALUES]:
        if re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{0,40}", str(k)) and isinstance(v, (str, int, float)) and not isinstance(v, bool):
            values[str(k)] = v if isinstance(v, (int, float)) else s(v)[:200]
    return {"lab": s(rec.get("lab"))[:20], "time": s(rec.get("time"))[:20], "scene": s(rec.get("scene"))[:200],
            "params": s(rec.get("params")), "readings": s(rec.get("readings")), "values": values}


class Records:
    def __init__(self, data: Path):
        self.dir = data / "records"
        self.dir.mkdir(parents=True, exist_ok=True)
        self.tickets_path = data / "tickets.json"
        self.lock = threading.Lock()

    # ---------- tickets (from wqlab://open?lab=…&t=…&p=…) ----------
    def _tickets(self) -> dict:
        try:
            return json.loads(self.tickets_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def set_ticket(self, item: str, ticket: str, platform: str) -> bool:
        base = allowed_platform(platform)
        if not (ITEM.match(item) and TICKET.match(ticket) and base):
            return False
        with self.lock:
            t = self._tickets()
            t[item] = {"t": ticket, "p": base, "at": time.time()}
            self.tickets_path.write_text(json.dumps(t), encoding="utf-8")
        return True

    def ticket(self, item: str) -> dict | None:
        t = self._tickets().get(item)
        if t and time.time() - t.get("at", 0) < TICKET_LIFE and allowed_platform(t.get("p", "")):
            return t
        return None

    # ---------- records ----------
    def _path(self, item: str) -> Path:
        if not ITEM.match(item):
            raise ValueError("bad item")
        return self.dir / f"{item}.jsonl"

    def list(self, item: str) -> list[dict]:
        p = self._path(item)
        if not p.exists():
            return []
        out = []
        for line in p.read_text(encoding="utf-8").splitlines():
            try:
                out.append(json.loads(line))
            except ValueError:
                continue
        return out

    def _write(self, item: str, recs: list[dict]) -> None:
        recs = recs[-MAX_RECORDS:]
        tmp = self._path(item).with_suffix(".tmp")
        tmp.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in recs), encoding="utf-8")
        tmp.replace(self._path(item))

    def add(self, item: str, rec: dict, send=None) -> dict:
        r = clean(rec) | {"item": item, "at": time.time(), "source": "本机 local", "sent": False}
        with self.lock:
            recs = self.list(item)
            r["n"] = (recs[-1]["n"] + 1) if recs else 1
            recs.append(r)
            self._write(item, recs)
        t = self.ticket(item)
        if t:
            ok, msg = (send or post_to_platform)(t, item, r)
            with self.lock:
                recs = self.list(item)
                for x in recs:
                    if x.get("n") == r["n"]:
                        x["sent"], x["send_note"] = ok, msg
                        r = x
                self._write(item, recs)
        return r

    def clear(self, item: str) -> None:
        with self.lock:
            p = self._path(item)
            if p.exists():
                p.unlink()

    def export(self, item: str, version: str) -> dict:
        """The .wqlab file: everything the platform needs to fill the report, nothing about this computer."""
        recs = [{k: r[k] for k in ("n", "lab", "time", "scene", "params", "readings", "values", "at")} for r in self.list(item)]
        return {"v": 1, "kind": "wqlab-records", "item": item, "app": f"wqlab {version}", "created": time.time(), "records": recs}


def post_to_platform(t: dict, item: str, rec: dict) -> tuple[bool, str]:
    keep = ("n", "lab", "time", "scene", "params", "readings", "values", "at")
    body = {"ticket": t["t"], "item": item, "record": {k: rec[k] for k in keep}}
    try:
        r = httpx.post(f"{t['p']}/api/v1/lab-records", json=body, timeout=10)
    except httpx.HTTPError as e:
        return False, f"没连上学习平台，已存本机（{type(e).__name__}）"
    if r.status_code == 200:
        return True, "已交到学习平台"
    if r.status_code in (401, 403):
        return False, "平台票据过期或无效：请从平台报告页重新点“在本机做”，或导出记录上传"
    return False, f"平台没收下（{r.status_code}），已存本机"
