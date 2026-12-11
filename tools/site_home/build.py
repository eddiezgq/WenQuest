"""生成官网首页 site/index.html 与教育页 site/education/index.html（第 27 轮“三之二”；第 188 轮拆成企业首页 + 教育页）。

模板：_head.html + home.tpl.html / education.tpl.html + _foot.html；片段在 snippets/。

    python3 tools/site_home/build.py

模板 template.html；数字条和课程地图里的章数由仓库自动统计（textbook/*/book.yaml、progress.yaml、
anim/*.py、lab/*.js、factory/digital/实验*.md），课程清单在下面 TIERS（与第 28 轮细则课程目录一致，状态照实写）。
"""
import datetime as dt
import glob
import pathlib

import yaml

ROOT = pathlib.Path(__file__).resolve().parents[2]
HERE = pathlib.Path(__file__).resolve().parent
TB = ROOT / "textbook"
BOOKS = ["robotics", "physics", "linalg", "calculus", "mechdesign", "mfgtech", "ai", "plc", "dic"]


def book_stats(b):
    plan = yaml.safe_load((TB / b / "book.yaml").read_text(encoding="utf-8")).get("chapters") or []
    prog = yaml.safe_load((TB / b / "progress.yaml").read_text(encoding="utf-8")) or {}
    ch = prog.get("chapters", prog)
    written = len(ch) if isinstance(ch, (dict, list)) else 0
    return {"plan": len(plan) if isinstance(plan, list) else int(plan or 0), "written": written,
            "anim": len(glob.glob(str(TB / b / "ch*" / "anim" / "*.py"))),
            "lab": len(glob.glob(str(TB / b / "ch*" / "lab" / "*.js"))),
            "en": len({pathlib.Path(p).parent for p in glob.glob(str(TB / b / "ch*" / "*.en.md"))})}


def T(zh, en):
    return f"<span data-zh>{zh}</span><span data-en>{en}</span>"


ST = {"on": ("已上线", "Online", "st now"), "wip": ("编写中", "In progress", "st"), "plan": ("规划中", "Planned", "st plan")}


def tiers(S):
    def bk(b, zh_extra="", en_extra=""):
        s = S[b]
        return T(f"教材已写 {s['written']} / {s['plan']} 章，动画 {s['anim']} 段，实验 {s['lab']} 个{zh_extra}",
                 f"{s['written']} of {s['plan']} chapters written, {s['anim']} animations, {s['lab']} labs{en_extra}")
    G = [
        (("人工智能导论", "Introduction to AI"), ("各专业", "All"), T("取自《人工智能》教材", "Drawn from the <i>AI</i> textbook"), "wip"),
        (("写作与表达", "Writing and Speaking"), ("各专业", "All"), T("—", "—"), "plan"),
        (("科技与工业史", "History of Science and Industry"), ("各专业", "All"), T("—", "—"), "plan"),
        (("微观经济学 · 心理学", "Microeconomics · Psychology"), ("各专业", "All"), T("—", "—"), "plan"),
        (("限选：宏观经济学、人类学、精算与风险", "Electives: macroeconomics, anthropology, actuarial risk"), ("各专业", "All"), T("—", "—"), "plan"),
    ]
    B = [
        (("微积分", "Calculus"), ("各专业", "All"), bk("calculus"), "wip"),
        (("线性代数", "Linear Algebra"), ("各专业", "All"), bk("linalg", "；公开课视频样片 1 讲", "; one sample public lecture video"), "wip"),
        (("大学物理", "University Physics"), ("各专业", "All"), bk("physics", "；第 1 章课程已上线", "; Chapter 1 course online"), "wip"),
        (("程序设计（AI 结对编程起步）", "Programming (pairing with AI)"), ("各专业", "All"), T("—", "—"), "plan"),
        (("概率统计 · 工程制图与 CAD · 电路原理", "Probability · Engineering drawing &amp; CAD · Circuits"), ("各专业", "All"), T("—", "—"), "plan"),
    ]
    M = [
        (("机器人学", "Robotics"), ("机器人", "Robotics"), bk("robotics", f"；{S['robotics']['en']} 章有英文版", f"; {S['robotics']['en']} chapters in English"), "wip"),
        (("控制与运动学", "Control and Kinematics"), ("机器人", "Robotics"), T("内容取自《机器人学》运动学与控制各章", "Built from the kinematics and control chapters of <i>Robotics</i>"), "plan"),
        (("机械设计", "Machine Design"), ("机器人 · 智能制造", "Robotics · Mfg"), bk("mechdesign"), "wip"),
        (("机械制造技术", "Manufacturing Technology"), ("智能制造", "Mfg"), bk("mfgtech"), "wip"),
        (("PLC 原理及实践", "PLC Principles and Practice"), ("机器人 · 智能制造", "Robotics · Mfg"), bk("plc", "；另有 PLC 实验台", "; plus a PLC lab bench"), "wip"),
        (("数字集成电路设计", "Digital IC Design"), ("电子信息与微电子", "Electronics"), bk("dic"), "wip"),
        (("人工智能（AI 与 CUDA）", "Artificial Intelligence (AI and CUDA)"), ("计算机", "CS"), bk("ai", "；云端 GPU 实验", "; cloud GPU labs"), "wip"),
        (("ERP 原理与实践 · 制造执行系统 MES", "ERP · MES"), ("智能制造", "Mfg"), T("实验台在数字工厂里现成", "Lab bench ready in the digital factory"), "plan"),
        (("电路、模电数电、信号与系统等微电子各课", "Circuits, electronics, signals and the rest of the microelectronics line"), ("电子信息与微电子", "Electronics"), T("21 门课的方案已定", "21-course plan settled"), "plan"),
        (("数据结构、操作系统、计算机网络", "Data structures, operating systems, networks"), ("计算机", "CS"), T("—", "—"), "plan"),
    ]
    F = [
        (("缝纫机设计与制造", "Sewing Machine Design and Manufacturing"), ("智能制造", "Mfg"), T("31 讲、42 个动画与虚拟实验、网页互动课件、作业测验与考试；免费", "31 lessons, 42 animations and labs, web slides, homework, quizzes and exams; free"), "on"),
        (("微电子贯通项目（RTL → GDS）", "Microelectronics capstone (RTL → GDS)"), ("电子信息与微电子", "Electronics"), T("试点已走通，优秀作品可流片", "Pilot run complete; the best designs can be taped out"), "wip"),
        (("GPU 云实验与 CUDA", "Cloud GPU labs and CUDA"), ("计算机", "CS"), T("云端 GPU 实验环境已建", "Cloud GPU lab environment built"), "wip"),
        (("移动机器人 · 机械臂与智能制造 · 人形机器人与具身智能", "Mobile robots · manipulators &amp; manufacturing · humanoids"), ("机器人", "Robotics"), T("—", "—"), "plan"),
        (("智能装备与绿色制造（13 门）", "Smart equipment and green manufacturing (13 courses)"), ("智能制造", "Mfg"), T("凸轮、伺服、关节模组、数字孪生、碳足迹、电池回收等", "Cams, servo drives, joint modules, digital twins, carbon footprint, battery recycling…"), "plan"),
        (("工厂运营与工业软件（10 门）", "Factory operations and industrial software (10 courses)"), ("智能制造 · 计算机", "Mfg · CS"), T("ERP、MES、仓储、供应链、排程、质量、设备、精益等", "ERP, MES, warehousing, supply chain, scheduling, quality, maintenance, lean…"), "plan"),
        (("机器人软件与 ROS 2", "Robot software and ROS 2"), ("计算机 · 机器人", "CS · Robotics"), T("—", "—"), "plan"),
    ]
    out = []
    for key, rows, on in (("gen", G, False), ("base", B, True), ("major", M, False), ("feat", F, False)):
        trs = "".join(
            f'<tr><td>{T(*n)}</td><td>{T(*m)}</td><td>{c}</td><td class="{ST[s][2]}">{T(ST[s][0], ST[s][1])}</td></tr>'
            for n, m, c, s in rows)
        out.append(f'<div class="tier{" on" if on else ""}" data-t="{key}"><div class="tbl"><table class="courses">'
                   f'<thead><tr><th>{T("课程", "Course")}</th><th>{T("专业", "Program")}</th><th>{T("现有内容", "What exists")}</th><th>{T("状态", "Status")}</th></tr></thead>'
                   f"<tbody>{trs}</tbody></table></div></div>")
    return "\n".join(out)


# ---------------------------------------------------------------- 第 80 轮：问渠全貌总图、看视频认识问渠
NOT_FILES = ("/cam/", "/bearing/")          # 由各自的服务提供，不是 site/ 里的文件


def check_link(url, problems):
    if not url.startswith("/") or url.startswith(NOT_FILES):
        return
    path = ROOT / "site" / url.split("#")[0].split("?")[0].lstrip("/")
    if not (path.is_file() or (path / "index.html").is_file() or path.with_suffix(".html").is_file()):
        problems.append(url)


def atlas(cat, vals):
    problems, cols = [], []
    for k, g in enumerate(cat["groups"], 1):
        cards = []
        for it in g["items"]:
            check_link(it["url"], problems)
            dz, de = it["dz"], it["de"]
            for a, b in vals.items():
                dz, de = dz.replace(a, b), de.replace(a, b)
            ext = it["url"].startswith("http")
            lock = (f'<span class="lock">{T("需登录", "Sign-in")}</span>' if it.get("login") else "")
            card = (f'<a class="ac" href="{it["url"]}"{" rel=noopener" if ext else ""}><b>{T(it["zh"], it["en"])}{lock}</b>'
                    f'<span>{T(dz, de)}</span></a>')
            iv = (cat.get("intro") or {}).get(it.get("intro") or "") or {}
            yt = iv.get("yt")
            if yt:                                   # 第 86 轮：有视频简介的卡加“▶ 视频”（英文版，YouTube；有中文版时中文界面放 yt_zh）
                zh_attr = f' data-yt-zh="{iv["yt_zh"]}"' if iv.get("yt_zh") else ""
                card = f'<div class="acw">{card}<button type="button" class="vb" data-yt="{yt}"{zh_attr}>▶ {T("视频", "Video")}</button></div>'
            cards.append(card)
        cols.append(f'<div class="ag{" wide" if g.get("wide") else ""}" id="atlas-{g["key"]}"><h3><span class="n">{k:02d}</span>{T(g["zh"], g["en"])}</h3>'
                    f'<div class="acs">{"".join(cards)}</div></div>')
    if problems:
        raise SystemExit(f"总图里的站内链接找不到文件：{problems}")
    return "\n".join(cols)


def video_cfg(cat):
    import json
    v = cat["videos"]
    return json.dumps({"pinned": v.get("sewing_pinned", [])}, ensure_ascii=False)


# 第 189 轮：编号产品清单（/01–/06），短片由 tools/site_home/media.py 剪出，鼠标移上去（手机点开）才加载
PRODUCTS = [
    ("quality", "质量与流程", "Quality and workflows",
     "不合格、8D、纠正预防，ISO 9001 / 13485 过程包；任何表单都能配审批流程（OA）；签字留痕、只增不改",
     "Nonconformance, 8D and CAPA, ISO 9001 / 13485 process packs; approval workflows for any form; signatures and an append-only trail"),
    ("erp", "ERP", "ERP",
     "基于开源 ERPNext：订单、物料、库存、采购、生产、成本；从采购到收款一条链的看板",
     "Built on open-source ERPNext: orders, items, inventory, purchasing, production, cost; one dashboard from purchase order to payment"),
    ("shopfloor", "车间与追溯", "Shop floor and traceability",
     "生产记录逐步判定、扫码与标签、模拟召回；批次拆合与返工谱系在开发中",
     "Production records judged step by step, scanning and labels, mock recalls; lot split, merge and rework genealogy in development"),
    ("cad", "问渠 CAD", "WenQuest CAD",
     "基于 FreeCAD 的零件、装配、工程图；零件库与 AI 选型，校核由程序判断，缺数据报“未知”",
     "Parts, assemblies and drawings on FreeCAD; a parts library with AI selection, checks decided by code, missing data reported as unknown"),
    ("cam", "问渠 CAM", "WenQuest CAM",
     "车铣编程、仿真，FANUC、西门子、海德汉、马扎克、大隈等后处理，按机床回读核对",
     "Turning and milling, simulation, posts for FANUC, Siemens, Heidenhain, Mazak, Okuma and more, verified by read-back"),
    ("sim", "仿真：多体动力学与有限元", "Simulation: multibody dynamics and FEA",
     "装配体直接算动力学，结果与手算逐项核对；有限元算应力、变形、模态与疲劳",
     "Dynamics straight from the assembly, checked against hand calculation; FEA for stress, deflection, modes and fatigue"),
]


def products_html():
    rows = []
    for i, (key, zh, en, dzh, den) in enumerate(PRODUCTS, 1):
        rows.append(
            f'      <details class="prow" data-clip="/media/home/p-{key}.mp4">'
            f'<summary><span class="pno">/0{i}</span><b>{T(zh, en)}</b><span class="pdesc">{T(dzh, den)}</span></summary>'
            f'<div class="pmedia"><video muted loop playsinline preload="none" poster="/media/home/p-{key}.jpg" '
            f'aria-label="{zh} / {en}"></video></div></details>')
    return "\n".join(rows)


def proof_html():
    """实测卡片：只读 site/data/proof.json（tools/site_home/proof.py 生成），没有就不出卡片。"""
    import html as H
    import json
    p = ROOT / "site" / "data" / "proof.json"
    if not p.exists():
        return "", ""
    d = json.loads(p.read_text(encoding="utf-8"))
    cards = []
    for c in d["cards"]:
        body = f'<b>{H.escape(c["big"])}</b><span>{T(H.escape(c["zh"]), H.escape(c["en"]))}</span>'
        if c.get("src"):
            cards.append(f'        <a class="pcard" href="{H.escape(c["src"])}">{body}</a>')
        else:
            cards.append(f'        <div class="pcard">{body}</div>')
    return "\n".join(cards), d["asof"]


HOME_JS = """<script>
(function () {
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var save = navigator.connection && navigator.connection.saveData;
  // 首屏视频：减少动态效果、省流量模式只显示封面；小屏用 854 版；一直有暂停按钮
  var v = document.getElementById("heroVideo"), pb = document.getElementById("heroPause");
  if (v && !calm && !save) {
    v.src = innerWidth < 900 ? v.dataset.srcSmall : v.dataset.src;
    v.play().then(function () { pb.hidden = false; }).catch(function () {});
    pb.onclick = function () {
      if (v.paused) { v.play(); pb.classList.remove("on"); } else { v.pause(); pb.classList.add("on"); }
    };
  }
  // 专题大图：点横条换图
  var tabs = document.querySelectorAll(".ftabs [data-f]"), bigs = document.querySelectorAll(".fbig");
  tabs.forEach(function (t) {
    t.onclick = function () {
      tabs.forEach(function (x) { x.setAttribute("aria-selected", x === t ? "true" : "false"); });
      bigs.forEach(function (b) { b.hidden = b.dataset.f !== t.dataset.f; });
    };
  });
  // 产品清单：打开（点）或鼠标移上去才加载短片并播放
  var rows = document.querySelectorAll(".prow");
  function play(r) {
    var vid = r.querySelector("video");
    if (!vid.src) vid.src = r.dataset.clip;
    if (!calm) vid.play().catch(function () {});
  }
  rows.forEach(function (r) {
    r.addEventListener("toggle", function () { if (r.open) play(r); else r.querySelector("video").pause(); });
    r.addEventListener("mouseenter", function () {
      if (!matchMedia("(hover: hover)").matches) return;
      rows.forEach(function (o) { if (o !== r) o.open = false; });
      r.open = true;
    });
  });
})();
</script>"""


def page(body, title, desc, scripts, vals):
    out = (HERE / "_head.html").read_text(encoding="utf-8") + body + (HERE / "_foot.html").read_text(encoding="utf-8")
    out = out.replace("__TITLE__", title).replace("__DESC__", desc).replace("__PAGE_SCRIPTS__", scripts)
    for k, v in vals.items():
        out = out.replace(k, v)
    left = sorted(set(__import__("re").findall(r"__[A-Z_]+__", out)))
    if left:
        raise SystemExit(f"模板里还有没填的占位符：{left}")
    return out


def main():
    S = {b: book_stats(b) for b in BOOKS}
    flab = len(glob.glob(str(ROOT / "factory" / "digital" / "实验*.md")))
    vals = {
        "__CH__": str(sum(s["written"] for s in S.values())),
        "__PLAN__": str(sum(s["plan"] for s in S.values())),
        "__ANIM__": str(sum(s["anim"] for s in S.values())),
        "__LAB__": str(sum(s["lab"] for s in S.values())),
        "__FLAB__": str(flab),
        "__ASOF__": dt.date.today().isoformat(),
        "__TIERS__": tiers(S),
    }
    cat = yaml.safe_load((HERE / "catalog.yaml").read_text(encoding="utf-8"))
    vals["__ATLAS__"] = atlas(cat, {k: vals[k] for k in ("__LAB__", "__FLAB__")})
    top = ((cat.get("intro") or {}).get("overview") or {}).get("yt")   # 第 86 轮：总图上方“▶ 两分钟看懂问渠”
    vals["__INTRO__"] = (f'<p class="aintro"><button type="button" class="vb big" data-yt="{top}">▶ {T("两分钟看懂问渠", "WenQuest in two minutes")}</button></p>'
                         if top else "")
    vals["__VCFG__"] = video_cfg(cat)
    vals["__PRODUCTS__"] = products_html()
    vals["__PROOF__"], vals["__PROOF_ASOF__"] = proof_html()
    snip = HERE / "snippets"
    vals["__SEC_ABOUT__"] = (snip / "about.html").read_text(encoding="utf-8").rstrip("\n")
    # 第 188 轮：首页以企业为主；教育内容（四个专业、课程地图、招生与学费……）搬到 /education/
    home = page((HERE / "home.tpl.html").read_text(encoding="utf-8"),
                "WenQuest · 问渠 — AI-native quality, ERP and CAD software for manufacturers",
                "WenQuest · 问渠 — Quality + ERP and Quality + CAD for small and mid-sized manufacturers; every module also on its own. Install it yourself; your data stays with you.",
                HOME_JS, vals)
    (ROOT / "site" / "index.html").write_text(home, encoding="utf-8")
    edu_scripts = ('<script src="/videos.js"></script>\n<script>WQVideos.render(Object.assign(' + vals["__VCFG__"] +
                   ", {pop: document.getElementById('v-pop'), sew: document.getElementById('v-sew'), popN: 3, sewLatest: 1}));</script>")
    edu = page((HERE / "education.tpl.html").read_text(encoding="utf-8"),
               "WenQuest Education · 问渠教育",
               "WenQuest Education · 问渠教育 — programs, courses, textbooks, virtual labs, a digital factory for teaching, admissions and fees.",
               edu_scripts, vals)
    (ROOT / "site" / "education").mkdir(exist_ok=True)
    (ROOT / "site" / "education" / "index.html").write_text(edu, encoding="utf-8")
    vp = (HERE / "videos.tpl.html").read_text(encoding="utf-8").replace("__VCFG__", vals["__VCFG__"])
    (ROOT / "site" / "videos.html").write_text(vp, encoding="utf-8")
    print({k: v for k, v in vals.items() if k in ("__CH__", "__PLAN__", "__ANIM__", "__LAB__", "__FLAB__", "__ASOF__")})


if __name__ == "__main__":
    main()
