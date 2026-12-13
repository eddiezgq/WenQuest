"""第 190 轮：机器人案例的电影风格短片——写三维仿真视频的场景文件（video3d/<目录>/scene.yaml），交给 tools/blender/render.py 出片。

    python3 tools/site_cases/robot_film.py teaching-arm      # 写 video3d/教学机械臂_产品片/scene.yaml
    python3 tools/blender/render.py video3d/教学机械臂_产品片 --draft --still 1,5,9   # 本机看几帧
    # 正式片：GitHub → Actions → “3D video”，场景目录填 video3d/教学机械臂_产品片

模型是零件库重跑出来的整机（wqrobot:），运动是校核用的那段程序算好的运动；画面上的每个数都从报告快照
（tools/site_cases/robots/<案例>/report.md）里按原句读出来，读不到就停，不手写。只出英文（lang: en，美国站用）。"""
from __future__ import annotations

import re
import sys
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def grab(md: str, pat: str) -> str:
    m = re.search(pat, md)
    if not m:
        raise SystemExit(f"报告里找不到：{pat}")
    return m.group(1) if m.re.groups == 1 else m.groups()


def teaching_arm() -> tuple[str, dict]:
    md = (HERE / "robots/teaching-arm/report.md").read_text(encoding="utf-8")
    mass = grab(md, r"整机质量 ([\d.]+) kg")
    clash = grab(md, r"干涉 (\d+) 处")
    j2 = grab(md, r"\| j2 \| [\d.]+ \| ([\d.]+) \|")          # 复核（真实装配体）的 j2 峰值力矩
    fea = len(re.findall(r"^\| j\d [^|]+ \| 通过 \|", md, re.M))  # 有限元表里通过的支架个数
    scene = {
        "name": "教学机械臂_产品片", "slug": "teaching-arm-film", "lang": "en",
        "title": {"zh": "原创案例 A：教学用桌面五轴机械臂", "en": "Original case A: a desktop five-axis teaching arm"},
        "duration": 12, "fps": 30, "style": "cinematic", "samples": 64,
        "background": [0.003, 0.004, 0.006], "floor_color": "stage", "light_gain": 0.22,
        "stage": {"center": [0.08, 0.0, 0.28], "size": 0.9},
        "models": [{"id": "arm", "use": "wqrobot:teaching-arm", "at": [0, 0, 0], "speed": 1.0, "hold": 0.6}],
        "softbox": 1.0,
        "camera": [   # shift：镜头平移把机器推到画面右侧，左边留给字
            {"t": 0.0, "look": [0.06, 0.0, 0.26], "az": 64, "el": 6, "dist": 1.3, "lens": 50, "fstop": 2.8, "shift": -0.20},
            {"t": 3.0, "look": [0.08, 0.0, 0.26], "az": 40, "el": 10, "dist": 1.75, "lens": 50, "fstop": 4.0, "shift": -0.17},
            {"t": 7.2, "look": [0.08, 0.0, 0.30], "az": -24, "el": 15, "dist": 1.7, "lens": 50, "fstop": 5.6, "shift": -0.15},
            {"t": 8.0, "look": [0.02, 0.0, 0.18], "az": -48, "el": 12, "dist": 0.75, "lens": 85, "fstop": 4.0, "shift": -0.20},
            {"t": 10.4, "look": [0.02, 0.0, 0.20], "az": -64, "el": 10, "dist": 0.70, "lens": 85, "fstop": 4.0, "shift": -0.20},
            {"t": 12.0, "look": [0.08, 0.0, 0.30], "az": -36, "el": 14, "dist": 1.8, "lens": 50, "fstop": 5.6, "shift": -0.16},
        ],
        "titles": [
            {"t": [0.4, 3.0], "kicker": "Original case A", "en": "A five-axis teaching arm", "y": 0.46, "size": 84,
             "sub": "From a one-paragraph brief to a checked design"},
            {"t": [10.6, 12.0], "en": "Specified by AI.", "y": 0.44, "size": 80, "sub": "Checked by code. Built with WenQuest."},
        ],
        "pops": [
            {"t": [3.6, 6.6], "text": f"{mass} kg", "y": 0.30, "sub": f"Full 3D assembly · {clash} interferences · {fea} brackets through FEA"},
            {"t": [8.2, 10.4], "text": f"{j2} N·m", "y": 0.30, "sub": "Peak shoulder torque, re-checked on the real assembly"},
        ],
    }
    return "教学机械臂_产品片", scene


def sewing_loader() -> tuple[str, dict]:
    md = (HERE / "robots/sewing-loader/report.md").read_text(encoding="utf-8")
    rej = (HERE / "robots/sewing-loader/rejected.md").read_text(encoding="utf-8")
    err, req = grab(md, r"= ([\d.]+) mm，要求 (±[\d.]+) mm")
    cant = grab(next(ln for ln in rej.splitlines() if "变形 不通过" in ln), r"= ([\d.]+) mm，要求 ±")
    cyc, cyc_req = grab(md, r"停留 ([\d.]+) s，要求 ≤ ([\d.]+) s")
    # 取料区、放料区（报告：取料区四角 (0, 0)–(1200, 800)，放料点 (2100, 900)；放料区按 600 mm 见方画），米
    x0, y0, x1, y1 = (float(v) / 1000 for v in re.search(r"取料区四角 \((\d+), (\d+)\)–\((\d+), (\d+)\)", md).groups())
    px, py = (float(v) / 1000 for v in re.search(r"放料点 \((\d+), (\d+)\)", md).groups())
    scene = {
        "name": "缝纫上下料龙门_产品片", "slug": "sewing-loader-film", "lang": "en",
        "title": {"zh": "原创案例 B：缝纫车间裁片上下料机器人", "en": "Original case B: a cut-piece loader for a sewing shop"},
        "duration": 12, "fps": 30, "style": "cinematic", "samples": 64,
        "background": [0.003, 0.004, 0.006], "floor_color": "stage", "light_gain": 0.10, "softbox": 0.7,
        "stage": {"center": [1.1, 0.45, 0.55], "size": 3.4},
        "models": [
            {"id": "loader", "use": "wqrobot:sewing-loader", "at": [0, 0, 0], "speed": 0.75, "hold": 0.35},
            {"id": "pick", "use": "box", "size": [x1 - x0, y1 - y0, 0.004], "at": [(x0 + x1) / 2, (y0 + y1) / 2, 0.002], "color": "glowamber"},
            {"id": "place", "use": "box", "size": [0.6, 0.6, 0.004], "at": [px, py, 0.002], "color": "glowblue"},
        ],
        "camera": [
            {"t": 0.0, "look": [0.6, 0.4, 0.35], "az": -62, "el": 9, "dist": 2.6, "lens": 35, "fstop": 2.8, "shift": -0.16, "follow": 0},
            {"t": 3.2, "look": [1.1, 0.45, 0.45], "az": -38, "el": 18, "dist": 5.4, "lens": 35, "fstop": 5.6, "shift": -0.14, "follow": 0},
            {"t": 7.4, "look": [1.2, 0.45, 0.45], "az": 18, "el": 26, "dist": 5.6, "lens": 35, "fstop": 5.6, "shift": -0.14, "follow": 0},
            {"t": 8.0, "look": [1.2, 0.45, 0.20], "az": 36, "el": 20, "dist": 2.6, "lens": 50, "fstop": 4.0, "shift": -0.16, "follow": 0.85},
            {"t": 10.4, "look": [1.2, 0.45, 0.20], "az": 52, "el": 18, "dist": 2.4, "lens": 50, "fstop": 4.0, "shift": -0.16, "follow": 0.85},
            {"t": 12.0, "look": [1.1, 0.45, 0.45], "az": 30, "el": 22, "dist": 6.0, "lens": 35, "fstop": 5.6, "shift": -0.14, "follow": 0},
        ],
        "titles": [
            {"t": [0.4, 3.0], "kicker": "Original case B", "en": "A cut-piece loader", "y": 0.46, "size": 84,
             "sub": "Pick, turn 90°, place on the sewing feed table"},
            {"t": [10.6, 12.0], "en": "Rejected by code. Redesigned.", "y": 0.44, "size": 72,
             "sub": "Built with WenQuest."},
        ],
        "pops": [
            {"t": [3.6, 6.6], "text": f"{cyc} s", "y": 0.30, "sub": f"One full cycle per piece, against {cyc_req} s"},
            {"t": [8.2, 10.4], "text": f"{err} mm", "y": 0.30,
             "sub": f"Frame deflection + repeatability, against {req} mm · the AI's cantilever failed at {cant} mm"},
        ],
    }
    return "缝纫上下料龙门_产品片", scene


# 数字工厂三个典型应用：它们自己的自制件（零件库演练产出的 STEP），转台展示 + 微距推近；数字取 cases.py 的 facts（第 27 轮起已按
# freecad-ai-parts examples/apps/out/<应用>/README.md 核对）。layout：零件 id → (位置 米, 初始转角 °, 转速 °/s, 外观)
PART_LAYOUT = {
    "cobot-joint": {"no": "01", "parts": {
        "J2-HSG": ([-0.10, 0.02, 0.0], [0, 0, 0], 9, "alu"),
        "RJ-201": ([0.07, -0.06, 0.0], [0, 0, 0], -12, "steel"),
        "upper-arm-plate": ([0.0, 0.17, 0.085], [90, 0, 0], 0, "alu")},
        "stage": [0.0, 0.04, 0.06], "size": 0.55,
        "macro": [[-0.10, 0.02, 0.07], [0.07, -0.06, 0.08]]},
    "scara": {"no": "02", "parts": {
        "SC-ARM1": ([0.0, 0.0, 0.07], [62, 0, 0], 0, "alu")},   # 单块板：不转，镜头始终在板面前方移动
        "stage": [0.0, 0.0, 0.07], "size": 0.45, "macro_dist": 0.8, "wide": 1.35, "end_shift": -0.25, "macro2_t": 9.4, "end_t": 11.0, "end_far": 1.45, "az": [28, 18, -14, -18, -28, -8],   # 拓扑优化板是体素台阶边：不贴近拍
        "macro": [[0.04, 0.0, 0.08], [-0.05, 0.0, 0.09]]},
    "lockstitch": {"no": "03", "parts": {
        "LS-101": ([-0.15, -0.05, 0.009], [0, 90, 0], 0, "steel"),
        "LS-HS": ([0.10, 0.09, 0.0], [0, 0, 0], 10, "alu")},
        "stage": [0.0, 0.02, 0.04], "size": 0.45, "end_shift": -0.25, "macro2_t": 9.4, "end_t": 11.0,   # 片尾早拉远、字晚出：散热器特写时不出片尾字
        "facts": [0, 3],   # 第二个数配散热器特写：用“散热器散热 23 W”，不用电机功率（画面和数要对得上）
        "macro": [[-0.05, -0.05, 0.01], [0.10, 0.09, 0.03]]},
}


def parts_film(slug: str) -> tuple[str, dict]:
    import cases
    c = next(x for x in cases.CASES if x["slug"] == slug)
    L = PART_LAYOUT[slug]
    i1, i2 = L.get("facts", [0, 1])
    f1, f2 = c["facts"][i1], c["facts"][i2]
    unit = lambda f: (" " + (f[2][1] if isinstance(f[2], tuple) else f[2])).rstrip()  # noqa: E731
    cx, cy, cz = L["stage"]
    m1, m2 = L["macro"]
    md = L.get("macro_dist", 0.30)
    wd = L.get("wide", 1.0)   # 中远景距离倍数
    az = L.get("az", [62, 30, -20, -40, -58, -30])   # 六个镜头的方位角
    scene = {
        "name": f"{slug}_零件片", "slug": f"{slug}-parts-film", "lang": "en",
        "title": {"zh": c["name"][0], "en": c["name"][1]},
        "duration": 12, "fps": 30, "style": "cinematic", "samples": 64,
        "background": [0.003, 0.004, 0.006], "floor_color": "stage", "light_gain": 0.22, "softbox": 1.0,
        "stage": {"center": L["stage"], "size": L["size"]},
        "models": [{"id": pid, "use": f"wqpart:{slug}/{pid}", "at": at, "rot": rot, "spin": spin, "look": look}
                   for pid, (at, rot, spin, look) in L["parts"].items()],
        "camera": [
            # 片头：中景慢推（不一上来贴近零件：微距在片头字下面会是一片糊的亮斑）
            {"t": 0.0, "look": [cx, cy, cz], "az": az[0], "el": 12, "dist": 1.1, "lens": 50, "fstop": 4.0, "shift": -0.27},
            {"t": 3.2, "look": [cx, cy, cz], "az": az[1], "el": 16, "dist": 0.85 * wd, "lens": 50, "fstop": 4.0, "shift": -0.16},
            {"t": 7.4, "look": [cx, cy, cz], "az": az[2], "el": 20, "dist": 0.80 * wd, "lens": 50, "fstop": 4.0, "shift": -0.16},
            {"t": 8.0, "look": m2, "az": az[3], "el": 14, "dist": md, "lens": 85, "fstop": 2.0, "shift": -0.12},
            {"t": L.get("macro2_t", 10.4), "look": m2, "az": az[4], "el": 12, "dist": md * 0.93, "lens": 85, "fstop": 2.0, "shift": -0.12},
            {"t": 12.0, "look": [cx, cy, cz], "az": az[5], "el": 18, "dist": 0.95 * wd * L.get("end_far", 1.0), "lens": 50, "fstop": 5.6, "shift": L.get("end_shift", -0.16)},
        ],
        "titles": [
            {"t": [0.4, 3.0], "kicker": f"Digital factory · case {L['no']}", "en": c["name"][1], "y": 0.46, "size": 80,
             "sub": c["title"][1]},
            {"t": [L.get("end_t", 10.6), 12.0], "en": "From requirement to finished parts.", "y": 0.44, "size": 64, "sub": "Built with WenQuest."},
        ],
        "pops": [
            {"t": [3.6, 6.6], "text": f"{f1[1]}{unit(f1)}", "y": 0.30, "sub": f1[0][1]},
            {"t": [8.2, 10.4], "text": f"{f2[1]}{unit(f2)}", "y": 0.30, "sub": f2[0][1]},
        ],
    }
    return f"{slug}_零件片", scene


def main():
    slug = sys.argv[1]
    if slug in PART_LAYOUT:
        sys.path.insert(0, str(HERE))
        name, scene = parts_film(slug)
    else:
        name, scene = {"teaching-arm": teaching_arm, "sewing-loader": sewing_loader}[slug]()
    d = ROOT / "video3d" / name
    d.mkdir(parents=True, exist_ok=True)
    head = f"# 第 190 轮：由 tools/site_cases/robot_film.py {slug} 生成（数从报告快照读），不要手改\n"
    (d / "scene.yaml").write_text(head + yaml.safe_dump(scene, allow_unicode=True, sort_keys=False, width=140), encoding="utf-8")
    print(d / "scene.yaml")


if __name__ == "__main__":
    main()
