"""第 191 轮：课程完成 → 企业质量 ERP 的培训记录。假 Moodle（待发表）+ 本地假质量 ERP，不联网。"""
import asyncio
import json
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import httpx
import pytest

from app import main
from app.moodle import MoodleClient
from tests import test_accounts as ta
from tests.test_accounts import (
    client,  # noqa: F401  (the fixture: fake Moodle accounts)
)
from tests.test_materials import BASE
from tests.test_orgs import admin, login

ERP = "https://qms.acme.example"
TOKEN = "wqo_test_token_7f3a"


class World:
    """Moodle's notes, the sync switch, and what the ERP received / will answer."""

    def __init__(self):
        self.notes: list[dict] = []
        self.sync = False
        self.acked: list[int] = []
        self.got: list[dict] = []
        self.answers: list = []          # next answers of the ERP: a status code or "down"

    def handler(self, request: httpx.Request) -> httpx.Response:
        url = urlparse(str(request.url))
        if str(request.url).startswith(ERP):
            assert url.path == "/api/integration/v1/training"
            ans = self.answers.pop(0) if self.answers else 202
            if ans == "down":
                raise httpx.ConnectError("refused")
            self.got.append({"auth": request.headers.get("authorization"), "body": json.loads(request.content)})
            body = {"detail": "person: unknown email"} if ans == 422 else {"id": len(self.got), "status": "waiting"}
            return httpx.Response(ans, json=body)
        q = parse_qs(url.query)
        fn = q.get("wsfunction", [""])[0]
        if fn.startswith("local_wenquest_training_"):
            assert q["wstoken"][0] == ta.ac.hashlib.sha256(
                ("wq-accounts:" + main.state.settings.secret_key).encode()).hexdigest()[:32]
            body = {k: v[0] for k, v in parse_qs(request.content.decode()).items()}
            if fn.endswith("_sync"):
                self.sync = body["enabled"] == "1"
                if not self.sync:
                    self.notes.clear()
                return httpx.Response(200, json={"enabled": self.sync})
            if fn.endswith("_pending"):
                return httpx.Response(200, json={"items": list(self.notes)})
            if fn.endswith("_ack"):
                ids = {int(v) for k, v in body.items() if k.startswith("ids")}
                self.acked += sorted(ids)
                self.notes = [n for n in self.notes if n["id"] not in ids]
                return httpx.Response(200, json={"removed": len(ids)})
        return ta.moodle(request)

    def complete(self, nid, completionid, email, grade=""):
        """What the observer notes in Moodle (only while the switch is on)."""
        if self.sync:
            self.notes.append({"id": nid, "completionid": completionid, "email": email, "fullname": "Lee Warehouse",
                               "course": "Receiving inspection basics", "shortname": "WQ-QA-101",
                               "timecompleted": 1765800000, "grade": grade})


@pytest.fixture
def w(client, tmp_path, monkeypatch):  # noqa: F811
    monkeypatch.setattr(main.state.settings, "data_dir", str(tmp_path / "data"))
    world = World()
    main.state.http = httpx.AsyncClient(transport=httpx.MockTransport(world.handler))
    main.state.moodle = MoodleClient(BASE, "moodle_mobile_app", main.state.http)
    world.c = client
    return world


def connect(w, domain="acme.example", token=TOKEN):
    r = w.c.post("/api/v1/admin/training-erp", headers=admin(w.c),
                 json={"name": "Acme 质量 ERP", "url": ERP + "/", "token": token, "domain": domain})
    assert r.status_code == 200, r.text
    return r.json()


def tick(force=True):
    return asyncio.run(main.training_tick(force_pull=force))


def test_admin_only_and_us_only(w, monkeypatch):
    body = {"name": "x", "url": ERP, "token": TOKEN, "domain": "acme.example"}
    assert w.c.post("/api/v1/admin/training-erp", json=body).status_code in (401, 403)
    assert w.c.post("/api/v1/admin/training-erp", json=body, headers=login(w.c, "t@school.org")).status_code == 403
    assert w.c.post("/api/v1/admin/training-erp", json=body | {"url": "http://x.example"},
                    headers=admin(w.c)).status_code == 400
    assert w.c.post("/api/v1/admin/training-erp", json=body | {"domain": "not a domain"},
                    headers=admin(w.c)).status_code == 400
    monkeypatch.setattr(main.state.settings, "region", "cn")
    assert w.c.get("/api/v1/admin/training-erp", headers=admin(w.c)).status_code == 404
    assert tick() == {}


def test_nothing_noted_without_a_connection(w):
    w.complete(1, 501, "lee@acme.example")
    assert w.notes == [] and not w.sync
    assert tick() == {"pulled": 0, "sent": 0, "retry": 0, "failed": 0}
    assert w.got == []


def test_send_fields_token_and_once_only(w):
    out = connect(w)
    assert out["token"] == "…7f3a" and TOKEN not in json.dumps(out) and w.sync       # switched on in Moodle
    db = Path(main.state.settings.data_dir) / "training.db"
    assert TOKEN.encode() not in db.read_bytes()                                      # stored encrypted
    w.complete(1, 501, "Lee@Acme.Example", grade="92.0")
    w.complete(2, 502, "sam@other.example")                                           # not a connected company
    w.complete(3, 503, "kim@plant2.acme.example", grade="87.5")                       # a subdomain counts
    assert tick() == {"pulled": 2, "sent": 2, "retry": 0, "failed": 0}
    assert w.notes == [] and w.acked == [1, 2, 3]
    assert [g["auth"] for g in w.got] == ["Bearer " + TOKEN] * 2
    assert w.got[0]["body"] == {"person": "Lee@Acme.Example", "name": "Lee Warehouse",
                                "course": "Receiving inspection basics", "course_id": "WQ-QA-101",
                                "completed_on": "2025-12-15", "grade": 92}
    assert w.got[1]["body"]["grade"] == 87.5 and "valid_until" not in w.got[1]["body"]
    # the same Moodle completion record again (e.g. the ack was lost): not sent twice
    w.notes.append({"id": 9, "completionid": 501, "email": "lee@acme.example", "fullname": "x", "course": "x",
                    "shortname": "x", "timecompleted": 1765800000, "grade": ""})
    assert tick() == {"pulled": 0, "sent": 0, "retry": 0, "failed": 0} and len(w.got) == 2 and w.notes == []
    lst = w.c.get("/api/v1/admin/training-erp", headers=admin(w.c)).json()
    assert lst["connections"][0]["sent"] == 2 and lst["failed"] == []


def test_no_grade_no_grade_field(w):
    connect(w)
    w.complete(1, 601, "lee@acme.example")
    tick()
    assert "grade" not in w.got[0]["body"]


def test_retry_then_give_up_and_resend(w, monkeypatch):
    connect(w)
    clock = [1_000_000.0]
    monkeypatch.setattr("app.training_sync.time.time", lambda: clock[0])
    w.complete(1, 701, "lee@acme.example")
    w.answers = ["down", 503, 500, "down"]
    assert tick()["retry"] == 1                       # 1st failure → in 1 min
    assert tick(False) == {"pulled": 0, "sent": 0, "retry": 0, "failed": 0}          # not yet due
    for wait, st in ((60, "retry"), (300, "retry"), (1800, "failed")):
        clock[0] += wait
        assert tick(False)[st] == 1
    lst = w.c.get("/api/v1/admin/training-erp", headers=admin(w.c)).json()
    assert len(lst["failed"]) == 1 and lst["failed"][0]["attempts"] == 4 and "ConnectError" in lst["failed"][0]["error"]
    clock[0] += 99999
    n0 = len(w.got)                                                                    # the 503 and the 500
    assert n0 == 2 and tick(False)["failed"] == 0 and len(w.got) == n0                # given up stays given up
    iid = lst["failed"][0]["id"]
    r = w.c.post(f"/api/v1/admin/training-erp/items/{iid}/resend", headers=admin(w.c)).json()
    assert r["status"] == "sent" and len(w.got) == n0 + 1
    assert w.c.post(f"/api/v1/admin/training-erp/items/{iid}/resend", headers=admin(w.c)).status_code == 404


@pytest.mark.parametrize("code,err", [(401, "token_refused"), (403, "scope_refused"), (422, "rejected")])
def test_refusals_are_not_retried(w, code, err):
    connect(w)
    w.complete(1, 801, "lee@acme.example")
    w.answers = [code]
    assert tick()["failed"] == 1
    f = w.c.get("/api/v1/admin/training-erp", headers=admin(w.c)).json()["failed"][0]
    assert f["attempts"] == 1 and err in f["error"]
    if code == 422:
        assert "unknown email" in f["error"]


def test_disconnect_switches_off_and_drops_unsent(w):
    a = connect(w)
    b = connect(w, domain="beta.example")
    assert w.c.post("/api/v1/admin/training-erp", headers=admin(w.c),
                    json={"name": "x", "url": ERP, "token": TOKEN, "domain": "beta.example"}).status_code == 409
    w.complete(1, 901, "lee@acme.example")
    w.answers = ["down"]
    tick()
    assert w.c.delete(f"/api/v1/admin/training-erp/{a['id']}", headers=admin(w.c)).status_code == 200
    assert w.sync                                                                      # beta still connected
    lst = w.c.get("/api/v1/admin/training-erp", headers=admin(w.c)).json()
    assert [x["domain"] for x in lst["connections"]] == ["beta.example"]
    assert w.c.delete(f"/api/v1/admin/training-erp/{b['id']}", headers=admin(w.c)).status_code == 200
    assert not w.sync
    w.complete(2, 902, "x@beta.example")
    assert w.notes == [] and tick()["pulled"] == 0
