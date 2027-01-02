"""问渠虚拟实验室与学习平台对接（第 207 轮 E 段）：报告模板、在本机做的票据、本机交记录、上传 .wqlab。"""
from urllib.parse import parse_qs, urlparse

from tests.test_materials import login
from tests.test_webdocs import client  # noqa: F401  (fixture)


def test_vlab_report_open_ticket_and_records(client):  # noqa: F811
    # a web (non-bench) lab whose data tables carry {{slots}}; J1-6 was this example until 第 218 轮 made it a bench lab
    s = login(client, "s")
    r = client.get("/api/v1/reports/vlab/J8-2", headers=s).json()
    assert r["status"] == "new" and r["lab_url"] is None and {"s1", "k1"} <= set(r["slots"])
    assert client.get("/api/v1/reports/vlab/Z9-9", headers=s).json()["error"] == "not_found"
    t = login(client, "t")
    books = client.get("/api/v1/report-labs", headers=t).json()["books"]
    vl = next(b for b in books if b["book"] == "vlab")
    assert {x["lab"] for x in vl["labs"]} >= {"J1-1", "M2-7"}
    # 报告页“在本机做”
    u = urlparse(client.get("/api/v1/vlab/J8-2/open", headers=s).json()["url"])
    q = parse_qs(u.query)
    assert u.scheme == "wqlab" and q["lab"] == ["J8-2"] and q["t"][0]
    rec = {"n": 1, "lab": "J8.2", "time": "10:00:00", "scene": "六轴臂", "params": "s = 20°", "readings": "κ = 8.1",
           "values": {"s1": "10", "k1": "5.2", "s2": "20", "k2": "8.1"}, "at": 0}
    # 本机带票据交记录（不用登录）
    assert client.post("/api/v1/lab-records", json={"ticket": q["t"][0], "item": "J8-2", "record": rec}).json() == {"filled": 1}
    assert client.post("/api/v1/lab-records", json={"ticket": q["t"][0], "item": "M2-1", "record": rec}).status_code == 403
    assert client.post("/api/v1/lab-records", json={"ticket": "x" * 40, "item": "J8-2", "record": rec}).status_code == 401
    doc = client.get("/api/v1/reports/vlab/J8-2", headers=s).json()["doc"]
    t1 = next(b for b in doc["blocks"] if b.get("id") == "t1")
    assert t1["rows"][0][:2] == ["10", "5.2"] and t1["rows"][1][:2] == ["20", "8.1"]
    records = next(b for b in doc["blocks"] if b.get("records"))
    assert records["rows"][0][1].endswith("（本机）")
    # 断网时导出的 .wqlab 在报告页上传
    f = {"v": 1, "kind": "wqlab-records", "item": "J8-2", "records": [rec | {"values": {"s3": "30", "k3": "12.4"}}]}
    assert client.post("/api/v1/reports/vlab/J8-2/records", headers=s, json={"file": f}).json() == {"filled": 1}
    assert client.post("/api/v1/reports/vlab/M2-1/records", headers=s, json={"file": f}).json()["error"] == "bad_file"
    doc = client.get("/api/v1/reports/vlab/J8-2", headers=s).json()["doc"]
    assert next(b for b in doc["blocks"] if b.get("id") == "t1")["rows"][2][:2] == ["30", "12.4"]
    assert len(next(b for b in doc["blocks"] if b.get("records"))["rows"]) == 2
