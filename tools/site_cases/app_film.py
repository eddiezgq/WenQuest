"""第 190 轮：软件演示短片（网页版 PPT + 真页面录屏）——问渠轴承、问渠凸轮在本机现场跑，放进 app_film.html 的“舞台”，
镜头推近、黄框标出关键处，逐帧推进时钟截图，ffmpeg 合成 12 秒 1920×1080。

    python3 tools/site_cases/app_film.py bearing|cam            # 出 /tmp/wq-app-film/<案例>.mp4

黄框的位置不手写坐标：按文字或选择器在真实页面里找到元素，量出它在屏幕里的位置。片子里的说明只说界面上看得见的东西。"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import case_media  # noqa: E402  本机网站、两个应用的接口（与第一版素材同一套）

OUT = Path(tempfile.gettempdir()) / "wq-app-film"
W, H = 1440, 900          # 应用的视口（屏幕里显示的大小）

FILMS = {
    "bearing": {
        "src": "/bearing/?example=demo-angular&embed=1", "url_label": "WenQuest Bearing",
        "titles": [{"t": [0.3, 3.0], "kicker": "WenQuest Bearing", "en": "See the load on every ball", "y": 0.36,
                    "sub": "Design checks for rolling bearings, in the browser"},
                   {"t": [10.4, 12.0], "en": "Every check listed. Missing data says unknown.", "y": 0.40, "sub": "Built with WenQuest."}],
        "find": {"checks": "Checks", "loads": "Ball loads"},
        "shots": [{"t": 0.0, "at": "center", "z": 0.42, "ry": -12, "rx": 3, "sx": 0.79},
                  {"t": 2.9, "at": "center", "z": 0.44, "ry": -13, "rx": 3, "sx": 0.79},   # 片头字在时镜头不推
                  {"t": 4.0, "at": "loads", "z": 0.95, "ry": -10, "rx": 3, "sx": 0.62},
                  {"t": 5.8, "at": "loads", "z": 1.25, "ry": -6, "rx": 2, "sx": 0.62},
                  {"t": 6.6, "at": "checks", "z": 1.25, "ry": -6, "rx": 2, "sx": 0.62},
                  {"t": 9.8, "at": "center", "z": 0.42, "ry": -12, "rx": 3, "sx": 0.79},
                  {"t": 12.0, "at": "center", "z": 0.42, "ry": -12, "rx": 3, "sx": 0.79}],
        "callouts": [{"t": [3.8, 6.3], "on": "loads", "pad": [10, 10, 330, 270], "label": "Load on each ball, solved"},
                     {"t": [7.0, 9.8], "on": "checks", "pad": [10, 10, 330, 420], "label": "Pass, or unknown when data is missing"}],
    },
    "cam": {
        "src": "/cam/?example=sewing-takeup-groove&embed=1", "url_label": "WenQuest Cam",
        "titles": [{"t": [0.3, 3.0], "kicker": "WenQuest Cam", "en": "From motion to cam profile", "y": 0.36,
                    "sub": "Checked all the way to the calculation sheet"},
                   {"t": [10.4, 12.0], "en": "Profile, pressure angle and curves, live.", "y": 0.40, "sub": "Built with WenQuest."}],
        "find": {"checks": "Checks", "curves": "Displacement s"},
        "shots": [{"t": 0.0, "at": "center", "z": 0.42, "ry": -12, "rx": 3, "sx": 0.79},
                  {"t": 2.9, "at": "center", "z": 0.44, "ry": -13, "rx": 3, "sx": 0.79},   # 片头字在时镜头不推
                  {"t": 4.0, "at": "center", "pt": (620, 560), "z": 0.92, "ry": -10, "rx": 3, "sx": 0.58},
                  {"t": 5.6, "at": "center", "pt": (560, 420), "z": 1.0, "ry": -6, "rx": 2, "sx": 0.58},
                  {"t": 6.6, "at": "checks", "z": 1.30, "ry": -6, "rx": 2, "sx": 0.62},
                  {"t": 9.8, "at": "center", "z": 0.42, "ry": -12, "rx": 3, "sx": 0.79},
                  {"t": 12.0, "at": "center", "z": 0.42, "ry": -12, "rx": 3, "sx": 0.79}],
        "callouts": [{"t": [3.8, 6.3], "on": "curves", "pad": [10, 10, 1080, 150], "label": "Motion curves follow the cam"},
                     {"t": [7.0, 9.8], "on": "checks", "pad": [10, 10, 330, 420], "label": "Every check, with its limit"}],
    },
}


def locate(srv, film: dict) -> dict:
    """在真实应用里量出要看 / 要框的地方（视口 1440×900 里的像素）。"""
    from playwright.sync_api import sync_playwright
    out = {"center": (W / 2, H / 2, 0, 0)}
    with sync_playwright() as p:
        b, ctx = case_media.browser(p, srv.base, W, H)
        pg = ctx.new_page()
        pg.goto(srv.base + film["src"])
        pg.wait_for_timeout(5000)
        for k, text in film["find"].items():   # 按界面上看得见的原文找（完全相同、可见的第一个）
            loc = [e for e in pg.get_by_text(text, exact=True).all() if e.is_visible()]
            if not loc:
                raise SystemExit(f"{film['src']}：界面上找不到“{text}”")
            bb = loc[0].bounding_box()
            out[k] = (bb["x"], bb["y"], bb["width"], bb["height"])
            print(k, [round(v) for v in out[k]])
        b.close()
    return out


def build(srv, name: str) -> Path:
    from playwright.sync_api import sync_playwright
    f = FILMS[name]
    pos = locate(srv, f)
    shots = []
    for s in f["shots"]:
        x, y, w, h = pos[s["at"]]
        dx, dy = s.get("off", (160, 140))   # 看的点 = 元素左上角 + off（屏幕里的像素）
        fx, fy = (x, y) if s["at"] == "center" else (x + dx, y + dy)
        if "pt" in s:   # 直接给屏幕里的看点（像素）
            fx, fy = s["pt"]
        shots.append({"t": s["t"], "fx": fx, "fy": fy, "z": s["z"], "ry": s["ry"], "rx": s["rx"], "sx": s["sx"]})
    calls = []
    for c in f["callouts"]:
        x, y, _w, _h = pos[c["on"]]
        l, t, w, h = c["pad"]
        calls.append({"t": c["t"], "rect": [x - l, y - t, w, h], "label": c["label"]})
    film = {"kind": "iframe", "src": srv.base + f["src"], "w": W, "h": H, "url_label": f["url_label"],
            "shots": shots, "callouts": calls, "titles": f["titles"], "pops": f.get("pops", [])}
    d = OUT / name
    shutil.rmtree(d, ignore_errors=True)
    (d / "f").mkdir(parents=True)
    stage = (HERE / "app_film.html").read_text(encoding="utf-8").replace(
        "<script>\n// 片子的数据", f"<script>window.FILM = {json.dumps(film)};</script>\n<script>\n// 片子的数据")
    page = d / "stage.html"
    page.write_text(stage, encoding="utf-8")
    shutil.copy(page, Path(srv.root) / "_stage.html")
    with sync_playwright() as p:
        b, ctx = case_media.browser(p, srv.base, 1920, 1080)
        pg = ctx.new_page()
        pg.clock.install()
        pg.goto(srv.base + "/_stage.html")
        pg.clock.run_for(3000)
        pg.wait_for_timeout(5000)
        for i in range(360):
            pg.evaluate(f"window.WQ_FRAME({i / 30})")
            pg.clock.run_for(33)
            pg.screenshot(path=str(d / "f" / f"{i:04d}.jpg"), type="jpeg", quality=92)
        b.close()
    mp4 = OUT / f"{name}.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", "30", "-i", str(d / "f" / "%04d.jpg"), "-c:v", "libx264",
                    "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(mp4)], check=True)
    return mp4


if __name__ == "__main__":
    with case_media.Server() as srv:
        srv.root = case_media.TMP / "www"
        for n in sys.argv[1:]:
            print(build(srv, n))
