"""第 189 轮：美国站首页的视频与图片，从现有素材剪出来（可重跑，参数写死）。

    python3 tools/site_home/media.py --ops ../wenquest-ops            # 全部
    python3 tools/site_home/media.py --ops ../wenquest-ops --skip-film # 不重录三维页（用上次录的帧）

素材全是我们自己的（Eddie 12-11：只用自己的真录屏和三维，不用图库照片）：
- 真页面按帧录制：WQ-LS 平缝机三维页（factory/digital/web/public/wqls/）、SCARA 案例页（site/cases/scara.html）。
  浏览器时钟一步 1/30 秒、每帧截图（需要 playwright + chromium；本机约 3 分钟一段）。
- 现有录屏：问渠 CAD 介绍（英文）、问渠 CAM、六轴机械臂三维动画（site/cases/video3d/）、
  wenquest-ops 的英文帮助录屏（--ops 指向 wenquest-ops 仓库，读 web/src/help/media/*.webm）。

输出到 site/media/home/：hero-1280.mp4、hero-854.mp4、hero.jpg（封面）、p-*.mp4 / p-*.jpg（产品短片与封面）、
f-*.jpg（专题大图）。只用 ffmpeg 与本机 CPU，不开租用 GPU。
"""
from __future__ import annotations

import argparse
import functools
import http.server
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "site" / "media" / "home"
FRAMES = Path(tempfile.gettempdir()) / "wq-home-frames"
CAD = ROOT / "apps/web/src/static/help/wqcad/media/wqcad-intro-en.mp4"
CAM = ROOT / "apps/cam/public/help/media/fc-02-cam-system.mp4"
ARM = ROOT / "site/cases/video3d/arm-pick-place.mp4"
X264 = ["-an", "-c:v", "libx264", "-preset", "veryfast", "-movflags", "+faststart"]
S = "setsar=1,fps=30,format=yuv420p"


def ff(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True)


# ---------------------------------------------------------------- 真页面按帧录制

def film(root: Path, page: str, out: Path, n: int, clip: tuple, js: str = ""):
    from playwright.sync_api import sync_playwright

    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
            pg = b.new_page(viewport={"width": 1280, "height": 720})
            pg.clock.install()
            pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/{page}")
            pg.clock.run_for(3000)
            pg.wait_for_timeout(2500)
            pg.clock.run_for(500)
            if js:
                pg.evaluate(js)
                pg.clock.run_for(500)
            pg.screenshot(path=str(out / "full.jpg"), type="jpeg", quality=88)   # 整页，专题大图用
            x, y, w, h = clip
            for i in range(n):
                pg.clock.run_for(33)
                pg.screenshot(path=str(out / f"{i:04d}.jpg"), type="jpeg", quality=88,
                              clip={"x": x, "y": y, "width": w, "height": h})
            b.close()
    finally:
        srv.shutdown()


def click(*labels):
    names = ",".join(f'"{x}"' for x in labels)
    return f'[...document.querySelectorAll("button")].filter(b=>[{names}].includes(b.textContent.trim())).forEach(b=>b.click())'


def film_all():
    wqls = ROOT / "factory/digital/web/public"
    film(wqls, "wqls/index.html", FRAMES / "wqls1", 90, (520, 110, 720, 405), click("Fast"))
    film(wqls, "wqls/index.html", FRAMES / "wqls2", 90, (520, 110, 720, 405), click("See-through", "Fast"))
    film(ROOT / "site", "cases/scara.html", FRAMES / "scara", 105, (672, 144, 536, 440))


# ---------------------------------------------------------------- 首屏

def background(path: Path):
    from PIL import Image, ImageDraw, ImageFilter
    W, H = 1280, 720
    bg = Image.new("RGB", (W, H), (11, 13, 16))
    g = Image.new("L", (W, H), 0)
    ImageDraw.Draw(g).ellipse((560, -80, 1400, 640), fill=70)
    bg = Image.composite(Image.new("RGB", (W, H), (38, 50, 66)), bg, g.filter(ImageFilter.GaussianBlur(150)))
    sh = Image.new("L", (W, H), 0)
    ImageDraw.Draw(sh).rectangle((500, 150, 1240, 575), fill=210)
    bg = Image.composite(Image.new("RGB", (W, H), (0, 0, 0)), bg, sh.filter(ImageFilter.GaussianBlur(26)))
    bg.save(path)


def hero(ops: Path):
    """7 个镜头，每个 2.6 秒、交叉 0.4 秒，共约 15.8 秒；界面像一块屏幕放在右边，左边留给文字。"""
    bg = FRAMES / "bg.png"
    background(bg)
    T = 2.6
    media = ops / "web/src/help/media"
    F = "scale=740:-2,pad=iw+2:ih+2:1:1:color=0x3a4250"
    P = "overlay=W-w-40:(H-h)/2:shortest=1"
    ins = ["-framerate", 30, "-i", FRAMES / "wqls1/%04d.jpg", "-framerate", 30, "-i", FRAMES / "wqls2/%04d.jpg",
           "-ss", 148, "-t", T, "-i", CAD, "-framerate", 30, "-i", FRAMES / "scara/%04d.jpg",
           "-ss", 4, "-t", T, "-i", ARM, "-ss", 3, "-t", T, "-i", media / "dashboard.webm",
           "-ss", 8, "-t", T, "-i", media / "measurement-data.webm", "-loop", 1, "-t", T, "-i", bg]
    fc = (f"[7:v]split=7[g1][g2][g3][g4][g5][g6][g7];"
          f"[0:v]trim=duration={T},{F}[u1];[g1][u1]{P},{S}[a];"
          f"[1:v]trim=duration={T},{F}[u2];[g2][u2]{P},{S}[b];"
          f"[2:v]crop=1600:860:0:40,{F}[u3];[g3][u3]{P},{S}[c];"
          f"[3:v]trim=duration={T},scale=740:-2,pad=740:608:0:(oh-ih)/2:color=0x0f171c,crop=740:416:0:96,"
          f"pad=iw+2:ih+2:1:1:color=0x3a4250[u4];[g4][u4]{P},{S}[d];"
          f"[4:v]crop=900:506:40:100,{F}[u5];[g5][u5]{P},{S}[e];"
          f"[5:v]crop=1280:700:0:0,{F}[u6];[g6][u6]{P},{S}[f];"
          f"[6:v]crop=1280:700:0:0,{F}[u7];[g7][u7]{P},{S}[h];"
          "[a][b]xfade=duration=0.4:offset=2.2[x1];[x1][c]xfade=duration=0.4:offset=4.4[x2];"
          "[x2][d]xfade=duration=0.4:offset=6.6[x3];[x3][e]xfade=duration=0.4:offset=8.8[x4];"
          "[x4][f]xfade=duration=0.4:offset=11[x5];[x5][h]xfade=duration=0.4:offset=13.2[v]")
    big = OUT / "hero-1280.mp4"
    ff(*ins, "-filter_complex", fc, "-map", "[v]", *X264, "-crf", 27, big)
    ff("-i", big, "-vf", "scale=854:480", *X264, "-crf", 29, OUT / "hero-854.mp4")
    ff("-ss", 1.2, "-i", big, "-frames:v", 1, "-q:v", 4, OUT / "hero.jpg")


# ---------------------------------------------------------------- 产品短片（产品清单 /01–/06，鼠标移上去才播）

def clips(ops: Path):
    media = ops / "web/src/help/media"
    ops_crop = "crop=1080:607:200:30,scale=960:540"
    jobs = {
        "quality": (media / "nonconformances.webm", 10, ops_crop),   # 不合格报告：处置、签字关闭
        "erp": (media / "dashboard.webm", 1, ops_crop),            # 从采购到收款一条链（开头几秒没有教学提示窗）
        "shopfloor": (media / "udi-and-scanning.webm", 9, ops_crop),  # 生产记录逐步判定、标签
        "cad": (CAD, 52, "crop=1600:860:0:40,scale=960:-2"),        # 建模
        "cam": (CAM, 10, "scale=960:-2"),                            # 车铣与仿真
        "sim": (CAD, 158, "crop=1600:860:0:40,scale=960:-2"),       # 有限元
    }
    for name, (src, ss, vf) in jobs.items():
        out = OUT / f"p-{name}.mp4"
        ff("-ss", ss, "-t", 8, "-i", src, "-vf", f"{vf},{S}", *X264, "-crf", 28, out)
        ff("-ss", 3, "-i", out, "-frames:v", 1, "-q:v", 5, OUT / f"p-{name}.jpg")


# ---------------------------------------------------------------- 专题大图（16:9）

def stills(ops: Path):
    media = ops / "web/src/help/media"
    fit = "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720"
    ff("-ss", 5, "-i", media / "dashboard.webm", "-frames:v", 1, "-vf", "crop=1280:720:0:0", "-q:v", 4,
       OUT / "f-quality-erp.jpg")
    ff("-ss", 150, "-i", CAD, "-frames:v", 1, "-vf", fit, "-q:v", 4, OUT / "f-quality-cad.jpg")
    ff("-i", FRAMES / "wqls1/full.jpg", "-vf", fit, "-q:v", 4, OUT / "f-wqls.jpg")
    ff("-i", FRAMES / "scara/full.jpg", "-vf", fit, "-q:v", 4, OUT / "f-robots.jpg")
    ff("-i", ROOT / "tools/site_cn/assets/platform-12steps.jpg", "-vf", fit, "-q:v", 4, OUT / "f-factory.jpg")


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--ops", required=True, type=Path, help="wenquest-ops 仓库（读帮助录屏）")
    ap.add_argument("--skip-film", action="store_true", help="不重录三维页，用上次的帧")
    a = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    FRAMES.mkdir(parents=True, exist_ok=True)
    if not a.skip_film:
        film_all()
    hero(a.ops)
    clips(a.ops)
    stills(a.ops)
    for f in sorted(OUT.iterdir()):
        print(f"{f.stat().st_size // 1024:6d} KB  {f.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
