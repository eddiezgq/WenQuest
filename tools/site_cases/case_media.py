"""第 190 轮：美国站案例页的视频和图片（site/media/cases/<slug>/：loop.mp4、poster.jpg、若干 .jpg、media.json）。

    python3 tools/site_cases/case_media.py --ops ../wenquest-ops            # 全部
    python3 tools/site_cases/case_media.py --ops ../wenquest-ops cam bearing # 只做这几个

素材只用我们自己的：本站页面和三维模型（逐帧推进时钟录，不是屏幕录像软件）、问渠轴承 / 问渠凸轮（apps/ 现场构建，
services/ 起本机接口）、WQ-LS 虚拟样机页面、问渠 CAD / CAM 的录屏、质量 + ERP 的帮助录屏（wenquest-ops）。
不用图库照片，不开租用 GPU。图表的数一个都不手写：从 tools/site_cases/robots/ 里的报告快照读。
大小：每页视频 ≤ 1 MB、整页新增 ≤ 1.5 MB（test_site_linkcheck 检查）。
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "site" / "media" / "cases"
TMP = Path(tempfile.gettempdir()) / "wq-case-media"
X264 = ["-an", "-c:v", "libx264", "-preset", "veryfast", "-movflags", "+faststart", "-pix_fmt", "yuv420p"]
CAD = ROOT / "apps/web/src/static/help/wqcad/media/wqcad-intro-en.mp4"
CAMV = ROOT / "apps/cam/public/help/media/fc-02-cam-system.mp4"
V3D = ROOT / "site/cases/video3d"


def ff(*a):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *map(str, a)], check=True)


# ---------------------------------------------------------------- 本机网站（站点 + 两个应用 + WQ-LS），接口转给本机服务

def www() -> Path:
    root = TMP / "www"
    shutil.rmtree(root, ignore_errors=True)
    root.mkdir(parents=True)
    for f in (ROOT / "site").iterdir():
        (root / f.name).symlink_to(f)
    (root / "wqls").symlink_to(ROOT / "factory/digital/web/public/wqls")
    for app in ("bearing", "cam"):
        dist = TMP / "apps" / app
        if not (dist / "index.html").exists():
            subprocess.run(["npm", "ci", "--silent"], cwd=ROOT / "apps" / app, check=True)
            subprocess.run(["npx", "vite", "build", "--outDir", str(dist), "--emptyOutDir"], cwd=ROOT / "apps" / app,
                           check=True, capture_output=True)
        (root / app).symlink_to(dist)
    return root


class Server:
    def __enter__(self):
        class H(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a):
                pass
        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(www())))
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.srv.server_address[1]}"
        self.apis = []
        for app, port in (("bearing", 8101), ("cam", 8102)):   # 线上由 Caddy 去掉 /bearing、/cam 前缀转给服务
            self.apis.append(subprocess.Popen([sys.executable, "-m", "uvicorn", "app:app", "--port", str(port)],
                                              cwd=ROOT / "services" / app, stdout=subprocess.DEVNULL,
                                              stderr=subprocess.DEVNULL))
        time.sleep(5)
        return self

    def __exit__(self, *a):
        self.srv.shutdown()
        for p in self.apis:
            p.terminate()


def browser(p, base: str, w=1280, h=720):
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    ctx = b.new_context(viewport={"width": w, "height": h})
    ctx.add_init_script("try{localStorage.setItem('wq-site-lang2','en');localStorage.setItem('lang','en')}catch(e){}")
    def make(app, port):
        def handler(route):
            u = re.sub(r"^https?://[^/]+/" + app, f"http://127.0.0.1:{port}", route.request.url)
            route.fulfill(response=route.fetch(url=u))
        return handler
    for app, port in (("bearing", 8101), ("cam", 8102)):
        ctx.route(f"**/{app}/api/**", make(app, port))
    return b, ctx


# ---------------------------------------------------------------- 录制

def film(srv, url: str, name: str, n: int, *, clip=None, setup="", schedule=None, step3d=False, w=1280, h=720,
         stills=(), el=None, ms=33):
    """逐帧推进页面时钟（或三维页面自己的 WQ_STEP）截 JPEG；schedule={帧号: js} 在指定帧执行（切页签）。
    stills=[(帧号, 文件名, clip 或 None)] 顺便存图。"""
    from playwright.sync_api import sync_playwright
    d = TMP / "frames" / name
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    keep = {k: (fn, c) for k, fn, c in stills}
    with sync_playwright() as p:
        b, ctx = browser(p, srv.base, w, h)
        if step3d:
            ctx.add_init_script("window.WQ_RECORDING=true")
        pg = ctx.new_page()
        if not step3d:
            pg.clock.install()
        pg.goto(srv.base + url)
        if not step3d:
            pg.clock.run_for(3000)
        pg.wait_for_timeout(4000)
        pg.evaluate(HIDE)
        if setup:
            pg.evaluate(setup)
            pg.wait_for_timeout(1200)
        if el:   # 只录这个元素（滚到画面中间）
            pg.locator(el).first.scroll_into_view_if_needed()
            bb = pg.locator(el).first.bounding_box()
            clip = {"x": bb["x"], "y": bb["y"], "width": bb["width"] // 2 * 2, "height": bb["height"] // 2 * 2}
        for i in range(n):
            if schedule and i in schedule:
                pg.evaluate(schedule[i])
                pg.wait_for_timeout(900)
            if step3d:
                pg.evaluate("window.WQ_STEP(33.3)")
            else:
                pg.clock.run_for(ms)
            pg.screenshot(path=str(d / f"{i:04d}.jpg"), type="jpeg", quality=90, clip=clip)
            if i in keep:
                fn, c = keep[i]
                pg.screenshot(path=str(TMP / fn), type="jpeg", quality=90, clip=c)
        b.close()
    return d


def shot(srv, url: str, fn: str, *, clip=None, setup="", w=1280, h=800, wait=4000, el=None):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b, ctx = browser(p, srv.base, w, h)
        pg = ctx.new_page()
        pg.goto(srv.base + url)
        pg.wait_for_timeout(wait)
        pg.evaluate(HIDE)
        if setup:
            pg.evaluate(setup)
            pg.wait_for_timeout(1500)
        if el:
            pg.locator(el).first.screenshot(path=str(TMP / fn), type="jpeg", quality=90)
        else:
            pg.screenshot(path=str(TMP / fn), type="jpeg", quality=90, clip=clip)
        b.close()


def encode(frames: Path, slug: str, crf=28, scale="960:-2", fps=30):
    o = OUT / slug
    o.mkdir(parents=True, exist_ok=True)
    ff("-framerate", fps, "-i", frames / "%04d.jpg", "-vf", f"scale={scale},crop=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1", *X264, "-crf", crf, o / "loop.mp4")
    ff("-ss", 1.0, "-i", o / "loop.mp4", "-frames:v", 1, "-q:v", 4, o / "poster.jpg")


def from_video(srcs: list[tuple], slug: str, crf=28):
    """几段现成录屏剪成一段：[(文件, 起点 s, 长 s, 裁切 vf)]，段间 0.4 s 交叉。"""
    o = OUT / slug
    o.mkdir(parents=True, exist_ok=True)
    ins, fc, last, off = [], "", None, 0.0
    for k, (src, ss, t, vf) in enumerate(srcs):
        ins += ["-ss", ss, "-t", t, "-i", src]
        fc += f"[{k}:v]{vf},scale=960:540:force_original_aspect_ratio=increase,crop=960:540,setsar=1,fps=30,format=yuv420p[s{k}];"
    for k, (_, _, t, _) in enumerate(srcs):
        if k == 0:
            last, off = "s0", t
            continue
        off -= 0.4
        fc += f"[{last}][s{k}]xfade=duration=0.4:offset={off:.2f}[x{k}];"
        last, off = f"x{k}", off + t
    ff(*ins, "-filter_complex", fc.rstrip(";"), "-map", f"[{last}]", *X264, "-crf", crf, o / "loop.mp4")
    ff("-ss", 1.0, "-i", o / "loop.mp4", "-frames:v", 1, "-q:v", 4, o / "poster.jpg")


def still(src: Path, slug: str, fn: str, vf="scale=1280:-2", ss=None):
    o = OUT / slug
    o.mkdir(parents=True, exist_ok=True)
    pre = ["-ss", ss] if ss is not None else []
    ff(*pre, "-i", src, "-frames:v", 1, "-vf", vf, "-q:v", 5, o / fn)


def manifest(slug: str, cap: tuple, stills: list[tuple]):
    m = {"video": "loop.mp4", "poster": "poster.jpg", "caption": {"zh": cap[0], "en": cap[1]},
         "stills": [{"src": s, "zh": z, "en": e} for s, z, e in stills]}
    (OUT / slug / "media.json").write_text(json.dumps(m, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


# ---------------------------------------------------------------- 图表（数从报告快照读）

def table_rows(md: str, first: str) -> list[list[str]]:
    rows = []
    for ln in md.splitlines():
        c = [x.strip() for x in ln.strip().strip("|").split("|")]
        if ln.startswith("|") and c and re.fullmatch(first, c[0]):
            rows.append(c)
    return rows


CHART_CSS = """body{margin:0;background:#f4f3ee;font:15px/1.4 'IBM Plex Sans',system-ui,sans-serif;color:#1b2328}
.c{width:1200px;height:750px;padding:44px 56px;box-sizing:border-box}h2{margin:0 0 4px;font-size:30px;font-weight:600}
p{margin:0 0 18px;color:#55626a;font-size:17px}.lg{display:flex;gap:22px;margin:0 0 8px;font-size:16px;color:#33404a}
.lg i{display:inline-block;width:14px;height:14px;border-radius:3px;margin-right:7px;vertical-align:-2px}
svg text{font-family:'IBM Plex Sans',system-ui,sans-serif}"""


def bars_svg(groups, series, colors, unit, w=1088, h=520, limit=None):
    """竖条图：groups=[类名]，series=[[值…]…]；同一根坐标轴，条端 4px 圆角，2px 间隔，网格浅。"""
    vmax = max(max(s) for s in series)
    if limit:
        vmax = max(vmax, limit[0])
    top = vmax * 1.15
    pl, pb, pt = 64, 40, 10
    ph = h - pb - pt
    gw = (w - pl) / len(groups)
    bw = min(46, (gw - 30) / len(series))
    y = lambda v: pt + ph - v / top * ph
    out = [f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}">']
    step = [x for x in (0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100) if top / x <= 6][0]
    v = 0.0
    while v <= top:
        out.append(f'<line x1="{pl}" x2="{w}" y1="{y(v):.1f}" y2="{y(v):.1f}" stroke="#d9dcd6"/>'
                   f'<text x="{pl - 10}" y="{y(v) + 5:.1f}" text-anchor="end" font-size="14" fill="#55626a">{v:g}</text>')
        v = round(v + step, 6)
    out.append(f'<text x="0" y="14" font-size="14" fill="#55626a">{unit}</text>')
    for gi, g in enumerate(groups):
        x0 = pl + gi * gw + (gw - bw * len(series) - 2 * (len(series) - 1)) / 2
        for si, s in enumerate(series):
            val = s[gi]
            x = x0 + si * (bw + 2)
            hh = max(0.0, y(0) - y(val))
            out.append(f'<path d="M{x:.1f},{y(0):.1f} v{-max(hh - 4, 0):.1f} q0,-4 4,-4 h{bw - 8:.1f} q4,0 4,4 v{max(hh - 4, 0):.1f} z" '
                       f'fill="{colors[si]}"><title>{g}: {val:g} {unit}</title></path>')
            out.append(f'<text x="{x + bw / 2:.1f}" y="{y(val) - 8:.1f}" text-anchor="middle" font-size="14" fill="#1b2328">{val:g}</text>')
        out.append(f'<text x="{pl + gi * gw + gw / 2:.1f}" y="{h - 12}" text-anchor="middle" font-size="16" fill="#1b2328">{g}</text>')
    if limit:
        out.append(f'<line x1="{pl}" x2="{w}" y1="{y(limit[0]):.1f}" y2="{y(limit[0]):.1f}" stroke="#b3261e" stroke-width="2" stroke-dasharray="6 5"/>'
                   f'<text x="{w - 4}" y="{y(limit[0]) - 8:.1f}" text-anchor="end" font-size="15" fill="#b3261e">{limit[1]}</text>')
    out.append("</svg>")
    return "".join(out)


def chart(fn: str, title: str, sub: str, legend, svg: str):
    from playwright.sync_api import sync_playwright
    lg = "".join(f'<span><i style="background:{c}"></i>{t}</span>' for t, c in legend) if legend else ""
    html = (f'<!doctype html><meta charset="utf-8"><style>{CHART_CSS}</style><div class="c"><h2>{title}</h2><p>{sub}</p>'
            f'<div class="lg">{lg}</div>{svg}</div>')
    f = TMP / (fn + ".html")
    f.write_text(html, encoding="utf-8")
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1200, "height": 750})
        pg.goto(f.as_uri())
        pg.screenshot(path=str(TMP / fn), type="jpeg", quality=92)
        b.close()


BLUE, AMBER = "#3f6f8f", "#d99a00"   # 两个系列：蓝 / 琥珀（色盲下也分得开），文字一律深色


# ---------------------------------------------------------------- 各案例

def teaching_arm(srv):
    fr = film(srv, "/cases/teaching-arm.html", "teaching-arm", 330, step3d=True,
              setup=FULL3D.replace("WQ_ZOOM=0.62", "WQ_ZOOM=0.7"), stills=[(70, "ta-a.jpg", None), (230, "ta-b.jpg", None)])
    encode(fr, "teaching-arm")
    md = (HERE / "robots/teaching-arm/report.md").read_text(encoding="utf-8")
    rows = [r for r in table_rows(md, r"j\d") if len(r) >= 6 and re.fullmatch(r"[\d.]+", r[1])]
    rows = [r for r in rows if r[1] != "0"][:4]   # 力矩对照表（估算 / 复核峰值）；j5 两边都是 0 不画
    chart("ta-chart.jpg", "Peak joint torque: estimate vs. real assembly",
          "Multibody dynamics re-run on the 3D assembly (verify-result.json · compare); j5 is 0 in both and not drawn.",
          [("Estimated at part selection", BLUE), ("Re-checked on the real assembly", AMBER)],
          bars_svg([r[0] for r in rows], [[float(r[1]) for r in rows], [float(r[2]) for r in rows]], [BLUE, AMBER], "N·m"))
    for fn in ("ta-a.jpg", "ta-b.jpg", "ta-chart.jpg"):
        still(TMP / fn, "teaching-arm", fn)
    manifest("teaching-arm", ("整机三维装配在做一段取放动作：五个关节用同一种模组",
                              "The full 3D assembly running a pick-and-place: five joints, one module type"),
             [("ta-a.jpg", "三维装配：20 个零件，整机 1.912 kg", "3D assembly: 20 parts, 1.912 kg in all"),
              ("ta-b.jpg", "伸出去取料的姿态", "Reaching out to pick"),
              ("ta-chart.jpg", "关节峰值力矩：选件时估算与真实装配复核对照", "Peak joint torque: estimate vs. re-check on the real assembly")])


def sewing_loader(srv):
    fr = film(srv, "/cases/sewing-loader.html", "sewing-loader", 330, step3d=True,
              setup=FULL3D.replace("WQ_ZOOM=0.62", "WQ_ZOOM=0.85"), stills=[(40, "sl-a.jpg", None), (120, "sl-b.jpg", None)])
    encode(fr, "sewing-loader")
    md = (HERE / "robots/sewing-loader/report.md").read_text(encoding="utf-8")
    moves = [r for r in table_rows(md, r"[a-z_0-9]+") if len(r) == 6 and re.fullmatch(r"[\d.]+", r[2])]
    tot, req = re.search(r"停留 ([\d.]+) s，要求 ≤ ([\d.]+) s", md).groups()
    chart("sl-cycle.jpg", f"One cycle: {len(moves)} moves, {tot} s against {req} s",
          "Cycle-time check from the multibody run (build-result.json · cycle_time); time includes dwell.",
          None, bars_svg([m[0].replace("_", " ") for m in moves], [[float(m[2]) for m in moves]], [BLUE], "s"))
    rej = (HERE / "robots/sewing-loader/rejected.md").read_text(encoding="utf-8")
    cant = float(re.search(r"= ([\d.]+) mm，要求 ±1 mm", next(ln for ln in rej.splitlines() if "变形 不通过" in ln)).group(1))
    both = float(re.search(r"= ([\d.]+) mm，要求 ±1 mm", md).group(1))
    chart("sl-accuracy.jpg", "Placement error: cantilever vs. double-sided gantry",
          "Gantry deflection at the tool point + module repeatability (cad-result.json · judge). The cantilever was rejected by code.",
          None, bars_svg(["Cantilever (AI's first pick)", "Double-sided (adopted)"], [[cant, both]], [BLUE], "mm",
                         limit=(1.0, "requirement ±1 mm")))
    for fn in ("sl-a.jpg", "sl-b.jpg", "sl-cycle.jpg", "sl-accuracy.jpg"):
        still(TMP / fn, "sewing-loader", fn)
    manifest("sewing-loader", ("双侧支撑龙门：从取料区（黄）取裁片、转 90°、放到送料台（蓝）",
                               "Double-sided gantry: pick from the cutting table (yellow), turn 90°, place on the feed table (blue)"),
             [("sl-a.jpg", "三维装配：21 个零件，四根立柱", "3D assembly: 21 parts on four columns"),
              ("sl-accuracy.jpg", "放料误差：悬臂被程序判不通过，双侧支撑在要求内", "Placement error: the cantilever fails, the double-sided gantry passes"),
              ("sl-cycle.jpg", "一个节拍的六段动作", "The six moves of one cycle"),
              ("sl-b.jpg", "Y、Z、C 轴带着吸盘走到放料点", "Y, Z and C carry the cup to the place point")])


def part_viewer(srv, slug: str, cap, extra):
    """协作臂关节、SCARA：页面里的零件三维模型在转（按它在页上的大小录），另配页面里两步的结果（有限元、数控编程）。"""
    fr = film(srv, f"/cases/{slug}.html", slug, 270, el=".viewer", stills=[(60, f"{slug}-a.jpg", None)])
    encode(fr, slug)
    for n, fn in (("04", "fea"), ("06", "cnc")):
        shot(srv, f"/cases/{slug}.html", f"{slug}-{fn}.jpg", el="#detail", setup=STEP.format(n))
        still(TMP / f"{slug}-{fn}.jpg", slug, f"{fn}.jpg")
    still(TMP / f"{slug}-a.jpg", slug, "a.jpg")
    for old in ("layout.jpg", "detail.jpg"):
        (OUT / slug / old).unlink(missing_ok=True)
    manifest(slug, cap, [("a.jpg",) + extra[0], ("fea.jpg",) + extra[1], ("cnc.jpg",) + extra[2]])


def lockstitch(srv):
    """WQ-LS 虚拟样机：页面三维很重（软件渲染每帧 5–14 s），用第 189 轮录首页时存下的两段帧（快速、透视 + 快速，
    各 3 s），没有就现录；再接一段“一针是怎么缝成的”三维动画（裁掉右边中英双语读数面板与标题）。"""
    old = Path(tempfile.gettempdir()) / "wq-home-frames"
    segs = []
    for k, js in (("wqls1", ["Fast"]), ("wqls2", ["See-through", "Fast"])):
        fr = old / k
        if not (fr / "0089.jpg").exists():
            names = ",".join(f'"{x}"' for x in js)
            fr = film(srv, "/wqls/index.html", k, 90, clip={"x": 520, "y": 110, "width": 720, "height": 405},
                      setup=f'[...document.querySelectorAll("button")].filter(b=>[{names}].includes(b.textContent.trim())).forEach(b=>b.click())')
        mp = TMP / f"{k}.mp4"
        ff("-framerate", 30, "-i", fr / "%04d.jpg", "-frames:v", 90, "-vf", "crop=trunc(iw/2)*2:trunc(ih/2)*2", *X264, "-crf", 18, mp)
        segs.append((mp, 0, 3.0, "null"))
    segs.append((V3D / "lockstitch-one-stitch.mp4", 2, 4.2, "crop=900:506:0:130"))
    from_video(segs, "lockstitch")
    # 英文模式（?lang=en）；页头标题旁有一行中文小字，从标题下面裁
    body = {"x": 0, "y": 48, "width": 1280, "height": 720}
    shot(srv, "/wqls/timing.html?lang=en", "ls-timing.jpg", clip=body, w=1280, h=800, wait=6000)
    shot(srv, "/wqls/fea.html?lang=en", "ls-fea.jpg", clip=body, w=1280, h=800, wait=6000)
    still(TMP / "ls-timing.jpg", "lockstitch", "timing.jpg")
    still(TMP / "ls-fea.jpg", "lockstitch", "fea.jpg")
    (OUT / "lockstitch" / "dyn.jpg").unlink(missing_ok=True)
    still(V3D / "lockstitch-one-stitch.mp4", "lockstitch", "stitch.jpg", vf="crop=900:506:0:130,scale=1280:-2", ss=3)
    manifest("lockstitch", ("问渠自己设计的 WQ-LS 平缝机虚拟样机在转，接着看一针是怎么缝成的",
                            "WQ-LS, our own lockstitch virtual prototype, running; then how one stitch is formed"),
             [("timing.jpg", "WQ-LS 整机时序图：四个机构一圈里怎么配合", "WQ-LS timing diagram: how the four mechanisms work together in one turn"),
              ("fea.jpg", "WQ-LS 上轴有限元", "WQ-LS upper-shaft FEA"),
              ("stitch.jpg", "一针是怎么缝成的（三维动画）", "How one stitch is formed (3D animation)")])


def bearing(srv):
    tab = '[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="{}").click()'
    u = "/bearing/?example=demo-angular&embed=1"
    close = '[...document.querySelectorAll("button")].filter(b=>b.textContent.trim()==="Close").forEach(b=>b.click());'
    fr = film(srv, u, "bearing", 330, schedule={110: tab.format("Parts & 3D"), 220: close + tab.format("Inspection & SPC"),
                                              224: tab.format("Try with synthetic data"), 228: tab.format("Analyse")},
              stills=[(5, "br-design.jpg", None), (160, "br-3d.jpg", None), (300, "br-spc.jpg", None)])
    encode(fr, "bearing")
    for fn in ("br-design.jpg", "br-3d.jpg", "br-spc.jpg"):
        still(TMP / fn, "bearing", fn)
    manifest("bearing", ("问渠轴承：设计校核、零件与三维、检验与 SPC（示例数据为虚构）",
                         "WenQuest Bearing: design checks, parts and 3D, inspection and SPC (fictional demo data)"),
             [("br-design.jpg", "设计：剖面、滚动体载荷、逐条校核", "Design: section, ball loads, every check listed"),
              ("br-3d.jpg", "零件与三维", "Parts and 3D"),
              ("br-spc.jpg", "检验：圆度与波纹度（合成数据，仅作演示）", "Inspection: roundness and waviness (synthetic data, demo only)")])


def cam(srv):
    u = "/cam/?example=sewing-takeup-groove&embed=1"
    fr = film(srv, u, "cam", 300, stills=[(30, "cam-a.jpg", None)])
    encode(fr, "cam")
    shot(srv, u, "cam-curves.jpg", setup="window.scrollTo(0, 520)")
    still(TMP / "cam-a.jpg", "cam", "a.jpg")
    still(TMP / "cam-curves.jpg", "cam", "curves.jpg")
    shot(srv, "/cam/?example=barrel-feed&embed=1", "cam-barrel.jpg")   # 问渠 CAM 录屏是中文界面，英文页不用
    still(TMP / "cam-barrel.jpg", "cam", "barrel.jpg")
    (OUT / "cam" / "nc.jpg").unlink(missing_ok=True)
    manifest("cam", ("问渠凸轮：缝纫机挑线凸轮转一圈，压力角、位移、速度、加速度跟着走",
                     "WenQuest Cam: a sewing take-up cam turning, with pressure angle and motion curves following"),
             [("a.jpg", "凸轮廓线与逐条校核", "Cam profile and every check"),
              ("curves.jpg", "位移、速度、加速度、跃度曲线", "Displacement, velocity, acceleration and jerk"),
              ("barrel.jpg", "另一个示例：自动机送料圆柱凸轮（参数为虚构）", "Another example: a feed barrel cam for an automatic machine (fictional numbers)")])


def digital_thread(ops: Path):
    m = ops / "web/src/help/media"
    crop = "crop=1080:607:200:30"
    # webm 按输入跳转不准（会落回帮助页），看板放最后一段、用 trim 精确取 5–8 s
    from_video([(m / "nonconformances.webm", 10, 3.6, crop), (m / "measurement-data.webm", 8, 3.6, crop),
                (m / "dashboard.webm", 0, 8, "trim=start=5:duration=3,setpts=PTS-STARTPTS," + crop)], "digital-thread")
    still(m / "dashboard.webm", "digital-thread", "dashboard.jpg", vf="crop=1280:720:0:0", ss=5)
    still(m / "nonconformances.webm", "digital-thread", "ncr.jpg", vf="crop=1280:720:0:0", ss=12)
    still(m / "measurement-data.webm", "digital-thread", "spc.jpg", vf="crop=1280:720:0:0", ss=10)
    manifest("digital-thread", ("质量 + ERP 的真实操作录屏：看板、不合格报告、测量数据",
                                "Quality + ERP, recorded live: dashboard, nonconformance reports, measurement data"),
             [("dashboard.jpg", "看板：从采购到收款一条链", "Dashboard: one chain from purchasing to payment"),
              ("ncr.jpg", "不合格报告：处置、签字关闭", "Nonconformance report: disposition and sign-off"),
              ("spc.jpg", "测量数据与 SPC", "Measurement data and SPC")])


def video3d():
    # 两段原片都烧了中英双语字幕 / 标题：裁掉（英文页面上不露中文）
    from_video([(V3D / "arm-pick-place.mp4", 2, 5.0, "crop=900:506:0:150"),
                (V3D / "lockstitch-cinematic.mp4", 3, 5.0, "crop=960:540:160:20")], "video3d")
    still(V3D / "hook-loop-machine.jpg", "video3d", "hook.jpg")
    still(CAD, "video3d", "cad.jpg", vf="crop=1600:860:0:40,scale=1280:-2", ss=170)
    manifest("video3d", ("一句话出的三维仿真视频：六轴机械臂取放、平缝机一针",
                         "3D simulation videos from one sentence: a six-axis arm picking, a lockstitch forming a stitch"),
             [("hook.jpg", "旋梭钩线", "The rotary hook catching the loop"),
              ("cad.jpg", "问渠 CAD 里的应力云图", "A stress plot in WenQuest CAD")])


FULL3D = ("(()=>{const s=document.createElement('style');s.textContent='.r3d{position:fixed!important;inset:0;z-index:99999;"
          "aspect-ratio:auto!important;border:0!important;border-radius:0!important}.r3d .hint,.r3d button,"
          "[class^=wqa],[class*=\" wqa\"]{display:none!important}';document.head.appendChild(s);"
          "window.WQ_ZOOM=0.62;window.dispatchEvent(new Event('resize'));})()")
VIEWER_FULL = ("(()=>{const s=document.createElement('style');s.textContent='.viewer{position:fixed!important;inset:0;"
               "z-index:99999;background:#0b1317}.viewer canvas{width:100vw!important;height:100vh!important}"
               ".viewer .tabs,.viewer #cap,[class^=wqa]{display:none!important}';document.head.appendChild(s);"
               "window.dispatchEvent(new Event('resize'));})()")
HIDE = ("(()=>{const s=document.createElement('style');s.textContent='[class^=wqa],[class*=\" wqa\"]{display:none!important}';"
        "document.head.appendChild(s);})()")
STEP = "[...document.querySelectorAll('button.step')].find(b=>b.querySelector('.n').textContent==='{}').click()"
SCROLL_DETAIL = "document.getElementById('detail')&&document.getElementById('detail').scrollIntoView({block:'center'})"

JOBS = ["teaching-arm", "sewing-loader", "cobot-joint", "scara", "lockstitch", "bearing", "cam", "digital-thread", "video3d"]


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--ops", type=Path, required=True, help="wenquest-ops 仓库（质量 + ERP 的帮助录屏）")
    ap.add_argument("only", nargs="*")
    a = ap.parse_args()
    todo = a.only or JOBS
    TMP.mkdir(parents=True, exist_ok=True)
    with Server() as srv:
        for j in todo:
            t = time.time()
            if j == "teaching-arm":
                teaching_arm(srv)
            elif j == "sewing-loader":
                sewing_loader(srv)
            elif j == "cobot-joint":
                part_viewer(srv, j, ("协作臂肩关节的自制件三维模型", "Made parts of the cobot shoulder joint in 3D"),
                            [("自制件三维模型", "Made part in 3D"), ("第 4 步：拓扑优化与有限元", "Step 4: topology optimization and FEA"),
                             ("第 6 步：数控编程", "Step 6: CNC programming")])
            elif j == "scara":
                part_viewer(srv, j, ("SCARA 自制件三维模型", "SCARA made parts in 3D"),
                            [("自制件三维模型", "Made part in 3D"), ("第 4 步：拓扑优化与有限元", "Step 4: topology optimization and FEA"),
                             ("第 6 步：数控编程", "Step 6: CNC programming")])
            elif j == "lockstitch":
                lockstitch(srv)
            elif j == "bearing":
                bearing(srv)
            elif j == "cam":
                cam(srv)
            elif j == "digital-thread":
                digital_thread(a.ops)
            elif j == "video3d":
                video3d()
            size = sum(f.stat().st_size for f in (OUT / j).iterdir())
            print(f"{j}: {size // 1024} KB，{time.time() - t:.0f} s")


if __name__ == "__main__":
    os.environ.setdefault("PYTHONUNBUFFERED", "1")
    main()
