"""第 190 轮（第二版素材）：把渲染好的成片和产品图整理成案例页用的网页素材 site/media/cases/<案例>/（loop.mp4、poster.jpg、
若干 .jpg、media.json）。第一版（页面录屏、截屏）已作废。

    python3 tools/site_cases/case_assets.py <案例> --video <成片.mp4> --still <图>=<中文说明>=<English caption> … [--frame <秒>=…=…]

成片来源：机器人与零件——三维仿真视频渲染器（GitHub Actions “3D video”，场景 video3d/*_产品片、*_零件片）；
问渠轴承、问渠凸轮——app_film.py；产品图——cad_render.py（问渠 CAD 渲染）+ still_grade.py。
网页版：1280×720 H.264，CRF 24，每段视频 ≤ 2 MB；图 1600 宽 JPEG。"""
from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "site" / "media" / "cases"


def ff(*a):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, a)], check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("slug")
    ap.add_argument("--video", required=True)
    ap.add_argument("--caption", nargs=2, metavar=("ZH", "EN"), required=True)
    ap.add_argument("--still", action="append", default=[], help="图片文件=中文说明=English caption")
    ap.add_argument("--frame", action="append", default=[], help="从成片取一帧：秒=中文说明=English caption")
    ap.add_argument("--poster", type=float, default=1.5)
    ap.add_argument("--crf", type=int, default=24)
    a = ap.parse_args()
    d = OUT / a.slug
    for f in d.glob("*"):
        f.unlink()
    d.mkdir(parents=True, exist_ok=True)
    ff("-i", a.video, "-an", "-vf", "scale=1280:720:flags=lanczos,setsar=1", "-c:v", "libx264", "-preset", "slow",
       "-crf", a.crf, "-pix_fmt", "yuv420p", "-movflags", "+faststart", d / "loop.mp4")
    ff("-ss", a.poster, "-i", d / "loop.mp4", "-frames:v", 1, "-q:v", 3, d / "poster.jpg")
    stills = []
    for k, s in enumerate(a.still):
        src, zh, en = s.split("=", 2)
        ff("-i", src, "-vf", "scale=1600:-2:flags=lanczos", "-q:v", 3, d / f"s{k + 1}.jpg")
        stills.append({"src": f"s{k + 1}.jpg", "zh": zh, "en": en})
    for k, s in enumerate(a.frame):
        t, zh, en = s.split("=", 2)
        ff("-ss", t, "-i", a.video, "-frames:v", 1, "-vf", "scale=1600:-2:flags=lanczos", "-q:v", 3, d / f"f{k + 1}.jpg")
        stills.append({"src": f"f{k + 1}.jpg", "zh": zh, "en": en})
    m = {"video": "loop.mp4", "poster": "poster.jpg", "caption": {"zh": a.caption[0], "en": a.caption[1]}, "stills": stills}
    (d / "media.json").write_text(json.dumps(m, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(a.slug, {f.name: f.stat().st_size // 1024 for f in sorted(d.iterdir())})


if __name__ == "__main__":
    main()
