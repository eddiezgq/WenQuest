"""第 189 轮：原创机器人案例页 site/cases/teaching-arm.html、site/cases/sewing-loader.html。

    python3 tools/site_cases/robot_pages.py --snapshot --parts ../freecad-ai-parts   # 从 freecad-ai-parts 的 main 取报告快照
    python3 tools/site_cases/robot_pages.py                                         # 用快照生成页面（不联网、不读别的仓库）

页上的数字一个都不手写：正文就是 freecad-ai-parts 里由程序生成的设计报告（ADR-0115，M44），
快照放在 tools/site_cases/robots/<slug>/，source.json 记着出自哪个仓库、哪个文件、哪次提交。
外壳（页头、页脚、样式）与首页共用 tools/site_home/ 的模板。
"""
from __future__ import annotations

import argparse
import html as H
import json
import re
import subprocess
from pathlib import Path

import markdown

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SNAP = HERE / "robots"

PAGES = {
    "teaching-arm": {
        "files": {"report.md": "examples/robots/teaching-arm/out/report.md",
                  "comparison.md": "examples/robots/teaching-arm/out/comparison.md"},
        "zh": ("原创案例 A · 教学用桌面五轴机械臂",
               ("一段需求原话：5 轴、负载 0.5 kg、臂展 350 mm、重复定位 ±1 mm、同一种关节模组、普通数控车铣能加工。"
               "AI 提整机构型，代码初筛；第一轮装不下被交回 AI 改，第二轮采用。之后从零件库选件、三维装配、"
               "用真实装配体复核多体动力学、10 个支架做有限元，最后出 BOM，并和同类教学臂的公开规格并排对照。")),
        "en": ("Original case A · a desktop five-axis teaching arm",
               ("One brief: five axes, 0.5 kg payload, 350 mm reach, ±1 mm repeatability, one joint module reused, every "
               "made part machinable on an ordinary CNC lathe or mill. The AI proposes the layout and code screens it; the "
               "first round did not fit and went back to the AI, the second was adopted. Then parts are picked from the "
               "library, the arm is assembled in 3D, dynamics are re-checked on the real assembly, ten brackets go through "
               "FEA, and a BOM comes out, set beside the public specs of similar teaching arms.")),
    },
    "sewing-loader": {
        "files": {"report.md": "examples/robots/sewing-loader-xyz-bridge/out/report.md",
                  "rejected.md": "examples/robots/sewing-loader-xyz/out/report.md"},
        "zh": ("原创案例 B · 缝纫车间裁片上下料机器人",
               ("从裁床逐片取裁片、转到缝纫方向、放到平缝机送料台上：节拍 3 s/片，放料定位 ±1 mm，不伤布料。"
               "AI 先推荐悬臂龙门，三维装配后被程序判不通过；项目负责人改选 AI 同一轮提的双侧支撑龙门，再整条重算。")),
        "en": ("Original case B · a cut-piece loading robot for a sewing shop",
               ("Pick cut pieces one by one from the cutting table, turn them to the sewing direction and place them on the "
               "lockstitch feed table: 3 s per piece, ±1 mm placement, no damage to the cloth. The AI first proposed a "
               "cantilever gantry; after 3D assembly the code rejected it. The project lead then chose the double-sided "
               "gantry the AI had offered in the same round, and the whole chain was recomputed.")),
    },
}
# 第 190 轮：整机三维动画的关键姿态（关节值：转动 °，移动 mm；相对三维装配时的零位）
POSES = {
    "teaching-arm": {"seconds": 1.3, "zoom": 1.0,
                     "poses": [[-60, 42, 72, 48, 0], [-60, 24, 58, 72, 90], [60, 24, 58, 72, 90], [60, 42, 72, 48, 0],
                               [60, 24, 58, 72, 0], [-60, 24, 58, 72, 0]]},
    "sewing-loader": {"seconds": 1.0, "zoom": 0.85,
                      # 报告里的取料区 (0, 0)–(1200, 800)、放料点 (2100, 900)，台面 z = 0（放料区按 600 mm 见方画）
                      "areas": [{"x0": 0, "y0": 0, "x1": 1200, "y1": 800},
                                {"x0": 1800, "y0": 600, "x1": 2400, "y1": 1200, "color": 0x5fb3d9}],
                      "poses": [[300, 200, 0, 0], [300, 200, 130, 0], [2100, 900, 130, 90], [2100, 900, 0, 90],
                                [2100, 900, 130, 90], [300, 200, 130, 0]]},
}
REPO_URL = "https://github.com/eddiezgq/freecad-ai-parts/blob/{sha}/{path}"


def snapshot(parts: Path):
    sha = subprocess.run(["git", "-C", str(parts), "rev-parse", "origin/main"], capture_output=True, text=True,
                         check=True).stdout.strip()
    for slug, p in PAGES.items():
        d = SNAP / slug
        d.mkdir(parents=True, exist_ok=True)
        src = {}
        for name, path in p["files"].items():
            txt = subprocess.run(["git", "-C", str(parts), "show", f"origin/main:{path}"], capture_output=True,
                                 text=True, check=True).stdout
            (d / name).write_text(txt, encoding="utf-8")
            src[name] = {"repo": "eddiezgq/freecad-ai-parts", "path": path, "commit": sha}
        (d / "source.json").write_text(json.dumps(src, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(slug, "←", sha[:7])


CSS = """<style>
  .rcase { padding-block: 120px 72px; background: var(--night); color: var(--night-ink); }
  .rcase h1 { margin: 0 0 18px; font: 500 clamp(28px, 4vw, 46px)/1.15 var(--body); max-width: 26ch; }
  .rcase p { max-width: 72ch; color: var(--night-muted); font-size: 17.5px; }
  .rgrid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 40px; align-items: center; }
  .r3d { position: relative; aspect-ratio: 4 / 3; border: 1px solid var(--night-line); border-radius: 6px;
         background: radial-gradient(ellipse at 50% 40%, #1d2a30 0%, #0b1317 75%); }
  .r3d canvas { width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
  .r3d .hint { position: absolute; left: 12px; bottom: 10px; font-size: 12.5px; color: var(--night-muted); }
  .r3d button { position: absolute; right: 10px; bottom: 8px; font: 500 12.5px/1 var(--body); color: var(--night-ink);
                background: rgba(0,0,0,.35); border: 1px solid var(--night-line); border-radius: 999px; padding: 6px 11px; cursor: pointer; }
  @media (max-width: 900px) { .rgrid { grid-template-columns: 1fr; gap: 26px; } }
  .rcase .src a { color: var(--accent); }
  .rcall { margin-top: 22px; padding: 16px 18px; border-left: 3px solid #d9534f; background: var(--night-2); max-width: 78ch; }
  .rcall b { color: var(--night-ink); }
  .report { padding-block: 56px 96px; }
  .report .note { color: var(--muted); font-size: 14px; margin: 0 0 18px; }
  .report h1 { font: 600 26px/1.3 var(--serif-zh); }
  .report h2 { font: 600 22px/1.35 var(--serif-zh); margin-top: 40px; border-top: 1px solid var(--line); padding-top: 22px; }
  .report h3 { font: 600 18px/1.4 var(--serif-zh); margin-top: 26px; }
  .report table { border-collapse: collapse; width: 100%; font-size: 14.5px; margin: 12px 0 18px; display: block; overflow-x: auto; }
  .report th, .report td { border-bottom: 1px solid var(--line); padding: 7px 9px; text-align: left; vertical-align: top; }
  .report th { color: var(--muted); font-weight: 600; }
  .report blockquote { margin: 12px 0; padding: 8px 14px; border-left: 3px solid var(--accent); color: var(--muted); }
  .report code { font: 13px/1.4 var(--mono); background: var(--surface); padding: 1px 4px; border-radius: 3px; }
  .report li { margin: 4px 0; }
</style>"""

HEADER = """
<header class="top" id="topbar">
  <div class="wrap">
    <a class="brand" href="/" title="问渠 · 回首页 / Home"><b class="zh">问渠</b><small>WenQuest</small></a>
    <button class="burger" id="burger" type="button" aria-expanded="false" aria-controls="mainnav"><span data-zh>菜单</span><span data-en>Menu</span></button>
    <nav class="main" id="mainnav" aria-label="Main">
      <div class="dd"><a href="/#cases"><span data-zh>全部案例</span><span data-en>All cases</span></a></div>
      <div class="dd"><a href="/#products"><span data-zh>产品</span><span data-en>Products</span></a></div>
      <div class="dd"><a href="/download/"><span data-zh>软件下载</span><span data-en>Downloads</span></a></div>
    </nav>
    <button class="lang" id="langBtn" type="button">EN</button>
    <span data-wq-auth></span>
  </div>
</header>
"""


def rejection(md: str) -> str | None:
    """B 的悬臂龙门为什么被判不通过：从被否方案的报告里读那一句的数。"""
    m = next((re.search(r"= ([\d.]+) mm，要求 ±([\d.]+) mm", ln) for ln in md.splitlines() if "变形 不通过" in ln), None)
    return (m.group(1), m.group(2)) if m else None


import sys; sys.path.insert(0, str(HERE)); from media_block import media_block  # noqa: E402,E702  第 190 轮：案例页顶部的视频与图片


def render(slug: str) -> str:
    import importlib.util  # tools/site_home/build.py：共用页头页脚与样式（不能 import build，本目录也有 build.py）
    spec = importlib.util.spec_from_file_location("site_home_build", ROOT / "tools" / "site_home" / "build.py")
    home = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(home)

    p, d = PAGES[slug], SNAP / slug
    src = json.loads((d / "source.json").read_text(encoding="utf-8"))
    rep = (d / "report.md").read_text(encoding="utf-8")
    rep_html = markdown.markdown(rep, extensions=["tables"])
    en = d / "report.en.md"   # 第 190 轮：英文译本（数字与原文逐个核对，见 test_site_linkcheck）
    if en.exists():
        rep_html = (f'<div data-zh>{rep_html}</div><div data-en lang="en">'
                    f'{markdown.markdown(en.read_text(encoding="utf-8"), extensions=["tables"])}</div>')
    zt, zl = p["zh"]
    et, el = p["en"]
    s = src["report.md"]
    link = REPO_URL.format(sha=s["commit"], path=s["path"])
    T = home.T
    call = ""
    if (d / "rejected.md").exists():
        r = rejection((d / "rejected.md").read_text(encoding="utf-8"))
        if r:
            rs = src["rejected.md"]
            call = (f'<div class="rcall">{T(f"<b>AI 推荐的悬臂龙门被程序判不通过：</b>放料误差 {r[0]} mm，要求 ±{r[1]} mm（Y 悬臂约 1 m 把横梁扭转）。", f"<b>The cantilever gantry the AI proposed was rejected by code:</b> placement error {r[0]} mm against ±{r[1]} mm (the ~1 m Y cantilever twists the beam).")}'
                    f' <a href="{REPO_URL.format(sha=rs["commit"], path=rs["path"])}">{T("被否方案的报告", "Report of the rejected design")} ↗</a></div>')
    viewer = (f'<div class="r3d"><canvas id="r3d" aria-label="{H.escape(et)} — 3D"></canvas>'
              f'<span class="hint">{T("整机三维模型 · 拖动转视角", "Full 3D model · drag to turn")}</span>'
              f'<button type="button" id="r3dBtn">{T("暂停", "Pause")}</button></div>')
    body = (HEADER + CSS + '\n<main id="top">\n'
            f'  <section class="rcase"><div class="wrap rgrid"><div><p class="eyebrow">{T("机器人案例", "Robot case")}</p>'
            f'<h1>{T(H.escape(zt), H.escape(et))}</h1><p>{T(H.escape(zl), H.escape(el))}</p>{call}'
            f'<p class="src">{T("下面是程序生成的设计报告原文，每个数注明出自哪个结果文件。", "Below is the design report as generated by code; every number names the result file it comes from.")} '
            f'<a href="{link}">{T("在 GitHub 上看源文件", "Source on GitHub")} ↗</a></p></div>{viewer}</div></section>\n'
            + media_block(slug, T) +
            f'  <section class="report"><div class="wrap"><p class="note" data-en>English translation of the original report (in Chinese, linked above); every number is unchanged.</p>{rep_html}</div></section>\n</main>\n')
    cfg = json.dumps(POSES[slug])
    scripts = (f'<script src="/cases/three.min.js"></script><script src="/cases/robot3d.js"></script>\n'
               f'<script>(function(){{var c=Object.assign({cfg},{{}});var v=WQRobot3D(document.getElementById("r3d"),'
               f'"/cases/models/{slug}.json",c);var b=document.getElementById("r3dBtn");'
               f'b.onclick=function(){{var p=v.toggle();b.innerHTML=p?{json.dumps(T("播放", "Play"))}:{json.dumps(T("暂停", "Pause"))};}};}})();</script>')
    return home.page(body, f"{et} · WenQuest", f"{et} — {el[:150]}", scripts, {})


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--snapshot", action="store_true")
    ap.add_argument("--parts", type=Path)
    a = ap.parse_args()
    if a.snapshot:
        if not a.parts:
            raise SystemExit("--snapshot 需要 --parts 指向 freecad-ai-parts 仓库")
        snapshot(a.parts)
    import shutil
    (ROOT / "site" / "cases" / "models").mkdir(exist_ok=True)
    shutil.copyfile(HERE / "robot3d.js", ROOT / "site" / "cases" / "robot3d.js")
    for slug in PAGES:
        shutil.copyfile(HERE / "assets" / f"{slug}.robot.json", ROOT / "site" / "cases" / "models" / f"{slug}.json")
        (ROOT / "site" / "cases" / f"{slug}.html").write_text(render(slug), encoding="utf-8")
        print("site/cases/" + slug + ".html")


if __name__ == "__main__":
    main()
