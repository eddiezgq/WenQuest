# -*- coding: utf-8 -*-
"""问渠 CAD 的网页版帮助 = 培训课程（wenquest-cad 仓库《细则-帮助与培训》，21 课；第二版加命令区和第 22–29 课，见《细则-帮助更新-第二版》）。

  python3 docs/帮助/问渠CAD帮助/build.py          （要 pip install markdown）

生成：apps/web/src/static/help/wqcad/index.html（学习平台 /static/help/wqcad/，国内同步）；
     录屏、封面、字幕在 apps/web/src/static/help/wqcad/media/（tools/video/fcrec/make_all.sh 录的，真软件操作）。

文中零件的数一律取自 WQ-LS 整机的真零件（parts.json，由 tools/video/fcrec/part_data.py 从 STEP 量出来），写成 {{键}}，不手写。
"""
from __future__ import annotations

import json
import math
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent / "_帮助生成"))
sys.path.insert(0, str(HERE))
import helpgen as HG  # noqa: E402

OUT = ROOT / "apps/web/src/static/help/wqcad"
THREE = ROOT / "site/vendor/three/r128/three.min.js"
BRAND = "问渠 CAD"

# 课程目录：全部 21 课都列在第 0 节的表里；已经写成的课才有自己的一节
LESSONS = [
    ("一 入门", 1, "认识界面：问渠命令区（页、按钮、搜命令）、设计树、属性、报告视图；鼠标导航；视图、选择、选择过滤器；首选项、单位", "打开 WQ-LS 整机，转着看", "l01"),
    ("一 入门", 2, "文件与数据：新建、保存、撤销；导入导出 STEP / STL / DXF；对象和依赖关系", "导出一个零件给别人", "l02"),
    ("二 草图", 3, "草图入门：直线、圆、圆弧、矩形、多段线；构造线", "压脚杆套环；针夹轮廓", "l03"),
    ("二 草图", 4, "约束：几何约束、尺寸约束、完全约束、过约束怎么查", "针夹（完全约束）", "l04"),
    ("二 草图", 5, "草图技巧：镜像、阵列、修剪延伸、外部几何、表达式；电子表格驱动尺寸", "曲柄轮廓（表格驱动）", "l05"),
    ("三 零件建模", 6, "凸台、凹槽、旋转、挖槽旋转、孔（螺纹孔）", "针杆、曲柄销", "l06"),
    ("三 零件建模", 7, "倒角、圆角、拔模、抽壳、加厚", "针杆倒角；梭壳（抽壳）", "l07"),
    ("三 零件建模", 8, "扫掠、放样、螺旋", "压脚簧（螺旋）、挑线簧（扫掠）", "l08"),
    ("三 零件建模", 9, "阵列、镜像、多重变换", "手轮（减重孔、防滑槽）；针杆第二圈油槽", "l09"),
    ("三 零件建模", 10, "基准面、基准轴、附着方式；参数化设计", "针杆接头（改一个全跟着变）", "l10"),
    ("三 零件建模", 11, "Part 工作台：基本体、布尔运算、偏移、截面", "送布偏心轮", "l11"),
    ("四 曲线与曲面", 12, "曲线：B 样条、螺旋线、投影、相交线", "机头外形的特征曲线（照网格逆向）", "l12"),
    ("四 曲线与曲面", 13, "曲面：填充、扫掠、放样、延伸、修剪；连续性 G0/G1/G2", "机头的修剪和过渡曲面", "l13"),
    ("四 曲线与曲面", 14, "曲面到实体：缝合、成实体、加厚；检查几何", "机头外壳抽壳成铸件", "l14"),
    ("五 装配", 15, "装配工作台：插入零件、固定、关节、自由度", "针杆机构（曲柄滑块）", "l15"),
    ("五 装配", 16, "运动与检查：驱动关节、测距离、干涉、爆炸视图", "针杆机构转一圈、量行程", "l16"),
    ("六 工程图", 17, "TechDraw：图框、投影、剖视、局部放大、尺寸", "针杆零件图", "l17"),
    ("六 工程图", 18, "公差与技术要求、自动标公差、物料清单、导出 PDF / DXF", "针杆零件图加公差；针杆机构装配图", "l18"),
    ("七 进阶", 19, "有限元：问渠有限元（FEM 工作台手建分析 + 计算并核查 + 报告）", "针杆曲柄 5000 r/min 下的应力", "l19"),
    ("七 进阶", 20, "问渠 CAD 的不同：51 个补丁修了什么；对标 SolidWorks", "官方 FreeCAD 与问渠 CAD 对照", "l20"),
    ("八 AI", 21, "AI 工作台：零件选型与校验、订货图、企业库、AI 设计六种零件", "关节选型与校验；示范企业库；上轴设计回放", "l21"),
    # 第九模块（2026-12 第二版，wenquest-cad《细则-帮助更新-第二版》）：跟着做先用对标实测核过的练习件
    ("九 专业模块", 22, "钣金：法兰、斜接法兰、转折、实体转钣金；K 因子、折弯表、展开；平板型式图与 DXF；成形工具", "L 形支架展开；斜接法兰盒", "l22"),
    ("九 专业模块", 23, "焊件：结构构件、斜接 / 对接、剪裁延伸、焊缝、切割清单", "RHS 方管框架与下料单", "l23"),
    ("九 专业模块", 24, "渲染：外观、场景、照片级出图、转台动画", "WQ-LS 整机产品图", "l24"),
    ("九 专业模块", 25, "PDM：库、检入检出、版本、审批、修订版、数据卡", "针杆进库走一遍审批", "l25"),
    ("九 专业模块", 26, "电气：连接点、线束路径、接线表自动布线、弯曲与干涉检查、展平图", "三个接插件的分支线束", "l26"),
    ("九 专业模块", 27, "管路：硬管（弯头、三通、法兰）、弯管 YBC、切管表、管段图", "L 形管段下料", "l27"),
    ("九 专业模块", 28, "模具：收缩、分型、型芯型腔、侧抽；填充、保压、冷却、翘曲", "方块的型芯型腔（体积守恒）", "l28"),
    ("九 专业模块", 29, "问渠工具：电子、贴片、轴承、凸轮（本机运行）", "深沟球轴承建模；圆柱凸轮建模；CTRL-LS 资料包检查", "l29"),
    ("十 质量", 30, "检验特性：检验气泡、特性清单（JSON / QIF / PDF）、推送质量服务器、取回首件结果", "定位销图编气泡、改图、推送、看结果", "l30"),
    ("十 质量", 31, "问渠 CAM 推送质量服务器：放行程序、工序表与特性对应、换刀开首件、在机测量结果进 SPC；刀补提议（寄存器用上没有、方向、质量批准）", "测头检测块（例子 08）推送、换刀、读测头结果；阶梯轴（例子 01）刀补提议", "l31"),
    # 第十一模块（2026-12 第三版，wenquest-cad《细则-帮助更新-第三版》）
    ("十一 加工与综合实战", 32, "加工：车削、铣削作业，规则起草，逐道确认，计算并检查，程序与工艺卡", "带螺纹的阶梯轴（车）；法兰盘（铣孔）", "l32"),
    ("十一 加工与综合实战", 33, "综合实战：机器人关节模组，从载荷、选型、设计、装配、校核、出图、加工到交付", "示范机械臂肘关节 J3", "l33"),
]

# 英文课表（美国版中英双语，11-19 Eddie 定；顺序、录屏同 LESSONS）
LESSONS_EN = [
    ("1 Getting started", "The window: the WenQuest ribbon (tabs, buttons, command search), design tree, properties, report view; mouse navigation; views, selection and the selection filter; preferences and units", "Open the WQ-LS machine and look around"),
    ("1 Getting started", "Files and data: new, save, undo; import/export STEP / STL / DXF; objects and dependencies", "Export a part for someone else"),
    ("2 Sketching", "Sketching basics: line, circle, arc, rectangle, polyline; construction geometry", "Presser-bar collar; needle-clamp outline"),
    ("2 Sketching", "Constraints: geometric, dimensional, fully constrained, finding over-constraints", "Needle clamp (fully constrained)"),
    ("2 Sketching", "Sketch techniques: mirror, array, trim/extend, external geometry, expressions; spreadsheet-driven sizes", "Crank outline (spreadsheet driven)"),
    ("3 Part modelling", "Pad, pocket, revolve, groove, hole (threaded holes)", "Needle bar, crank pin"),
    ("3 Part modelling", "Chamfer, fillet, draft, thickness", "Needle-bar chamfers; bobbin case (thickness)"),
    ("3 Part modelling", "Sweep, loft, helix", "Presser spring (helix), check spring (sweep)"),
    ("3 Part modelling", "Patterns, mirror, multi-transform", "Handwheel (holes, grip grooves); needle-bar groove"),
    ("3 Part modelling", "Datum planes and axes, attachment; parametric design", "Needle-bar link (change one, all follow)"),
    ("3 Part modelling", "Part workbench: primitives, Booleans, offset, sections", "Feed eccentric"),
    ("4 Curves & surfaces", "Curves: B-splines, helices, projection, intersections", "Characteristic curves of the head (reverse-engineered from the mesh)"),
    ("4 Curves & surfaces", "Surfaces: filling, sweep, loft, extend, trim; G0/G1/G2 continuity", "Trimming and blends on the head"),
    ("4 Curves & surfaces", "Surfaces to solids: sew, make solid, thicken; check geometry", "The head shell hollowed into a casting"),
    ("5 Assembly", "Assembly workbench: insert parts, ground, joints, degrees of freedom", "Needle-bar mechanism (slider-crank)"),
    ("5 Assembly", "Motion and checks: drive joints, measure, interference, exploded views", "Needle-bar mechanism through one turn; stroke"),
    ("6 Drawings", "TechDraw: templates, projections, sections, details, dimensions", "Needle-bar part drawing"),
    ("6 Drawings", "Tolerances and notes, Auto Tolerance, bill of materials, PDF / DXF export", "Tolerances on the needle-bar drawing; needle-bar mechanism assembly drawing"),
    ("7 Advanced", "FEA with WenQuest FEA (hand-built FEM analysis, compute and check, report)", "Needle-bar crank stress at 5000 rpm"),
    ("7 Advanced", "What is different in WenQuest CAD: the 51 patches; the SolidWorks benchmark", "Official FreeCAD versus WenQuest CAD"),
    ("8 AI", "AI workbench: part selection and checks, order drawings, company library, AI design of six part types", "Joint selection and checks; demo company library; replay the upper-shaft design"),
    ("9 Specialist modules", "Sheet metal: flanges, miter flange, jog, convert a solid; K-factor, bend table, flat pattern; flat-pattern drawing and DXF; forming tools", "Unfold an L bracket; a miter-flange box"),
    ("9 Specialist modules", "Weldments: structural members, miter / butt corners, trim and extend, weld beads, cut lists", "An RHS frame and its cut list"),
    ("9 Specialist modules", "Rendering: appearances, scenes, photo-real images, turntables", "A product shot of the WQ-LS machine"),
    ("9 Specialist modules", "PDM: vaults, check-out / check-in, versions, approval, revisions, data cards", "Put the needle bar through approval"),
    ("9 Specialist modules", "Electrical: connection points, harness routes, auto-routing from a wire list, bend and clash checks, flattened drawings", "A branched harness between three connectors"),
    ("9 Specialist modules", "Piping: rigid pipe (elbows, tees, flanges), bent tube YBC, cut lists, spool drawings", "Cut lengths for an L-shaped spool"),
    ("9 Specialist modules", "Mold tools: shrinkage, parting, core and cavity, side cores; filling, packing, cooling and warpage", "Core and cavity of a block (volume conservation)"),
    ("9 Specialist modules", "WenQuest Tools: Electronics, PCBA, Bearing, Cam (running on this computer)", "Model a deep-groove ball bearing; a barrel cam; check the CTRL-LS board pack"),
    ("10 Quality", "Inspection characteristics: inspection balloons, characteristic lists (JSON / QIF / PDF), sending to the quality server, first article results", "Balloon the locating-pin drawing, change it, send it, read the results"),
    ("10 Quality", "WenQuest CAM to the quality server: released programs, the operations table and characteristic ties, first pieces after a tool change, on-machine probe results into SPC; offset proposals (register used, direction, quality approval)", "Probe block (example 08): send, change a tool, read probe results; stepped shaft (example 01): an offset proposal"),
    ("11 Machining and capstone", "Machining: turning and milling jobs, rule draft, confirming operations, calculate and check, programs and process cards", "A threaded stepped shaft (turning); a flange (holes)"),
    ("11 Machining and capstone", "Capstone: a robot joint module from loads and selection through design, assembly, checks, drawings and machining to delivery", "Elbow joint J3 of a demo arm"),
]

FILES = ["00-course"] + [f"l{n:02d}" for n in range(1, 34)] + ["appA-install"]
FILES_EN = FILES   # 第 21 课英文版 11-23 录好（AI 工作台 59aa749）；第 22–29 课中英同一批写（第二版）
EDITION = dict(title="问渠 CAD · 帮助与培训课程", short="帮助与培训课程（第三版：第 1–33 课）", other=("English", "en/"), files=FILES)
EDITION_EN = dict(title="WenQuest CAD · Help and training course", short="Help and training course (3rd edition: lessons 1–33)",
                  other=("中文", "../"), files=FILES_EN)


def numbers(en=False):
    P = json.loads((HERE / "parts.json").read_text(encoding="utf-8"))
    pc, nc = P["presser_collar"], P["needle_clamp"]
    rows = []
    for (mod, n, what, make, sec), (mod_en, what_en, make_en) in zip(LESSONS, LESSONS_EN):
        if en:
            mod, what, make = mod_en, what_en, make_en
        name = f"Lesson {n}" if en else f"第 {n} 课"
        if en and sec not in FILES_EN:
            sec = None
        link = f'<a href="#{sec}">{name}</a>' if sec else name
        state = ("Online" if sec else "In progress") if en else ("已上线" if sec else "制作中")
        rows.append(f"<tr><td>{mod}</td><td>{link}</td><td>{what}</td><td>{make}</td><td>{state}</td></tr>")
    head = ("<th>Module</th><th>Lesson</th><th>Contents</th><th>What you make (WQ-LS part)</th><th>Status</th>" if en else
            "<th>模块</th><th>课</th><th>内容</th><th>做出什么（WQ-LS 零件）</th><th>状态</th>")
    return {
        "pc": {"od": f"{pc['od']:g}", "id": f"{pc['id']:g}", "t": f"{pc['t']:g}", "v": f"{pc['volume']:.1f}"},
        "nc": {"R": f"{nc['R']:g}", "d": f"{nc['R'] * 2:g}", "bore": f"{nc['bore']:g}", "w": f"{nc['tab_w']:g}", "dep": f"{nc['tab_d']:g}",
               "t": f"{nc['t']:g}", "v": f"{nc['volume']:.1f}"},
        "dep": {"v": f"{1000 - math.pi * 9 * 10:.2f}"},
        "cr": {"D": "33", "d": "22", "e": "15.5", "t": "10", "v1": "10710.93", "v2": "11360.1"},   # 录屏里软件算的（director.log：pad 10.0 10710.93；after 18 11360.1）
        "l12": {"dev_side": "1.19", "dev_side_mean": "0.51", "dev_front": "0.32"},   # 描出的轮廓到网格外形的距离（中文版录屏做完第 13 课的草图，程序量的）
        "l13": {"common": "1889045.8", "before": "29.2", "fillet": "1873384.8"} if en else
               {"common": "1902449.3", "before": "35.0", "fillet": "1887664.2"},   # 各自录屏的 director.log（中英描图点得不完全一样）
        "l16": {"stroke": "31.00"},   # 录屏里程序读 101 帧针杆位置算的（director.log：stroke 31.0）
        "l14": {"shell": "281291.4" if en else "282702.7", "mesh": "387738"},   # mesh：head.stl 的体积
        "l11": {"cut": "2638.94", "off": "4561.51"},   # 录屏里算的；整机 feed_ecc.step 也是 2638.94
        "l10": {"pin": "2364.42", "v22": "3070.82", "real": "2295.65"},   # 录屏里算的；real：整机 nb_link.step
        "l9": {"blank": "51845.70", "holes": "47133.31", "done": "46459.55", "real": "46381.01", "diff": "78.54"},   # 录屏里算的；real：整机 handwheel.step
        "l8": {"helix": "1678.82", "pipe": "22.36", "tube": "4971.25", "check_real": "27.37"},   # 录屏里算的；tube、check_real：整机 presser_spring.step、check_spring.step
        "l7": {"shell": "787.08", "real": "1104.77"},   # 录屏里抽壳 0.6 的体积（director.log）；real：整机 bobbin_case.step 杯体
        "nb": {"v": f"{P['needle_bar']['volume']:.2f}"},
        # 第 6 课：录屏里软件算的（director.log：rev 9047.79；groove 9045.34；hole 1926.68）；两圈槽、倒角按同样尺寸算
        "l6": {"v0": "9047.79", "v1": "9045.34", "v2": f"{math.pi * 16 * 180 - 2 * math.pi * (16 - 3.8 ** 2) * 0.5:.2f}",
               "v3": f"{math.pi * 16 * 180 - 2 * math.pi * (16 - 3.8 ** 2) * 0.5 - 2 * 2 * math.pi * (4 - 0.5 / 3) * 0.125:.2f}",
               "pin": "1926.68", "pin_real": "1912.23"},   # pin_real：整机 crank_pin.step 的体积,
        "table": f"<table class=\"plan\"><thead><tr>{head}</tr></thead><tbody>"
                 + "".join(rows) + "</tbody></table>",
    }


def anim_data(prefix="media/", en=False):
    P = json.loads((HERE / "parts.json").read_text(encoding="utf-8"))
    rb = json.loads((HERE / ("ribbon-en.json" if en else "ribbon-zh.json")).read_text(encoding="utf-8"))
    # 第 1 课“命令区”示意用：只要页名、按钮名、下拉里的命令名
    rb = {k: [[p["label"], [[b["label"], [x["label"] for x in b.get("items", [])]] for b in p["buttons"]]] for p in pages]
          for k, pages in rb.items()}
    return {"parts": P, "three": prefix + "three.min.js", "ribbon": rb}


# 国内学习平台只出中文：去掉“English”切换
HIDE_EN_CN = ('<script>if (location.hostname.endsWith("wenquestech.online")) '
              'document.querySelectorAll(".top-other").forEach(a => a.remove());</script>')

# 帮助模板里的中文按钮（英文页换掉）
UI_EN = [('<html lang="zh-CN">', '<html lang="en">'), ("☰ 目录", "☰ Contents"), ("搜索帮助…", "Search help…"),
         ("◐ 深浅色", "◐ Theme"), (">打印<", ">Print<"), ('b.textContent = "复制"', 'b.textContent = "Copy"'),
         ('"已复制"', '"Copied"'), ("/复制$|已复制$/", "/Copy$|Copied$/"),
         ('"✓ 对。" : "✗ 不对。"', '"✓ Correct. " : "✗ Not quite. "'), ("/^[✓✗] [^。]*。/", "/^[✓✗] [^.]*\\. /"),
         ('srclang="zh" label="中文"', 'srclang="en" label="English"')]


# 命令区位置：课文里写 〔页 → 按钮〕，网页上显示成一个灰底小标签“页 › 按钮”（check_ribbon.py 查它们都真有）
RB_CSS = ("<style>.rb{font-size:.94em;background:var(--soft);border:1px solid var(--line);border-radius:4px;"
          "padding:0 5px;white-space:nowrap;display:inline-block;margin:1px 0}</style>")


def have_video(name):
    """录屏在不在：文件在，或者仓库里有（没把大文件取下来的时候）。"""
    import subprocess
    rel = (OUT / "media" / (name + ".mp4")).relative_to(ROOT).as_posix()
    return (ROOT / rel).exists() or bool(subprocess.run(["git", "ls-files", "--", rel], cwd=ROOT, capture_output=True, text=True).stdout.strip())


def staged(src):
    """把课文抄到临时目录，〔…〕换成标签；录屏还没录的那一行先不出，免得网页上是个放不了的空框。"""
    import re
    import tempfile
    tmp = Path(tempfile.mkdtemp())
    (tmp / "sections").mkdir()
    for f in src.glob("*.md"):
        t = f.read_text(encoding="utf-8")
        for m in re.finditer(r"^::video\{src=([\w-]+).*$\n?", t, re.M):
            if not have_video(m.group(1)):
                print("还没有录屏，先略过：", f.name, m.group(1))
                t = t.replace(m.group(0), "", 1)
        t = t.replace("〕〔", "〕 〔")  # 连着写的几个标签之间留空，窄屏能换行
        t = re.sub(r"〔([^〕]+)〕", lambda m: '<span class="rb">' + " › ".join(x.strip() for x in m.group(1).split("→")) + "</span>", t)
        (tmp / "sections" / f.name).write_text(t, encoding="utf-8")
    return tmp


def main():
    import check_ribbon
    if check_ribbon.main():
        sys.exit("帮助里有对不上命令区的位置（见上面）")
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "media").mkdir(exist_ok=True)
    if THREE.exists():  # site/vendor 是部署时取的，本地没有就用 media 里已有的那份
        shutil.copy2(THREE, OUT / "media" / "three.min.js")
    js = (HERE / "anim.js").read_text(encoding="utf-8")
    src = staged(HERE / "sections")
    try:
        HG.build(src, BRAND, EDITION, "web", numbers(), anim_data(), OUT, "media/", lambda a, ed: "#", js)
    finally:
        shutil.rmtree(src)
    p = OUT / "index.html"
    p.write_text(p.read_text(encoding="utf-8").replace(">看English<", ">English<").replace("</body>", HIDE_EN_CN + "\n</body>")
                 .replace("</head>", RB_CSS + "</head>", 1), encoding="utf-8")
    # 英文页：sections_en/ 的课文 + 英文界面的录屏（-en）+ 英文字幕
    src_en = staged(HERE / "sections_en")
    try:
        HG.build(src_en, "WenQuest CAD", EDITION_EN, "web", numbers(en=True), anim_data("../media/", en=True), OUT / "en", "../media/",
                 lambda a, ed: "#", js)
    finally:
        shutil.rmtree(src_en)
    p = OUT / "en" / "index.html"
    t = p.read_text(encoding="utf-8").replace(">看中文<", ">中文<").replace("</head>", RB_CSS + "</head>", 1)
    for a, b in UI_EN:
        assert a in t, a
        t = t.replace(a, b)
    p.write_text(t, encoding="utf-8")
    print("wqcad help", (OUT / "index.html").stat().st_size // 1024, "KB; en", p.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
