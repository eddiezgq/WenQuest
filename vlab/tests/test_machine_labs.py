"""Machine labs (第 210 轮): the scenario's truth agrees with the CAM job, the pages build and are served with their CSP."""
from pathlib import Path

from fastapi.testclient import TestClient

from wqlab import app as A
from wqlab import cam_api, machine_labs, pages, registry

ROOT = Path(__file__).resolve().parents[2]


def test_truth_matches_the_cam_job():
    """What the 3D machine shows (table frame) is what WenQuest CAM simulates (program frame + true work zero)."""
    job, T = cam_api.JOBS["cone5x"], machine_labs.TRUTH
    g = job["truth"]["g54_mm"]
    b, top = job["stock"]["box"], job["stock"].get("top", 0.0)
    assert T["stock"] == [b[0] + g[0], b[1] + g[1], top - job["stock"]["height"] + g[2], b[2] + g[0], b[3] + g[1], top + g[2]]
    cam_fix = sorted([f["box_mm"][0] + g[0], f["box_mm"][1] + g[1], f["box_mm"][2] + g[2],
                      f["box_mm"][3] + g[0], f["box_mm"][4] + g[1], f["box_mm"][5] + g[2]] for f in job["fixtures"])
    assert sorted(T["fixtures"]) == cam_fix
    assert T["tools"]["1"]["L"] == job["truth"]["tool_len_mm"]["1"]
    # operator's G54 = CAM work zero − reference point − gauge line (the controller's camEntries maps it back)
    assert T["g54fanuc"] == [g[0] - 300.0, g[1] - 250.0, g[2] - 150.0 - T["gauge"]]
    assert machine_labs.SETTER_BASE == -520.0


def test_machine_pages_build_and_carry_their_csp(tmp_path):
    cat = registry.load(ROOT)
    assert cat.items["M7-2"]["machine"] and cat.items["M7-2"]["status"] == "done"
    res = pages.build(cat, tmp_path, only=["M7-2", "M7-6"])
    assert res == {"M7-2": "built", "M7-6": "built"}
    html = (tmp_path / "M7-2.html").read_text(encoding="utf-8")
    assert 'data-machine="1"' in html[:200] and "WQCNCLAB.boot" in html and "WQCNC" in html
    assert "connect-src 'self'" in pages.page_csp(cat, html)
    assert pages.build(cat, tmp_path, only=["M7-2"]) == {"M7-2": "fresh"}


def test_machine_page_served(tmp_path):
    client = TestClient(A.create(ROOT, tmp_path))
    r = client.get("/lab/M7-6")
    assert r.status_code == 200 and "connect-src 'self'" in r.headers["content-security-policy"]
    assert client.get("/api/item/M7-2").json()["guide"]["原理"]
