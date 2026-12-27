"""Robot labs (第 212 轮，虚拟实验室样板二): the laser tracker and the identification, computed with the digital factory's own
calibration model (factory/digital/sim/calib.py — nominal DH, each robot's "true" deviations by serial number, tracker
noise, 24-parameter identification). The lab page never sees the truth; it asks this server for readings.

Readings come in the tracker's own frame, as a real tracker gives them: base → tracker is a fixed placement of the tracker
on its tripod (示例值). The student builds the base frame from three reference nests on the stand top and the page turns
every reading into base coordinates with it — a wrong base frame spoils the calibration, as it would on the shop floor.
"""
from __future__ import annotations

import math
import sys
import threading
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
_LOCK = threading.Lock()
_C = None

# the tracker on its tripod (base frame, mm / deg) and the three reference nests on the stand top (base frame, mm) — 示例值
TRACKER = {"xyz": [1800.0, -900.0, 870.0], "yaw_deg": 153.0, "tilt_deg": 0.4}
NESTS = {"N1": [200.0, 200.0, 0.0], "N2": [-200.0, 200.0, 0.0], "N3": [200.0, -200.0, 0.0]}
NEST_ERR_MM = 0.005            # 基准座本身的位置误差（示例）
BIRD_BATH = [1800.0 - 120.0, -900.0 + 60.0, 870.0 - 260.0]


def calib():
    """The factory's calibration module (vendored by the installer next to vlab, or this repository's copy)."""
    global _C
    if _C is None:
        base = ROOT / "factory" / "digital"
        if str(base) not in sys.path:
            sys.path.insert(0, str(base))
        from sim import calib as C  # noqa: PLC0415
        _C = C
    return _C


def _rot(yaw, tilt):
    a, b = math.radians(yaw), math.radians(tilt)
    Rz = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
    Rx = np.array([[1, 0, 0], [0, math.cos(b), -math.sin(b)], [0, math.sin(b), math.cos(b)]])
    return Rz @ Rx


def base_to_tracker(p_mm):
    """a point in base coordinates → the tracker's coordinates (mm)"""
    R = _rot(TRACKER["yaw_deg"], TRACKER["tilt_deg"])
    return R.T @ (np.asarray(p_mm, float) - np.asarray(TRACKER["xyz"]))


def _rng(*parts):
    return np.random.default_rng(calib()._seed("vlab", *parts))


def measure(serial: str, q_deg: list, k: int, zero: list | None = None) -> dict:
    """the tracker reads the ball on the tool at joint angles q (deg); k makes each reading's noise its own. The real robot
    carries the ball at the real tool point (calib.TOOL), whatever the pendant's tool setting says."""
    C = calib()
    p = C.truth(serial)
    if zero:              # fault: encoder zero lost on joint j by deg (after a knock)
        j, deg = int(zero[0]), float(zero[1])
        if 1 <= j <= 6:
            p = p.copy()
            p[4 * (j - 1)] += math.radians(deg)
    x = C.fk([math.radians(v) for v in q_deg], p)
    r = _rng("m", serial, k)
    x = x + r.normal(0, C.SIG_UNMODELED, 3) + r.normal(0, C.SIG_TRACKER, 3)
    return {"tracker_mm": [round(v, 4) for v in base_to_tracker(x * 1000.0)]}


def nest(name: str, k: int) -> dict:
    C = calib()
    r = _rng("n", name, k)
    p = np.asarray(NESTS[name]) + r.normal(0, NEST_ERR_MM, 3) + r.normal(0, C.SIG_TRACKER * 1000, 3)
    return {"tracker_mm": [round(v, 4) for v in base_to_tracker(p)]}


def identify(Q_deg: list, M_mm: list, tool_mm: list | None) -> dict:
    """24-parameter identification from the poses and the readings (base frame) — the controller's tool setting is the
    model's tool point: a wrong tool setting leaves a residual the parameters cannot take up"""
    C = calib()
    Q = np.radians(np.asarray(Q_deg, float))
    M = np.asarray(M_mm, float) / 1000.0
    if len(Q) < 6:
        return {"status": "error", "text": "位姿太少：至少 6 个"}
    with _LOCK:
        old = C.TOOL
        try:
            if tool_mm is not None:
                C.TOOL = np.asarray(tool_mm, float) / 1000.0
            p, cond, rank = C.identify(Q, M)
            fit_b, fit_a = C.errors_mm(Q, M, None), C.errors_mm(Q, M, p)
        finally:
            C.TOOL = old
    return {"status": "ok", "p": [float(v) for v in p], "cond": round(cond, 1), "rank": rank, "params": C.NP,
            "table": C.table(p), "fit_before_mm": round(float(np.mean(fit_b)), 4), "fit_after_mm": round(float(np.mean(fit_a)), 4),
            "fit_max_after_mm": round(float(np.max(fit_a)), 4)}


def verify_poses(serial: str) -> list:
    C = calib()
    return [[round(math.degrees(x), 3) for x in q] for q in C.poses((serial, "verify"), C.N_VERIFY, "full")]


def verify(serial: str, M_mm: list, p: list | None, tool_mm: list | None) -> dict:
    """errors at the 20 verification poses: readings (base frame) against the controller's model (nominal, or p)"""
    C = calib()
    V = C.poses((serial, "verify"), C.N_VERIFY, "full")
    M = np.asarray(M_mm, float) / 1000.0
    with _LOCK:
        old = C.TOOL
        try:
            if tool_mm is not None:
                C.TOOL = np.asarray(tool_mm, float) / 1000.0
            e = C.errors_mm(V, M, None if p is None else np.asarray(p, float))
        finally:
            C.TOOL = old
    mean = float(np.mean(e))
    return {"errors_mm": [round(x, 4) for x in e], "mean_mm": round(mean, 4), "max_mm": round(float(np.max(e)), 4),
            "limit_mm": C.LIMIT_MM, "pass": bool(mean <= C.LIMIT_MM)}


def nominal() -> dict:
    C = calib()
    return {"tool_mm": [v * 1000 for v in C.TOOL], "limit_mm": C.LIMIT_MM, "params": C.NP, "rank": C.structural_rank(),
            "nests": NESTS, "home_deg": list(C.HOME), "ranges_deg": C.RANGES, "bird_bath": BIRD_BATH}


def poses(serial: str, n: int, spread: str) -> list:
    C = calib()
    return [[round(math.degrees(x), 3) for x in q] for q in C.poses((serial, "lab"), n, spread)]
