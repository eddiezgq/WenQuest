"""平缝机虚拟样机导出 STEP（问渠 CAD 多体动力学典型案例，wenquest-cad docs/细则-0.7.6.md 第十五节）。

零件造型全用 proto_lockstitch.py（不改尺寸），这里只把运动零件摆到主轴转角 φ = 0（针杆上止点）的位置、各存一个 STEP，
另写 lockstitch-case.json：各转轴、铰点的世界坐标（mm），给装配体加运动副用。坐标同 proto_lockstitch.py：y 向上，
针板面 y = 0；x 沿上轴；z 指向操作者。

    python3 models/export_step.py <输出目录>
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import build123d as bd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import proto_lockstitch as P  # noqa: E402

DEG = math.pi / 180


def phc0():
    """钩线时刻：机针过下止点后回升 2 mm 的主轴转角（同 lockstitch-kit.js needle.PHC0，二分 60 次）"""
    rise = lambda f: P.xN(180) - P.xN(f)  # noqa: E731
    a, b = 181.0, 240.0
    for _ in range(60):
        m = (a + b) / 2
        a, b = (m, b) if rise(m) < 2 else (a, m)
    return (a + b) / 2


def link_pose(f, lk=P.LK):
    """挑线四连杆位姿（同 lockstitch-kit.js takeup.linkPose）：坐标 (z, y)，原点在上轴中心"""
    q = (f + lk["d"]) * DEG
    Pp = (-lk["r"] * math.sin(q), -lk["r"] * math.cos(q))
    Q = (lk["Qz"], lk["Qy"])
    dz, dy = Q[0] - Pp[0], Q[1] - Pp[1]
    D = math.hypot(dz, dy)
    t = (lk["a"] ** 2 - lk["b"] ** 2 + D * D) / (2 * D)
    h = math.sqrt(lk["a"] ** 2 - t * t)
    mz, my = Pp[0] + t * dz / D, Pp[1] + t * dy / D
    M = (mz - h * dy / D, my + h * dz / D)
    uz, uy = (M[0] - Pp[0]) / lk["a"], (M[1] - Pp[1]) / lk["a"]
    ca, sa = math.cos(lk["al"] * DEG), math.sin(lk["al"] * DEG)
    E = (Pp[0] + lk["c"] * (uz * ca - uy * sa), Pp[1] + lk["c"] * (uz * sa + uy * ca))
    return Pp, M, E, Q


def _rot_to(dz, dy):
    """绕 x 转多少度，局部 +z 转到 (z, y) 方向 (dz, dy)：绕 +x 转 β 时 (0, 0, 1) → (0, −sin β, cos β)"""
    return math.degrees(math.atan2(-dy, dz))


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    HS, YL, YH = P.HS, P.YL, P.YH
    pc = phc0()
    Pp, M, E, Q = link_pose(0.0)
    parts = {
        "Frame": bd.Pos(0, 0, 0) * (P.body(False) + P.bushings()),
        "UpperShaft": bd.Pos(0, HS, 0) * P.upper_shaft(),
        "NeedleRod": bd.Pos(0, HS + P.RN, 0) * P.needle_rod(),
        "NeedleBar": bd.Pos(0, HS + P.RN - P.LN, 0) * P.needle_bar(),
        "TakeupLever": bd.Pos(0, HS + Pp[1], Pp[0]) * bd.Rot(_rot_to(M[0] - Pp[0], M[1] - Pp[1]), 0, 0) * P.takeup_lever(),
        "TakeupLink": bd.Pos(0, HS + Q[1], Q[0]) * bd.Rot(_rot_to(M[0] - Q[0], M[1] - Q[1]), 0, 0) * P.takeup_link(),
        "LowerShaft": bd.Pos(0, YL, 0) * P.lower_shaft(),
        "Hook": bd.Pos(0, YH, 0) * bd.Rot(-2 * pc, 0, 0) * P.hook(),   # 网页同样：旋梭转角 = 2(φ − 钩线时刻)
    }
    for k, s in parts.items():
        bd.export_step(s, str(out / f"{k}.step"))
    q = P.LK["d"] * DEG
    case = {
        "source": "wenquest textbook/web-editions/sewing/models/proto_lockstitch.py（《缝纫机设计与制造》第 3–8 章算例），φ = 0 针杆上止点",
        "units": "mm", "axes": "y 向上、x 沿上轴、z 指向操作者",
        "RN": P.RN, "LN": P.LN, "XN": P.XN, "X_TK": P.X_TK, "HS": HS, "YL": YL, "YH": YH, "RH": P.RH,
        "TIP_TDC": P.TIP_TDC, "phc0_deg": pc, "LK": P.LK,
        "points": {
            "upper_axis": [0, HS, 0], "lower_axis": [0, YL, 0], "hook_axis": [0, YH, 0],
            "crank_pin": [P.X_ROD, HS + P.RN, 0], "rod_lower_pin": [P.X_ROD, HS + P.RN - P.LN, 0],
            "tk_crank_pin": [P.X_TK, HS - P.LK["r"] * math.cos(q), -P.LK["r"] * math.sin(q)],
            "tk_M": [P.X_TK, HS + M[1], M[0]], "tk_Q": [P.X_TK, HS + Q[1], Q[0]], "tk_eye": [P.X_TK, HS + E[1], E[0]],
            "needle_tip": [P.XN, P.TIP_TDC, 0],
        },
        "gear_radius_mm": {"lower": P.R_GL, "hook": P.R_GH},
        "pulley_radius_mm": 22.5,
        "parts": {k: f"{k}.step" for k in parts},
    }
    (out / "lockstitch-case.json").write_text(json.dumps(case, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(case["points"], indent=1), "phc0", pc)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "out-step")
