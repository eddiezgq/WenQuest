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


# ---------------------------------------------------------------- R16-3 出厂测试
def test_brake_specs_match_the_factory_joint_test():
    import yaml
    got = {}
    text = (ROOT / "factory" / "plants" / "wenquest-robot.yaml").read_text(encoding="utf-8")
    for size in ("L", "M", "S"):
        i = text.rindex(f"- item: WQJ-{size}")          # the joint-test block (the last mention)
        line = next(ln for ln in text[i:].splitlines() if "code: brake_hold" in ln)
        d = yaml.safe_load(line.strip()[2:])
        got[size] = tuple(float(d[k]) for k in ("nominal", "lo", "hi", "sigma"))
    assert got == RA.BRAKE


def test_repeatability_needs_static_averaging():
    """single tracker shots scatter as much as the robot does: RP measured that way fails; static averaging passes"""
    q = [-9.0, -96.0, 105.0, -99.0, -90.0, -9.0]
    def rp(mode):
        P = np.array([to_base(RA.iso_read(SERIAL, q, 0, c, mode, 1.0)["tracker_mm"]) for c in range(30)])
        dist = np.linalg.norm(P - P.mean(0), axis=1)
        return dist.mean() + 3 * dist.std(ddof=1)
    assert rp("static") <= RA.REPEAT[2] < rp("single")


def test_iso_points_in_the_cube():
    P = np.asarray(RA.iso_points())
    assert np.allclose(P[0], RA.CUBE["center"])
    assert np.allclose(np.abs(P[1:] - P[0]), RA.CUBE["side"] / 2 * 0.8)


def test_torque_monitor_trips_without_the_payload():
    ok = RA.runin(SERIAL, 5.0)
    assert ok["trip"] is None and ok["pass"] is True and len(ok["series"]["q"]) == 6
    bad = RA.runin(SERIAL, 0.0)
    assert bad["trip"]["joint"] == "J2" and bad["pass"] is None


def test_worn_brake_fails_and_a_new_motor_passes():
    assert all(RA.brake(SERIAL, j)["pass"] for j in range(1, 7))
    assert not RA.brake(SERIAL, 2, [2, 35])["pass"]
    assert RA.brake(SERIAL, 2, [2, 35], replaced=True)["pass"]
