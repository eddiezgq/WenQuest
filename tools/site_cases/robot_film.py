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
    return m.group(1)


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
            {"t": 0.0, "look": [0.02, 0.0, 0.22], "az": 64, "el": 6, "dist": 1.0, "lens": 50, "fstop": 2.8, "shift": -0.20},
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
            {"t": [3.6, 6.6], "text": f"{mass} kg", "sub": f"Full 3D assembly · {clash} interferences · {fea} brackets through FEA"},
            {"t": [8.2, 10.4], "text": f"{j2} N·m", "sub": "Peak shoulder torque, re-checked on the real assembly"},
        ],
    }
    return "教学机械臂_产品片", scene


def main():
    slug = sys.argv[1]
    name, scene = {"teaching-arm": teaching_arm}[slug]()
    d = ROOT / "video3d" / name
    d.mkdir(parents=True, exist_ok=True)
    head = f"# 第 190 轮：由 tools/site_cases/robot_film.py {slug} 生成（数从报告快照读），不要手改\n"
    (d / "scene.yaml").write_text(head + yaml.safe_dump(scene, allow_unicode=True, sort_keys=False, width=140), encoding="utf-8")
    print(d / "scene.yaml")


if __name__ == "__main__":
    main()
