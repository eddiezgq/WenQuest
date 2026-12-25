"""Lab records kept on this computer, exported as .wqlab, and sent to the platform only with a ticket (第 207 轮 E)."""
from pathlib import Path

from fastapi.testclient import TestClient

from wqlab import app as appmod
from wqlab import records

ROOT = Path(__file__).resolve().parents[2]
REC = {"type": "wq-lab-record", "lab": "J1.6", "time": "10:00:00", "scene": "齿轮油", "params": "d = 3.0 mm",
       "readings": "t = 2.91 s", "values": {"d1": "3.0", "t1": "2.91", "bad key": 1, "x": {"nested": 1}}}
H = {"X-WQLab": "1"}


def client(tmp_path):
    return TestClient(appmod.create(ROOT, tmp_path))


def test_record_kept_and_exported(tmp_path):
    c = client(tmp_path)
    r = c.post("/api/records/J1-6", json=REC, headers=H)
    assert r.status_code == 200 and r.json()["sent"] is False
    assert r.json()["values"] == {"d1": "3.0", "t1": "2.91"}          # only plain name → number/text pairs
    lst = c.get("/api/records/J1-6").json()
    assert len(lst["records"]) == 1 and lst["platform"] is None
    e = c.get("/api/records/J1-6/export")
    assert "attachment" in e.headers["content-disposition"]
    d = e.json()
    assert d["kind"] == "wqlab-records" and d["item"] == "J1-6" and d["records"][0]["values"]["t1"] == "2.91"
    assert "source" not in d["records"][0] and "send_note" not in d["records"][0]


def test_other_sites_cannot_write(tmp_path):
    c = client(tmp_path)
    assert c.post("/api/records/J1-6", json=REC).status_code == 403              # no X-WQLab header
    assert c.post("/api/tickets/J1-6", json={"t": "a" * 30, "p": "https://learn.wenquestrobotics.com"}).status_code == 403
    assert c.post("/api/records/Z9-9", json=REC, headers=H).status_code == 404
    assert c.post("/api/records/J1-6", json={"type": "other"}, headers=H).status_code == 400


def test_platform_allow_list():
    assert records.allowed_platform("https://learn.wenquestrobotics.com/x") == "https://learn.wenquestrobotics.com"
    for bad in ("http://learn.wenquestrobotics.com", "https://wenquestrobotics.com.evil.io", "https://evil.io",
                "https://user:pw@learn.wenquestrobotics.com", "javascript:alert(1)"):
        assert records.allowed_platform(bad) is None, bad


def test_ticket_sends_to_platform(tmp_path):
    c = client(tmp_path)
    assert c.post("/api/tickets/J1-6", json={"t": "evil-ticket-0123456789", "p": "https://evil.io"}, headers=H).status_code == 400
    ok = {"t": "tok-0123456789abcdefghij", "p": "https://learn.wenquestrobotics.com"}
    assert c.post("/api/tickets/J1-6", json=ok, headers=H).status_code == 200
    sent = []
    recs = c.app.state.records
    r = recs.add("J1-6", REC, send=lambda t, item, rec: (sent.append((t["p"], item, rec["values"])) or (True, "已交到学习平台")))
    assert r["sent"] is True and sent == [("https://learn.wenquestrobotics.com", "J1-6", {"d1": "3.0", "t1": "2.91"})]
    assert recs.ticket("J2-1") is None
