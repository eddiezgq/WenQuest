"""Virtual labs (round 3, A3): the lab kit, the chapter lab page, the safety check and the trial run.

The AI lab engineer (实验师) writes one lab per lesson as a call to WQ.lab({...}) — physics and drawing
only. The kit (labkit/kit.js + kit.css, taken from the Chapter 1 benchmark) supplies everything else,
so every lab looks and works the same. A chapter's labs share one page, "第2章 虚拟实验", which follows
the WenQuest lab protocol (#lab-2-1, {type: "wq-lab", lab: "2.1"}).

Before a lab is used it is checked twice: statically here (no network, no navigation, no storage
tricks, size), then in a headless browser by the lab checker service (services/labcheck), which also
runs every task's demo and takes the screenshot used on the slides.
"""
from __future__ import annotations

import base64
import html
import json
import re
from pathlib import Path

import httpx

KIT = Path(__file__).parent / "labkit"
MAX_CODE = 60_000
# The lab page may not load or send anything: no network at all, only its own inline code.
CSP = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; "
       "font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'")

# Physics labs (第 41 轮, view: "physics") run MuJoCo's WebAssembly build, which the kit loads from this server's
# /vendor/ (same origin as the lab page; https://wq.local is where the build's trial run serves it). Lab code itself
# still may not load anything (FORBIDDEN below).
# MuJoCo's JavaScript bindings (Emscripten embind) build their call wrappers with new Function, so these pages also
# allow 'unsafe-eval'. Only the book's own labs (written and reviewed in the repository) use this view; AI-written labs
# are still checked statically (no eval, no import, no network) and do not get physics pages yet.
PHYSICS_CSP = CSP.replace("script-src 'unsafe-inline'", "script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' 'self' https://wq.local") \
                 .replace("connect-src 'none'", "connect-src 'self' https://wq.local")
PHYSICS_VIEW = re.compile(r"""view\s*:\s*["']physics["']""")


def csp_for(page_html: str) -> str:
    """The Content-Security-Policy a built lab page needs (the page's own <meta> says the same)."""
    return PHYSICS_CSP if 'data-physics="1"' in page_html[:2000] else CSP


FORBIDDEN = [
    (r"\bfetch\s*\(", "network access (fetch)"), (r"XMLHttpRequest", "network access (XMLHttpRequest)"),
    (r"WebSocket|EventSource|RTCPeerConnection", "network access"), (r"sendBeacon", "network access (sendBeacon)"),
    (r"\bimport\s*\(|\bimport\s+[\w{*]|importScripts", "loading other code (import)"),
    (r"\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(", "eval / Function"),
    (r"document\.cookie|localStorage|sessionStorage|indexedDB", "storage (the kit saves progress itself)"),
    (r"\blocation\s*(\.\s*(href|assign|replace)|=)|window\.open|\bopen\s*\(", "navigation or pop-ups"),
    (r"\b(parent|top|opener)\s*\.", "reaching the page around the lab"),
    (r"postMessage", "messages (the kit reports progress itself)"),
    (r"document\.write|innerHTML|outerHTML|insertAdjacentHTML", "writing HTML (use the kit's panels and api.readout)"),
    (r"</\s*script|<\s*script|<!--", "script tags"),
    (r"https?://|//[a-z0-9-]+\.[a-z]{2,}/", "web addresses"),
    (r"\bsetInterval\s*\(|\bsetTimeout\s*\(|requestAnimationFrame", "own timers (the kit runs the loop)"),
    (r"\bWQ\s*\.\s*(demo|reset|begin|fail|status|start|speed|show)\b", "kit internals"),
]


def static_problems(code: str) -> list[str]:
    """What is wrong with a lab's code before it is run (fed back to the lab engineer)."""
    out = []
    if not code.strip():
        return ["the code is empty"]
    if len(code) > MAX_CODE:
        out.append(f"the code is too long ({len(code)} characters, at most {MAX_CODE})")
    if len(re.findall(r"\bWQ\s*\.\s*lab\s*\(", code)) != 1:
        out.append("call WQ.lab({...}) exactly once")
    for pattern, what in FORBIDDEN:
        if re.search(pattern, code, re.I if "http" in pattern else 0):
            out.append(f"not allowed: {what}")
    return out


def example_code() -> str:
    """The technique example shown to the lab engineer (placeholder content, nothing of it may be reused)."""
    return (KIT / "technique_lab.js").read_text(encoding="utf-8")


def example_code3d() -> str:
    """The 3D technique example (placeholder texts; real mechanics on the sample 6-axis arm)."""
    return (KIT / "technique_lab3d.js").read_text(encoding="utf-8")


def physics_example() -> str:
    """The physics lab 2.1 (AGV emergency stop): a full working lab, kept for the checker's tests."""
    return (KIT / "demo_lab_2_1.js").read_text(encoding="utf-8")


def _js_string(s: str) -> str:
    return json.dumps(s, ensure_ascii=False).replace("</", "<\\/")


THREE_ENGINE = Path(__file__).parent / "three" / "wq3d.js"
# CircuitJS1 (GPL-2.0) built from source without network access: tools/circuitjs/ (patch, bundle) and its README.
CIRCUITJS = KIT / "circuitjs-embed.html"
CIRCUIT_VIEW = re.compile(r"""view\s*:\s*["']circuit["']""")
PLC_VIEW = re.compile(r"""view\s*:\s*["']plc["']""")   # PLC labs (第 18 轮): the PLC engine and its editor


def models_used(code: str, models: dict) -> list[str]:
    """Library ids a lab's code names (its `models: [...]`)."""
    return [k for k in models if k in (code or "")]


def page(labs: list[tuple[str, str]], *, course: list[str], chapter: list[str], lang: str = "zh",
         key: str = "wq-lab", models: dict | None = None, mjcf: dict | None = None) -> str:
    """One lab page with the labs [(lesson number '2.1', code), ...] in order. `models` ({id: {entry, glb, motion}}):
    the course's library copies; the ones the labs name are embedded with the 3D engine (3D labs, view: '3d')."""
    css = (KIT / "kit.css").read_text(encoding="utf-8")
    kit = (KIT / "kit.js").read_text(encoding="utf-8")
    used = sorted({m for _, code in labs for m in models_used(code, models or {})})
    plants = any(PLC_VIEW.search(code or "") and "WQPLANTS" in (code or "") for _, code in labs)   # PLC labs on 3D machines
    three = ""
    physics = any(PHYSICS_VIEW.search(code or "") for _, code in labs)
    if used or plants or physics:
        engine = THREE_ENGINE.read_text(encoding="utf-8").replace("</script", "<\\/script")
        data = json.dumps({k: models[k] for k in used}).replace("</", "<\\/")
        three = f"<script>\n{engine}\n</script>\n<script>window.WQ_MODELS = {data};</script>\n"
    robots = {k: v for k, v in (mjcf or {}).items()
              if any(re.search(r"""mjcf\(\s*["']""" + re.escape(k) + r"""["']""", code or "") for _, code in labs)}
    if robots:   # 第 41 轮：物理仿真实验用到的书中机器人模型（MJCF 文本）
        data = json.dumps(robots, ensure_ascii=False).replace("</", "<\\/")
        three += f"<script>window.WQ_MJCF = {data};</script>\n"
    if any(CIRCUIT_VIEW.search(code or "") for _, code in labs):
        if not CIRCUITJS.exists():
            raise FileNotFoundError(f"circuit labs need {CIRCUITJS} (build it with tools/circuitjs/build.sh)")
        cj = json.dumps(CIRCUITJS.read_text(encoding="utf-8"), ensure_ascii=False).replace("</", "<\\/")
        three += f"<script>window.WQ_CIRCUITJS = {cj};</script>\n"
    if any(PLC_VIEW.search(code or "") for _, code in labs):
        for f in ("plc.js", "plcui.js") + (("plants.js",) if plants else ()):
            three += "<script>\n" + (KIT / f).read_text(encoding="utf-8").replace("</script", "<\\/script") + "\n</script>\n"
    cj_note = ("<footer class=\"bi\" data-zh=\"电路仿真器 CircuitJS1（Paul Falstad、Iain Sharp，GPL-2.0），源码：github.com/pfalstad/circuitjs1；嵌入用的改动见问渠仓库 tools/circuitjs/。\" "
               "data-en=\"Circuit simulator CircuitJS1 (Paul Falstad, Iain Sharp; GPL-2.0), source: github.com/pfalstad/circuitjs1; embedding changes in the WenQuest repository, tools/circuitjs/.\">"
               "电路仿真器 CircuitJS1（GPL-2.0）</footer>") if "WQ_CIRCUITJS" in three else ""
    title = [f"{chapter[0]} 虚拟实验", f"{chapter[1]} · Virtual lab"]
    esc = html.escape
    scripts = []
    for no, code in labs:
        lab_id = no.replace(".", "-")
        scripts.append(f"<script>\nWQ.begin({_js_string(lab_id)});\ntry {{\n{code}\n}} catch (e) {{ WQ.fail({_js_string(lab_id)}, e); }}\n</script>")
    return f"""<!doctype html>
<html lang="{'en' if lang == 'en' else 'zh-CN'}" data-lang="{lang if lang in ('en', 'both') else 'zh'}" data-key="{esc(key)}"{' data-physics="1"' if physics else ''} data-title="{esc(json.dumps(title, ensure_ascii=False))}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="{PHYSICS_CSP if physics else CSP}">
<title>{esc(title[0])}</title>
<style>
{css}
</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <div>
      <div class="course bi" data-zh="{esc(course[0] + ' · ' + chapter[0])}" data-en="{esc(course[1] + ' · ' + chapter[1])}">{esc(course[0] + ' · ' + chapter[0])}</div>
      <h1 class="bi" data-zh="{esc(title[0])}" data-en="{esc(title[1])}">{esc(title[0])}</h1>
    </div>
    <div class="hright">
      <span class="course" id="progress"></span>
      <button class="lang" id="lang" aria-label="切换语言 / Switch language">EN</button>
    </div>
  </header>
  <nav class="tabs" id="tabs" role="tablist" aria-label="实验 Labs"></nav>
  <div id="labs"></div>
  <footer class="bi" data-zh="问渠 WenQuest 虚拟实验 · 与本章讲义、动画、实验指导书和实验报告模板配套使用。任务进度只保存在这台设备的浏览器里。"
    data-en="WenQuest virtual labs · use with this chapter's notes, animations, lab guides and report templates. Task progress is saved only in this browser.">问渠 WenQuest 虚拟实验</footer>
  {cj_note}
</div>
{three}<script>
{kit}
</script>
{chr(10).join(scripts)}
<script>WQ.start();</script>
</body>
</html>
"""


class CheckError(Exception):
    def __init__(self, message: str, stage: str = "check"):
        super().__init__(message)
        self.stage = stage


async def trial_run(url: str, page_html: str, lab: str, timeout: float = 120.0) -> dict:
    """Run one lab in the lab checker (headless browser): {ok, problems, tasks, screenshot(bytes)}.
    Raises CheckError(stage="service") when the checker cannot be reached."""
    try:
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as c:
            r = await c.post(url.rstrip("/") + "/check", json={"html": page_html, "lab": lab})
    except httpx.HTTPError as e:
        raise CheckError(f"lab checker unreachable: {type(e).__name__}", "service") from e
    if r.status_code != 200:
        raise CheckError(f"lab checker answered {r.status_code}", "service")
    d = r.json()
    shot = base64.b64decode(d["screenshot"]) if d.get("screenshot") else b""
    return {"ok": bool(d.get("ok")), "problems": [str(p) for p in d.get("problems") or []][:30],
            "tasks": d.get("tasks") or {}, "screenshot": shot, "seconds": float(d.get("seconds") or 0)}
