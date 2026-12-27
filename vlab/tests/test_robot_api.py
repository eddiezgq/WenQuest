"""Robot labs (第 212 轮): tracker readings and identification use the factory's calibration model."""
import math
from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient

from wqlab import app as A
from wqlab import robot_api as RA

ROOT = Path(__file__).resolve().parents[2]
SERIAL = "CR5-2612-0007"


def to_base(p_tr):
    R = RA._rot(RA.TRACKER["yaw_deg"], RA.TRACKER["tilt_deg"])
    return R @ np.asarray(p_tr) + np.asarray(RA.TRACKER["xyz"])


def test_readings_are_in_the_tracker_frame_and_the_nests_give_the_base():
    r = RA.nest("N1", 0)["tracker_mm"]
    assert np.linalg.norm(to_base(r) - np.asarray(RA.NESTS["N1"])) < 0.1
    assert np.linalg.norm(np.asarray(r) - np.asarray(RA.NESTS["N1"])) > 500      # not the base frame itself


def test_calibration_with_spread_poses_passes_and_clustered_fails():
    C = RA.calib()
    def run(n, spread, tool=None):
        Q = RA.poses(SERIAL, n, spread)
        M = [to_base(RA.measure(SERIAL, q, k)["tracker_mm"]) for k, q in enumerate(Q)]
        idf = RA.identify(Q, M, tool)
        V = RA.verify_poses(SERIAL)
        MV = [to_base(RA.measure(SERIAL, q, 1000 + k)["tracker_mm"]) for k, q in enumerate(V)]
        return idf, RA.verify(SERIAL, MV, None, tool), RA.verify(SERIAL, MV, idf["p"], tool)
    idf, before, after = run(30, "full")
    assert idf["rank"] == C.structural_rank() and idf["cond"] < 100
    assert before["mean_mm"] > 0.5 and after["pass"] and after["mean_mm"] < 0.25
    idf2, _, after2 = run(8, "cluster")
    assert idf2["cond"] > idf["cond"] * 5
    assert after2["mean_mm"] > after["mean_mm"]
    _, _, after3 = run(30, "full", tool=[0.0, 0.0, 100.0])        # forgot the tool's 50 mm sideways offset on the pendant
    assert not after3["pass"]


def test_endpoints_need_the_lab_header():
    client = TestClient(A.create(ROOT, Path("/tmp/wqlab-test-robot")))
    assert client.post("/api/robot/measure", json={"serial": SERIAL, "q": [0, -90, 90, -90, -90, 0]}).status_code == 403
    r = client.post("/api/robot/measure", json={"serial": SERIAL, "q": [0, -90, 90, -90, -90, 0], "k": 3}, headers={"x-wqlab": "1"})
    assert r.status_code == 200 and len(r.json()["tracker_mm"]) == 3
    assert client.get("/api/robot/nominal").json()["limit_mm"] == RA.calib().LIMIT_MM
    assert math.isclose(client.get("/api/robot/nominal").json()["tool_mm"][0], 50.0)
