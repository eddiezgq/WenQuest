"""问渠虚拟实验室与学习平台对接（第 207 轮 E 段）：报告模板、在本机做的票据、本机交记录、上传 .wqlab。"""
from urllib.parse import parse_qs, urlparse

from tests.test_materials import login
from tests.test_webdocs import client  # noqa: F401  (fixture)


def test_vlab_report_open_ticket_and_records(client):  # noqa: F811
    s = login(client, "s")
    r = client.get("/api/v1/reports/vlab/J1-6", headers=s).json()
    assert r["status"] == "new" and r["lab_url"] is None and {"d1", "t1"} <= set(r["slots"])
    assert client.get("/api/v1/reports/vlab/Z9-9", headers=s).json()["error"] == "not_found"
    t = login(client, "t")
    books = client.get("/api/v1/report-labs", headers=t).json()["books"]
    vl = next(b for b in books if b["book"] == "vlab")
    assert {x["lab"] for x in vl["labs"]} >= {"J1-1", "M2-7"}
    # 报告页“在本机做”
    u = urlparse(client.get("/api/v1/vlab/J1-6/open", headers=s).json()["url"])
    q = parse_qs(u.query)
    assert u.scheme == "wqlab" and q["lab"] == ["J1-6"] and q["t"][0]
    rec = {"n": 1, "lab": "J1.6", "time": "10:00:00", "scene": "减速器齿轮油", "params": "d = 3.0 mm", "readings": "t = 2.91 s",
           "values": {"d1": "2.0", "t1": "6.26", "d2": "3.0", "t2": "2.91"}, "at": 0}
    # 本机带票据交记录（不用登录）
    assert client.post("/api/v1/lab-records", json={"ticket": q["t"][0], "item": "J1-6", "record": rec}).json() == {"filled": 1}
    assert client.post("/api/v1/lab-records", json={"ticket": q["t"][0], "item": "M2-1", "record": rec}).status_code == 403
    assert client.post("/api/v1/lab-records", json={"ticket": "x" * 40, "item": "J1-6", "record": rec}).status_code == 401
    doc = client.get("/api/v1/reports/vlab/J1-6", headers=s).json()["doc"]
    t1 = next(b for b in doc["blocks"] if b.get("id") == "t1")
    assert t1["rows"][0][:2] == ["2.0", "6.26"] and t1["rows"][1][:2] == ["3.0", "2.91"]
    records = next(b for b in doc["blocks"] if b.get("records"))
    assert records["rows"][0][1].endswith("（本机）")
    # 断网时导出的 .wqlab 在报告页上传
    f = {"v": 1, "kind": "wqlab-records", "item": "J1-6", "records": [rec | {"values": {"d3": "4.0", "t3": "1.73"}}]}
    assert client.post("/api/v1/reports/vlab/J1-6/records", headers=s, json={"file": f}).json() == {"filled": 1}
    assert client.post("/api/v1/reports/vlab/M2-1/records", headers=s, json={"file": f}).json()["error"] == "bad_file"
    doc = client.get("/api/v1/reports/vlab/J1-6", headers=s).json()["doc"]
    assert next(b for b in doc["blocks"] if b.get("id") == "t1")["rows"][2][:2] == ["4.0", "1.73"]
    assert len(next(b for b in doc["blocks"] if b.get("records"))["rows"]) == 2
