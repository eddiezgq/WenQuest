"""第 190 轮：机器人案例的运动——取自零件库校核用的那段程序算好的运动（robots/<slug>/motion.json，
来自 build-result.json 的 duty / cycle），按梯形速度曲线（加速段占 accel_ratio）插值。不手调关键帧。
网页三维、问渠 CAD 产品图（cad_render.py）、三维仿真视频（tools/blender）都用这一份。纯 Python，不依赖别的包。"""
from __future__ import annotations

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load(slug: str) -> dict:
    return json.loads((HERE / "robots" / slug / "motion.json").read_text(encoding="utf-8"))


def trapezoid(u: float, r: float) -> float:
    """梯形速度曲线下 0–1 的位移分数（r = 加速段占总时间的比例，减速段同长）。"""
    u = max(0.0, min(1.0, u))
    r = max(1e-6, min(0.5, r))
    vmax = 1.0 / (1.0 - r)
    a = vmax / r
    if u < r:
        return 0.5 * a * u * u
    if u > 1 - r:
        return 1.0 - 0.5 * a * (1 - u) ** 2
    return 0.5 * a * r * r + vmax * (u - r)


def segments(drive: dict) -> list[dict]:
    if drive.get("kind") == "path":
        return drive["segments"]
    return [{"to": drive["to"], "t0_s": drive["t0_s"], "t1_s": drive["t1_s"], "accel_ratio": drive.get("accel_ratio", 0.25)}]


def duration(m: dict) -> float:
    return max(s["t1_s"] for d in m["drives"] for s in segments(d))


def at(m: dict, t: float) -> dict:
    """时刻 t（秒）各关节的值（转动 °、移动 mm）。"""
    out = dict(m["initial"])
    for d in m["drives"]:
        v = m["initial"][d["joint"]]
        for s in segments(d):
            if t <= s["t0_s"]:
                break
            u = (t - s["t0_s"]) / max(1e-9, s["t1_s"] - s["t0_s"])
            v = v + (s["to"] - v) * trapezoid(u, s.get("accel_ratio", 0.25))
            if t < s["t1_s"]:
                break
            v = s["to"]
        out[d["joint"]] = v
    return out


def looped(m: dict, t: float, hold: float = 0.5) -> dict:
    """来回播放：正着走一遍、停 hold 秒、再倒着走回来、停 hold 秒（倒放就是同一条曲线反过来）。"""
    T = duration(m)
    P = 2 * (T + hold)
    t = t % P
    if t < T:
        return at(m, t)
    if t < T + hold:
        return at(m, T)
    if t < 2 * T + hold:
        return at(m, T - (t - T - hold))
    return at(m, 0.0)


if __name__ == "__main__":
    import sys
    m = load(sys.argv[1])
    for t in (0, 0.5, 1.2, duration(m)):
        print(t, {k: round(v, 2) for k, v in at(m, t).items()})
