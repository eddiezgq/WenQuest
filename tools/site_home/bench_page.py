#!/usr/bin/env python3
"""第 190 轮补：美国站 /benchmarks/ 页——对标 SolidWorks、Adams 两张表的英文版（默认英文，可切中文）。

数据只有一份：wenquest-cad 仓库的 docs/对标-SolidWorks.md、docs/对标-Adams.md（逐行的“有 / 半 / 无”由那边按规矩实测后改）。
本页逐行读表：行号、中文功能名、状态照搬；英文功能名查下面 EN（行号对行号）。表里新增、删掉或改了名的行在这里对不上就报错，
不出页面——英文页不会悄悄缺行或落后于中文表。说明列较长，英文页不译，链接到中文原表。

    python3 tools/site_home/bench_page.py --cad <wenquest-cad 仓库>（读其 origin/main，先 git fetch）
"""
import argparse
import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
e = html.escape
SRC = "https://github.com/eddiezgq/wenquest-cad/blob/main/docs/{}"

SEC = {
    "一、界面（SolidWorks 的整体操作方式）": "1. Interface (how SolidWorks is operated)", "二、草图": "2. Sketch",
    "三、零件特征": "3. Part features", "四、配置与参数": "4. Configurations and parameters", "五、装配": "5. Assembly",
    "六、工程图": "6. Drawings", "七、钣金": "7. Sheet metal", "八、焊件与结构件": "8. Weldments and structural members",
    "九、曲面": "9. Surfaces", "十、评估、互通、仿真、数据": "10. Evaluation, interoperability, simulation, data",
    "一、建模（Adams/View 的 Build）": "1. Modeling (Adams/View Build)", "二、仿真（Simulate）": "2. Simulation (Simulate)",
    "三、动画与后处理（Animation / PostProcessor）": "3. Animation and post-processing", "四、设计研究（Design Exploration）": "4. Design exploration",
    "五、扩展模块（Adams Flex / Controls / Machinery）": "5. Add-on modules (Flex / Controls / Machinery)", "六、结果对比基准": "6. Reference results",
}
STATUS = {"有": ("Have", "ok"), "半": ("Partial", "half"), "无": ("Missing", "no"), "—": ("Covered by the Adams table", "na"),
          "文件 / 无": ("File only / missing", "no"), "有（测试里）": ("Have (in tests)", "ok")}

SW = {
    "1.1": "CommandManager: one interface, all commands on Sketch / Features / Assembly / Drawing / Sheet Metal / Evaluate tabs",
    "1.2": "FeatureManager design tree: features in order; rollback bar, suppress, reorder, rename, folders",
    "1.3": "PropertyManager: every command fills parameters in the same place and style, ✓ ✗ to confirm",
    "1.4": "Context toolbar: select a face / edge / feature and common commands pop up beside it",
    "1.5": "S-key shortcut bar (customizable), mouse gestures",
    "1.6": "Instant3D: drag arrows in 3D to change extrude depth or fillet radius",
    "1.7": "Mouse navigation (middle-button rotate, Ctrl+middle pan, wheel zoom), view cube",
    "1.8": "Command search (type a command name to find it)",
    "1.9": "Chinese interface with SolidWorks Chinese-edition terms (Extruded Boss/Base, Extruded Cut, Mate …)",
    "1.10": "Document templates for parts, assemblies and drawings; GB units (mm, g, s) and GB sheets by default",
    "1.11": "Selection filter (faces / edges / vertices only)",
    "1.12": "Appearances, decals, scenes",
    "2.1": "Line, circle, arc, rectangle, polygon, slot, spline, ellipse",
    "2.2": "Relations, Smart Dimension, fully defined turns black, over-defined warning",
    "2.3": "Convert Entities, Offset Entities, Intersection Curve",
    "2.4": "Trim, extend, mirror, pattern, move, rotate, scale",
    "2.5": "Sketch text", "2.6": "Repair Sketch, check sketch for feature", "2.7": "3D sketch",
    "2.8": "Sketch blocks (geometry in a block used as one unit)", "2.9": "Sketch picture for tracing",
    "3.1": "Extruded boss / cut (end conditions, thin feature)", "3.2": "Revolved boss / cut",
    "3.3": "Sweep, loft (guide curves, centerline)", "3.4": "Boundary boss",
    "3.5": "Fillets: constant, variable, face, full round, FilletXpert", "3.6": "Chamfer", "3.7": "Shell (multi-thickness)",
    "3.8": "Rib", "3.9": "Draft",
    "3.10": "Hole Wizard (GB counterbore, tapped and pipe-thread tables), cosmetic threads",
    "3.11": "Linear, circular, curve-driven, sketch-driven and fill patterns", "3.12": "Mirror",
    "3.13": "Helix / spiral, thread feature", "3.14": "Wrap, dome, flex, deform",
    "3.15": "Multibody: combine, intersect, split, move / copy bodies", "3.16": "Direct editing: delete, move, replace face",
    "3.17": "Reference geometry: planes, axes, coordinate systems, points",
    "3.18": "Gears, sprockets, shafts (design library or add-in)",
    "4.1": "Configurations: several sets of dimensions and suppression states in one part / assembly",
    "4.2": "Design tables (Excel-driven configurations)", "4.3": "Equations, global variables",
    "4.4": "Custom properties (part number, material, weight …) carried into the title block and BOM",
    "4.5": "Material library, Mass Properties (mass, center of mass, inertia)", "4.6": "Measure (distance, angle, area, radius)",
    "5.1": "Insert components, fixed / floating",
    "5.2": "Standard mates: coincident, parallel, perpendicular, tangent, concentric, distance, angle",
    "5.3": "Advanced mates: limit distance / angle, width, symmetric, path, linear coupler",
    "5.4": "Mechanical mates: gear, rack and pinion, screw, cam, hinge, slot",
    "5.5": "SmartMates (Alt-drag onto another part to mate)", "5.6": "Interference detection, clearance verification",
    "5.7": "Drag parts to see motion, collision detection", "5.8": "Exploded views (steps, explode lines)",
    "5.9": "Subassemblies, flexible subassemblies", "5.10": "Component pattern, mirror components, replace components",
    "5.11": "Assembly BOM", "5.12": "Large assemblies: lightweight, selective open, simplify",
    "5.13": "Toolbox standard parts (GB bolts, nuts, washers, pins, bearings)",
    "5.14": "Recognize fasteners and insert them automatically (new in 2026)",
    "5.15": "Assembly features (holes and cuts after assembly)",
    "6.1": "Standard 3 views, projected views, isometric (first / third angle)",
    "6.2": "Section, half, aligned, detail, broken-out and break views",
    "6.3": "Model items: bring part dimensions into the drawing",
    "6.4": "Smart dimensions, chain / baseline dimensions, hole callouts, chamfer dimensions",
    "6.5": "Dimension tolerances, fit tolerances", "6.6": "Geometric tolerances (datums, feature control frames)",
    "6.7": "Surface finish and weld symbols", "6.8": "Centerlines, center marks, cosmetic threads",
    "6.9": "Bill of materials with balloons, linked to each other",
    "6.10": "GB sheet formats, title block filled automatically (part number, material, weight, date)",
    "6.11": "Revision table, hole table, weldment cut list",
    "6.12": "Automatic drawing generation (2026 beta, AI)", "6.13": "Export PDF, DWG / DXF",
    "7.1": "Base flange, edge flange, miter flange, hem, jog, sketched bend",
    "7.2": "Flatten, flat pattern, bend lines into the drawing", "7.3": "K-factor, bend tables, bend deduction",
    "7.4": "Forming tools (louvers, embosses, ribs)", "7.5": "Convert to sheet metal (solid to sheet metal)",
    "8.1": "Structural members (profiles along sketch lines), trim / extend", "8.2": "Cut list, weld beads",
    "8.3": "GB profile library (angle, channel, I-beam, square tube)",
    "9.1": "Extruded, revolved, swept and lofted surfaces", "9.2": "Fill, offset, extend, trim, knit, thicken",
    "9.3": "Curvature and zebra-stripe analysis",
    "10.1": "Check geometry (invalid, self-intersecting, gaps)",
    "10.2": "Draft, thickness and undercut analysis, symmetry check",
    "10.3": "Read and write STEP, IGES, STL, 3MF",
    "10.4": "Read native SolidWorks, Parasolid, Creo, NX files", "10.5": "Read and write DWG",
    "10.6": "FEA: static, modal, thermal (Simulation)", "10.7": "Motion analysis (Motion)",
    "10.8": "PDM: revisions, approval, check-in / check-out", "10.9": "Rendering (Visualize)",
    "10.10": "Electrical, piping and mold modules", "10.11": "Switch the geometry kernel to Parasolid",
    "10.12": "Plastic flow analysis (Plastics)",
}
AD = {
    "1.1": "Import CAD assemblies (Parasolid / STEP); mass and inertia from geometry and material",
    "1.2": "Part properties: edit mass, inertia, center of mass; view mass properties",
    "1.3": "Markers: points and frames on parts for joints, forces and measures",
    "1.4": "Joints: fixed, revolute, translational, cylindrical, spherical, universal, planar, constant-velocity, screw",
    "1.5": "Joint primitives (inline, in-plane, orientation, parallel, perpendicular)",
    "1.6": "Couplers: gear pair, rack and pinion, coupler", "1.7": "Joint friction (static / dynamic, pin radius, preload)",
    "1.8": "Joint clearance", "1.9": "Motions: displacement / velocity / acceleration, functions (STEP etc.)",
    "1.10": "Forces: single-component, vector force / torque, any point of application",
    "1.11": "Spring-dampers, torsion springs (with graphics)", "1.12": "Bushings, field forces, beams",
    "1.13": "Contact: solid to solid, impact / restitution, with friction", "1.14": "Gravity (direction, magnitude)",
    "1.15": "Function builder (STEP, IMPACT, IF, splines …, with plot preview)",
    "1.16": "Splines and data tables (imported curves as inputs)",
    "1.17": "Measures: point-to-point distance, velocity, angle, joint quantities, plotted live while solving",
    "1.18": "Model Verify: degrees of freedom, redundant constraints, unconnected parts",
    "1.19": "Model tree (parts, joints, forces, measures grouped; select, edit, hide)",
    "1.20": "Parametrics: design variables drive dimensions and positions",
    "2.1": "Interactive simulation: end time, steps / step size; kinematic / dynamic / static equilibrium",
    "2.2": "Live animation and live measure plots while solving; pause, stop",
    "2.3": "Solver settings (integrator, error, max step)",
    "2.4": "Simulation scripts (static equilibrium, then dynamics, change parameters mid-run)",
    "2.5": "Static equilibrium, linearization (modes)",
    "2.6": "Diagnostics on failure (which constraint conflicts, at what time)",
    "3.1": "Animation: play, pause, single step, loop, speed, jump to frame",
    "3.2": "Camera: follow a part, fixed view, zoom to mechanism", "3.3": "Force and torque vectors drawn with the animation",
    "3.4": "Trace lines (path of a point)", "3.5": "Superimposed frames (strobe view)",
    "3.6": "Flexible-body stress / deformation contour animation", "3.7": "Plots: several curves, pages and windows",
    "3.8": "Plot cursor synced with the animation", "3.9": "Compare several runs on one plot",
    "3.10": "Curve math: differentiate, integrate, FFT, filter", "3.11": "Export data (CSV, tables) and animation video",
    "3.12": "Reports", "4.1": "Design variables, parameter sweeps", "4.2": "Design of experiments (DOE)", "4.3": "Optimization",
    "5.1": "Flexible bodies (Flex, modal reduction)", "5.2": "Controls co-simulation (Adams Controls ↔ Simulink)",
    "5.3": "Machinery: gears (with mesh stiffness), belts, chains, bearings, motors, cables",
    "6.1": "Textbook closed-form solutions (pendulum, slider-crank, gear ratio …)",
    "6.2": "IFToMM multibody benchmark problems", "6.3": "Published Adams examples (numbers from tutorials and validation reports)",
    "6.4": "Same model solved by another industrial open-source solver (Project Chrono)",
}


def rows(md):
    sec, out = None, []
    for ln in md.splitlines():
        if ln.startswith("## "):
            sec = ln[3:].strip()
        if not ln.startswith("|"):
            continue
        c = [x.strip() for x in ln.strip().strip("|").split("|")]
        if len(c) >= 3 and re.fullmatch(r"\d+\.\d+", c[0]):
            out.append((sec, c[0], c[1], c[2]))
    return out


def Z(zh, en):
    return f'<span data-zh>{e(zh)}</span><span data-en>{e(en)}</span>'


def table(md, en, name):
    rs, err = rows(md), []
    if set(en) != {r[1] for r in rs}:
        err.append(f"{name}：英文行号与表不一致（缺 {sorted({r[1] for r in rs} - set(en))}，多 {sorted(set(en) - {r[1] for r in rs})}）")
    out, sec, cnt = [], None, {}
    for s, no, zh, st in rs:
        if st not in STATUS:
            err.append(f"{name} {no}：状态“{st}”没有英文")
            continue
        label, cls = STATUS[st]
        cnt[cls] = cnt.get(cls, 0) + 1
        if s != sec:
            sec = s
            if s not in SEC:
                err.append(f"{name}：章节“{s}”没有英文")
            out.append(f'<tr class="sec"><th colspan="3">{Z(s, SEC.get(s, s))}</th></tr>')
        out.append(f'<tr><td class="no">{no}</td><td>{Z(zh, en.get(no, ""))}</td><td><b class="st {cls}">{Z(st, label)}</b></td></tr>')
    return "\n".join(out), cnt, err


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cad", required=True, help="wenquest-cad 仓库")
    a = ap.parse_args()
    import subprocess

    def show(f):   # 与 proof.py 一样读 origin/main 上的表（首页卡片与本页数字一致）
        return subprocess.run(["git", "-C", a.cad, "show", f"origin/main:{f}"], check=True, capture_output=True).stdout.decode("utf-8")
    sw, csw, e1 = table(show("docs/对标-SolidWorks.md"), SW, "SolidWorks")
    ad, cad_, e2 = table(show("docs/对标-Adams.md"), AD, "Adams")
    if e1 + e2:
        sys.exit("\n".join(e1 + e2))
    nsw = sum(v for k, v in csw.items() if k != "na")
    head = (ROOT / "tools/site_home/_head.html").read_text(encoding="utf-8")
    page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<script>try{{if(localStorage.getItem("wq-site-lang2")==="zh")document.documentElement.lang="zh-CN"}}catch(e){{}}</script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<title>Benchmarks · WenQuest 对标</title>
<meta name="description" content="WenQuest CAD benchmarked feature by feature against SolidWorks 2026, and WenQuest multibody dynamics against Adams.">
<link rel="stylesheet" href="/vendor/fonts/source-serif-4.css"><link rel="stylesheet" href="/vendor/fonts/ibm-plex-sans.css"><link rel="stylesheet" href="/vendor/fonts/ibm-plex-mono.css"><link rel="stylesheet" href="/vendor/fonts/noto-sans-sc.css">
<style>
:root{{--paper:#f4f2ec;--surface:#fbfaf6;--ink:#121c21;--muted:#56656b;--line:#d6d2c6;--accent:#f2b705;--accent-ink:#7a5a00;--night:#0a1216;--night-ink:#e9eef0;--night-muted:#8fa1a8;--night-line:#22323a}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--paper);color:var(--ink);font:400 16px/1.6 "IBM Plex Sans","Noto Sans SC",system-ui,sans-serif}}
html:not([lang="en"]) [data-en],html[lang="en"] [data-zh]{{display:none!important}}
a{{color:inherit}}.wrap{{max-width:1080px;margin:0 auto;padding-inline:16px}}
.top{{background:var(--night);color:var(--night-ink)}}.top .wrap{{display:flex;align-items:center;gap:16px;height:56px}}.top a{{text-decoration:none}}
.lang{{margin-left:auto;background:none;border:1px solid var(--night-line);color:var(--night-ink);border-radius:999px;padding:4px 12px;font:500 13px/1.4 inherit;cursor:pointer}}
.hero{{background:var(--night);color:var(--night-ink);padding:44px 0 40px}}h1{{margin:0;font:600 clamp(30px,4vw,44px)/1.15 "Source Serif 4",Georgia,serif}}
.lede{{color:var(--night-muted);max-width:44em;margin:14px 0 0}}.big{{display:flex;gap:40px;flex-wrap:wrap;margin-top:26px}}.big b{{font:600 40px/1 "Source Serif 4",serif;display:block}}.big span{{color:var(--night-muted);font-size:14px}}
section{{padding:40px 0}}h2{{font:600 26px/1.3 "Source Serif 4",serif;margin:0 0 6px}}.sub{{color:var(--muted);margin:0 0 18px}}
table{{width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--line)}}td,th{{padding:8px 12px;border-top:1px solid var(--line);text-align:left;vertical-align:top}}
tr.sec th{{background:#ebe7dc;font-weight:600}}td.no{{font:500 13px/1.6 "IBM Plex Mono",monospace;color:var(--muted);width:56px}}
.st{{display:inline-block;padding:1px 9px;border-radius:999px;font-size:13px;font-weight:600;white-space:nowrap}}.ok{{background:#dcefe4;color:#155f3b}}.half{{background:#fbefc6;color:#7a5a00}}.no{{}}b.no{{background:#f6dcd8;color:#8c2a20}}.na{{background:#e6e6e6;color:#555}}
.src{{margin-top:12px;font-size:14px;color:var(--muted)}}.src a{{color:var(--accent-ink)}}
</style>
</head>
<body>
<header class="top"><div class="wrap"><a href="/">问渠 WenQuest</a><button class="lang" id="langBtn" type="button">中文</button></div></header>
<div class="hero"><div class="wrap">
<h1>{Z("对标：逐项实测，不靠宣称", "Benchmarks: measured, not claimed")}</h1>
<p class="lede">{Z("问渠 CAD 对 SolidWorks 2026 逐项列出它能做的，每一项装上安装包实测后才改状态；多体动力学对 Adams 逐项核对，结果与手算、公开算例比对。", "Every SolidWorks 2026 capability is listed and changed to “Have” only after it is tested on an installed WenQuest CAD build; every Adams capability is checked against hand calculation and published examples.")}</p>
<div class="big"><div><b>{csw.get('ok', 0)} / {nsw}</b><span>{Z("对标 SolidWorks 2026：有", "SolidWorks 2026 features: have")}</span></div><div><b>{cad_.get('ok', 0)} / {sum(cad_.values())}</b><span>{Z("对标 Adams：有", "Adams features: have")}</span></div></div>
</div></div>
<main>
<section><div class="wrap"><h2>{Z("问渠 CAD 对 SolidWorks 2026", "WenQuest CAD vs SolidWorks 2026")}</h2>
<p class="sub">{Z("有 = 实测能做；半 = 能做一部分；无 = 还没有。", "Have = tested and works; Partial = part of it works; Missing = not yet.")}</p>
<table>{sw}</table>
<p class="src">{Z("原始记录（含每项的实测说明）：", "Source record with the test notes for each row (in Chinese): ")}<a href="{SRC.format('%E5%AF%B9%E6%A0%87-SolidWorks.md')}">wenquest-cad / docs / 对标-SolidWorks.md</a></p>
</div></section>
<section><div class="wrap"><h2>{Z("问渠多体动力学对 Adams", "WenQuest multibody dynamics vs Adams")}</h2>
<table>{ad}</table>
<p class="src">{Z("原始记录：", "Source record (in Chinese): ")}<a href="{SRC.format('%E5%AF%B9%E6%A0%87-Adams.md')}">wenquest-cad / docs / 对标-Adams.md</a></p>
</div></section>
</main>
<script>
(function () {{
  var r = document.documentElement, b = document.getElementById("langBtn"), l;
  try {{ l = localStorage.getItem("wq-site-lang2"); }} catch (e) {{}}
  function set(x) {{ l = x; r.lang = x === "zh" ? "zh-CN" : "en"; b.textContent = x === "zh" ? "EN" : "中文"; try {{ localStorage.setItem("wq-site-lang2", x); }} catch (e) {{}} }}
  b.addEventListener("click", function () {{ set(l === "zh" ? "en" : "zh"); }});
  set(l === "zh" ? "zh" : "en");
}})();
</script>
<script src="/assist.js" defer></script>
</body>
</html>
"""
    del head
    out = ROOT / "site" / "benchmarks" / "index.html"
    out.parent.mkdir(exist_ok=True)
    out.write_text(page, encoding="utf-8")
    print(out.relative_to(ROOT), "SolidWorks", csw, "Adams", cad_)


if __name__ == "__main__":
    main()
