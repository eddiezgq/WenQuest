"""数控与 CAM 实验室的计算接口（第 210 轮）：调用问渠 CAM（freecad-ai-parts 的 analysis/cam，钉死版本，见 cam_pin.json）。

实验室里有一套“真实情况”（机床上真实的刀长、工件真实装在哪），学生在数控系统里输入的是自己量出来的刀长和工件零点。
两者不一致时，机床照学生输入的数走，结果由问渠 CAM 的整机仿真算出来——撞没撞、撞在哪一行，都不是预设的：
- 刀长输错 ΔL = 输入 − 真实：控制器按输入的刀长补偿，刀尖实际沿刀轴偏 ΔL（输小了就扎深）。把程序各刀位沿刀轴移 ΔL 再仿真；
- 工件零点输错 Δ = 输入 − 真实：机床按输入的零点走，毛坯和夹具在程序坐标里相当于移了 −Δ。
纯计算，不联网；问渠 CAM 不在本机时报“未安装”，不当通过。
"""

from __future__ import annotations

import copy
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PIN = json.loads((HERE / "cam_pin.json").read_text(encoding="utf-8"))


def cam_root() -> Path | None:
    """问渠 CAM 计算包所在目录：环境变量 WQLAB_CAM，或安装时下载到 <应用>/vendor/cam/<版本>"""
    cands = [os.environ.get("WQLAB_CAM"), str(HERE.parent.parent / "vendor" / "cam" / PIN["commit"][:12])]
    for c in cands:
        if c and (Path(c) / "analysis" / "cam" / "__init__.py").is_file():
            return Path(c)
    return None


def _import():
    root = cam_root()
    if root is None:
        return None
    if str(root) not in sys.path:
        sys.path.insert(0, str(root))
    from analysis import cam
    from analysis.cam import machines as M
    from analysis.cam import replay as R
    from analysis.cam.machine_view import MachineView
    return cam, M, R, MachineView


# ---- 实验用的作业（取自问渠 CAM 的例子，参数照例子；“真实情况”是实验室设定的示例值）
def _cone5x_program(n: int = 120, f: float = 600.0) -> dict:
    """例子 3：NAS 979 圆锥台（简化）五轴联动侧刃铣（与 examples/wenquest-cam/03-cone-5axis/build.py 的 program 相同）"""
    import math

    import numpy as np
    from analysis.cam import fiveaxis as FA
    RB, H, HALF, R_TOOL = 75.0, 15.0, 15.0, 5.0
    rt = RB - H * math.tan(math.radians(HALF))
    th = np.radians(np.linspace(0.0, 360.0, n + 1))
    bot = np.c_[RB * np.cos(th), RB * np.sin(th), np.full(n + 1, -H)]
    top = np.c_[rt * np.cos(th), rt * np.sin(th), np.zeros(n + 1)]
    tips, axes = FA.swarf(bot, top, R_TOOL, below=1.0)
    def r(v):
        return [round(float(x), 6) for x in v]
    p0, pe = tips[0], tips[-1]
    mv = [{"t": "rapid", "x": p0[0] + 30, "y": p0[1], "z": 10.0, "axis": r(axes[0])},
          {"t": "rapid", "x": p0[0] + 30, "y": p0[1], "z": p0[2], "axis": r(axes[0])},
          {"t": "feed", "x": p0[0], "y": p0[1], "z": p0[2], "axis": r(axes[0]), "f": f}]
    mv += [{"t": "feed", "x": p[0], "y": p[1], "z": p[2], "axis": r(a), "f": f} for p, a in zip(tips[1:], axes[1:], strict=True)]
    mv += [{"t": "feed", "x": pe[0] + 30, "y": pe[1], "z": pe[2], "axis": r(axes[-1]), "f": f},
           {"t": "rapid", "x": pe[0] + 30, "y": pe[1], "z": 10.0, "axis": r(axes[-1])}]
    for m in mv:
        for k in ("x", "y", "z"):
            m[k] = round(float(m[k]), 6)
    return {"number": 7101, "title": "NAS 979 圆锥台（五轴联动侧刃）", "title_en": "NAS 979 CONE 5-AXIS SWARF",
            "ops": [{"tool": {"n": 1, "d": 2 * R_TOOL, "kind": "endmill"}, "spindle": {"rpm": 6000}, "safe": 10.0,
                     "title": "锥面侧刃一圈", "simul5": True, "moves": mv}]}


JOBS = {
    "cone5x": {
        "machine": "EX-5AX-AC", "post": "fanuc", "program": _cone5x_program,
        "stock": {"box": [-90, -90, 90, 90], "height": 30},
        "fixtures": [{"id": "plate", "name": "夹具底板", "box_mm": [-100, -100, -45, 100, 100, -30]},
                     {"id": "riser", "name": "垫块", "box_mm": [-70, -70, -100, 70, 70, -45]}],
        "truth": {"tool_len_mm": {"1": 120.0}, "g54_mm": [0.0, 0.0, 100.0]},     # 示例值：真实刀长、工件真实零点（机床坐标）
        "tool_id": {"1": "EM10"},
    },
}


def _shift_box(b: list, d) -> list:
    return [b[0] + d[0], b[1] + d[1], b[2] + d[2], b[3] + d[0], b[4] + d[1], b[5] + d[2]]


def build_setup(job_id: str, entered: dict) -> tuple[dict, dict]:
    """按学生输入的刀长、工件零点，造出交给问渠 CAM 的作业设置（“真实情况”藏在里面）"""
    job = JOBS[job_id]
    truth = job["truth"]
    g54_in = [float(v) for v in entered.get("g54_mm", truth["g54_mm"])]
    d = [g54_in[i] - truth["g54_mm"][i] for i in range(3)]           # 输入 − 真实
    prog = job["program"]()
    for op in prog["ops"]:
        n = str(op["tool"]["n"])
        dL = float(entered.get("tool_len_mm", {}).get(n, truth["tool_len_mm"][n])) - truth["tool_len_mm"][n]
        if dL:
            for m in op["moves"]:
                ax = m.get("axis", [0, 0, 1])
                for i, k in enumerate("xyz"):
                    m[k] = round(m[k] + dL * ax[i], 6)
    stock = copy.deepcopy(job["stock"])
    if any(d):
        b = stock["box"]
        stock["box"] = [b[0] - d[0], b[1] - d[1], b[2] - d[0], b[3] - d[1]]
        stock["top"] = stock.get("top", 0.0) - d[2]
    fixtures = [{**f, "box_mm": _shift_box(f["box_mm"], [-v for v in d])} for f in job["fixtures"]]
    setup = {"mode": "program", "machine": job["machine"], "program": prog, "post": job["post"], "stock": stock,
             "machine_sim": {"work_offset_mm": g54_in, "fixtures": fixtures,
                             "tools": {n: {"tool": job["tool_id"][n], "length_mm": truth["tool_len_mm"][n]} for n in job["tool_id"]}}}
    return setup, {"delta_g54_mm": d, "g54_entered": g54_in}


def _r(a, nd=4):
    return [round(float(x), nd) for x in a]


_PROGRAMS: dict = {}


def program(job_id: str) -> dict:
    """The job's NC program as the post-processor writes it (true offsets; the program does not depend on them)."""
    if job_id not in JOBS:
        return {"status": "unknown_job"}
    if job_id not in _PROGRAMS:
        mods = _import()
        if mods is None:
            return {"status": "not_installed", "text": "问渠 CAM 计算包没装到本机：重跑安装命令。"}
        setup, _ = build_setup(job_id, {})
        res = mods[0].run(setup)
        _PROGRAMS[job_id] = {"status": "ok", "gcode": res["data"]["programs"][0].get("gcode", "")}
    return _PROGRAMS[job_id]


def run(job_id: str, entered: dict, frames: int = 1200, stock_snaps: int = 5, comp: bool = False, stride: int = 4) -> dict:
    """算一遍：返回检查结果（整机仿真 + 程序检查）、回放帧（各部件、刀具、工件的位姿）、在制毛坯网格快照"""
    mods = _import()
    if mods is None:
        return {"status": "not_installed", "text": "问渠 CAM 计算包没装到本机：重跑安装命令。"}
    if job_id not in JOBS:
        return {"status": "unknown_job"}
    cam, M, R, MachineView = mods
    import numpy as np
    from analysis.cam.replay import solid_mesh
    setup, info = build_setup(job_id, entered)
    res = cam.run(setup)
    p = res["data"]["programs"][0]
    ms = p.get("machine_sim") or {}
    checks = [{"level": c["level"], "text": c["text"], "line": c.get("line")} for c in p["checks"]]
    mach = M.get(setup["machine"])
    rp = R.Replay(p.get("gcode"), mach, p["replay_in"], p["checks"])
    rm = p["replay_in"]["machine"]
    mv = MachineView(dict(rm["model"]), rp.parsed, rm["cfg"], rm.get("stock"))
    T = float(rp.duration)
    out_frames = []
    for k in range(frames + 1):
        t = T * k / frames
        i, s = rp.at(t) if rp.frames else (0, 0.0)
        f = rp.frames[i] if rp.frames else None
        q = mv.q_at(i, s)
        ps = mv.poses(q)
        fo = {"t": round(t, 3), "i": i, "line": f["line"] if f else 0, "rapid": bool(f and f["rapid"]),
              "q": {a: round(float(v), 4) for a, v in q.items()},
              "work": _r(np.asarray(ps["work"]).ravel()), "tool": _r(np.asarray(ps["tool"]).ravel())}
        if comp:
            fo["comp"] = {cid: _r(np.asarray(Tm).ravel()) for cid, Tm in ps["components"].items()}
        out_frames.append(fo)
    snaps = []
    n = len(rp.frames)
    for j in range(stock_snaps + 1 if stock_snaps > 0 else 0):
        cut = round(n * j / stock_snaps)
        dx = rp.stock_after(cut)
        try:
            V, F = solid_mesh(dx, stride=stride)
            snaps.append({"after": cut, "v": _r(np.asarray(V).ravel(), 1), "f": [int(x) for x in np.asarray(F).ravel()]})
        except Exception:
            pass
    return {"status": ms.get("status", "unknown"), "verdict": res["data"].get("verdict"), "checks": checks,
            "gcode": p.get("gcode", ""), "duration_s": round(float(T), 2), "info": info,
            "machine": {"id": setup["machine"], "axes": [a["id"] for a in rm["model"]["axes"]],
                        "components": mv.components, "fixtures": mv.fixtures, "tool": mv.tool_parts(1),
                        "tip0": _r(mv._tip0(1, None)[0])},
            "g54_entered": info.get("g54_entered"),
            "frames": out_frames, "stock": snaps}
