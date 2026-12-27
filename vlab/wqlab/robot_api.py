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


# ---------------------------------------------------------------- R16-3 出厂测试（负载跑合台 RUN-R）
# 抱闸保持力矩的规格：与数字工厂 factory/plants/wenquest-robot.yaml 关节测试的 brake_hold 相同（名义、下限、上限、σ，N·m，示例值；
# vlab/tests/test_robot_api.py 核对两边一致）。大关节 J1、J2，中关节 J3，小关节 J4–J6（calib.JOINT_SIZE）
BRAKE = {"L": (220.0, 160.0, 320.0, 10.0), "M": (110.0, 80.0, 160.0, 5.0), "S": (55.0, 40.0, 80.0, 2.5)}
# 位置重复精度：每台的真实值按工厂清单 cr_repeat（名义 0.018、σ 0.004、上限 0.03 mm）由出厂编号定
REPEAT = (0.018, 0.004, 0.03)
TRK_SIGMA_MM = {"single": 0.02, "static": 0.003}   # 跟踪仪：单点测量 / 静态平均 1 s（示例值）
STATIC_S = 1.0                                     # 静态平均要靠住不动的时间
VIB = (0.06, 0.12)                                 # 停下后的残余振动：幅值 mm、衰减时间常数 s（示例值）
# ISO 9283 测试立方体（基座坐标，mm；示例值）：中心与边长。P1 在中心，P2–P5 在对角平面上、离四角 10% 对角线
CUBE = {"center": [-430.0, 0.0, 300.0], "side": 360.0}
RUNIN_TRIP = 0.12                                  # 力矩监视阈值：额定力矩的 12%（示例值）
_RUN = {}


def _factory():
    calib()
    from cae import wqcr5 as W  # noqa: PLC0415
    from sim import runin as RI  # noqa: PLC0415
    return W, RI


def calibrated(serial: str) -> dict:
    """the unit as it leaves the calibration cell: the factory's own calibration (30 poses spread over the workspace),
    compensation in rad and m (calib.py's order)"""
    C = calib()
    with _LOCK:
        p_true = C.truth(serial)
        Q = C.poses(serial, C.N_DEFAULT, "full")
        M = C.measure(p_true, Q, (serial, "cal", C.N_DEFAULT, "full"))
        p_hat, cond, _rank = C.identify(Q, M)
        V = C.poses((serial, "verify"), C.N_VERIFY, "full")
        after = C.errors_mm(V, C.measure(p_true, V, (serial, "verify")), p_hat)
    return {"p": [float(v) for v in p_hat], "cond": round(cond, 1), "after_mean_mm": round(float(np.mean(after)), 4),
            "after_max_mm": round(float(np.max(after)), 4), "limit_mm": C.LIMIT_MM}


def iso_points() -> list:
    """P1–P5 of ISO 9283 in the test cube (base frame, mm)"""
    c, h = np.asarray(CUBE["center"]), CUBE["side"] / 2 * 0.8
    corners = [(-1, -1, -1), (1, 1, -1), (1, 1, 1), (-1, -1, 1)]
    return [[round(float(v), 3) for v in c]] + [[round(float(v), 3) for v in c + h * np.asarray(k)] for k in corners]


def repeat_sigma(serial: str) -> float:
    """per-axis σ of this unit's repeatability: RP = l̄ + 3 S_l ≈ 3.615 σ for an isotropic normal spread"""
    rp = max(0.006, _rng("rep", serial).normal(REPEAT[0], REPEAT[1]))
    return rp / 3.615


def iso_read(serial: str, q_deg: list, pose: int, cycle: int, mode: str, still_s: float, zero: list | None = None) -> dict:
    """one ISO 9283 reading: the ball where this unit really is (true kinematics, the same unmodelled error each time it
    comes back to the pose, its own repeatability scatter), seen by the tracker in single or static mode, plus whatever
    vibration is left still_s seconds after the stop"""
    C = calib()
    if mode not in TRK_SIGMA_MM:
        return {"status": "error", "text": "测量方式只有 single / static"}
    p = C.truth(serial)
    if zero:
        j, deg = int(zero[0]), float(zero[1])
        if 1 <= j <= 6:
            p = p.copy()
            p[4 * (j - 1)] += math.radians(deg)
    x = C.fk([math.radians(v) for v in q_deg], p) * 1000.0
    x = x + _rng("iso-unmod", serial, pose).normal(0, C.SIG_UNMODELED * 1000, 3)
    r = _rng("iso", serial, pose, cycle)
    x = x + r.normal(0, repeat_sigma(serial), 3) + r.normal(0, TRK_SIGMA_MM[mode], 3)
    d = r.normal(0, 1, 3)
    x = x + d / (np.linalg.norm(d) or 1) * VIB[0] * math.exp(-max(0.0, float(still_s)) / VIB[1])
    return {"status": "ok", "tracker_mm": [round(v, 4) for v in base_to_tracker(x)]}


def runin(serial: str, payload_kg: float) -> dict:
    """the standard run-in motion with the 5 kg standard load: the factory's run-in model (sim/runin.py) gives the drive
    torques; the controller's torque monitor compares them with its own model for the payload set on the pendant
    (rigid-body torque is linear in the load's mass for a fixed centre of mass) and stops at the first sample off by
    more than RUNIN_TRIP × rated torque"""
    W, RI = _factory()
    key = serial
    with _LOCK:
        if key not in _RUN:
            case = RI.case(serial)
            import mujoco  # noqa: PLC0415
            m = mujoco.MjModel.from_xml_string(W.mjcf(friction=False))
            m.opt.disableflags |= int(mujoco.mjtDisableBit.mjDSBL_CONTACT) | int(mujoco.mjtDisableBit.mjDSBL_LIMIT)
            d = mujoco.MjData(m)
            t, Q, QD, QDD = RI.motion()
            bare = []
            for q, qd, qdd in zip(Q, QD, QDD, strict=True):
                d.qpos[:6], d.qvel[:6], d.qacc[:6] = q, qd, qdd
                mujoco.mj_inverse(m, d)
                bare.append(d.qfrc_inverse[:6].copy())
            loaded = np.array([RI._rigid_torque(q, qd, qdd) for q, qd, qdd in zip(Q, QD, QDD, strict=True)])
            _RUN[key] = (case, t, Q, QD, np.array(bare), loaded)
        case, t, Q, QD, bare, loaded = _RUN[key]
    mass = float(W.RUNIN_LOAD["mass"])
    fc0, fv0 = RI.nominal_friction()
    expect = bare + (float(payload_kg) / mass) * (loaded - bare) + np.tanh(QD / 0.01) * fc0 + QD * fv0
    k = 2
    meas = np.array(case["series"]["meas"]).T                       # 50 Hz
    dev = np.abs(meas - expect[::k])
    rated = np.array([j["rated"] for j in case["joints"]])
    over = dev > RUNIN_TRIP * rated
    trip = None
    if over.any():
        i = int(np.argmax(over.any(axis=1)))
        j = int(np.argmax(over[i]))
        trip = {"t": round(float(t[::k][i]), 2), "joint": f"J{j + 1}", "dev": round(float(dev[i, j]), 2),
                "limit": round(float(RUNIN_TRIP * rated[j]), 2)}
    out = {k2: v for k2, v in case.items() if k2 not in ("series", "_truth")}
    out.update({"payload_set_kg": float(payload_kg), "trip": trip, "trip_ratio": RUNIN_TRIP,
                "series": {"t": case["series"]["t"], "meas": case["series"]["meas"], "sim": case["series"]["sim"],
                           "q": [[round(math.degrees(float(v)), 3) for v in Q[::k, i]] for i in range(6)]}})
    if trip:                                       # stopped: no verdict on the torque margin
        out["pass"] = None
    return out


def brake(serial: str, joint: int, worn: list | None = None, replaced: bool = False) -> dict:
    """brake holding torque of one joint (output side): the drive ramps the torque against the closed brake until the
    output encoder sees it slip. This unit's value by serial (factory spec, 示例值); a worn brake reads low by its percent"""
    C = calib()
    if not 1 <= int(joint) <= 6:
        return {"status": "error", "text": "关节 1–6"}
    size = C.JOINT_SIZE[int(joint) - 1]
    nom, lo, hi, sig = BRAKE[size]
    v = _rng("brake", serial, joint, "new" if replaced else "asbuilt").normal(nom, sig)
    if worn and int(worn[0]) == int(joint) and not replaced:
        v *= 1 - min(40.0, float(worn[1])) / 100.0
    return {"status": "ok", "joint": f"J{joint}", "size": size, "hold_nm": round(float(v), 1), "lo": lo, "hi": hi,
            "pass": bool(lo <= v <= hi)}


def factory_test_info(serial: str) -> dict:
    W, _ = _factory()
    return {"iso_points_mm": iso_points(), "cube": CUBE, "load_kg": float(W.RUNIN_LOAD["mass"]),
            "load_com_mm": [v * 1000 for v in W.RUNIN_LOAD["com"]], "repeat_limit_mm": REPEAT[2],
            "static_s": STATIC_S, "trk_sigma_mm": TRK_SIGMA_MM, "calibrated": calibrated(serial)}
