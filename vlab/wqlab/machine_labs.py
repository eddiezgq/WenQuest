"""Machine labs (第 210 轮，虚拟实验室重做样板一“数控与 CAM”): items that are a real machine to operate, not a kit lab.

A machine lab page holds the 3D machine (vlab/models/cnc5ax.py → glb), the example CNC controller and its operator
panel (labkit/cnc.js, cncui.js, cnc.css), the lab logic (labkit/cnclab.js, cnclab.css) and the scenario from
labs/vlab/M7/machine_labs.yaml. The page loads nothing from outside; it talks only to this computer's lab server
(programs and the whole-machine simulation through /api/cam, records through /api/records).

The "truth" of each scenario (where the stock really is, how long the tools really are) is example data (示例值) of
this virtual setup. It matches cam_api.JOBS (EX-5AX-AC: tool T1 120 mm, work zero 100 mm above the table centre),
written in the operator's terms: machine coordinates are zero at the reference point (X +300, Y +250, Z +150 in the
CAM frame) and the spindle gauge line is 400 mm above the table at CAM Z = 0, so G54 = (−300, −250, −450).
"""
from __future__ import annotations

import base64
import hashlib
import json
from pathlib import Path

import yaml

KIT = Path("services/gateway/app/production/labkit")
THREE = Path("services/gateway/app/production/three/wq3d.js")
MODEL = Path("vlab/models/cnc5ax.glb")
DATA = Path("labs/vlab/M7/machine_labs.yaml")
FILES = ["cnc.js", "cncui.js", "cnc.css", "cnclab.js", "cnclab.css"]
REF_Z = 150.0          # Z reference point in the CAM frame (EX-5AX-AC: Z max)

_raw = yaml.safe_load((Path(__file__).resolve().parents[2] / DATA).read_text(encoding="utf-8"))
SCENARIOS = _raw["scenarios"]
TRUTH = _raw["truth"]
SETTER_BASE = TRUTH["toolSetter"]["top"] - TRUTH["gauge"] - REF_Z      # −520: tool setter in machine Z for a zero-length tool


def _fill(text: str) -> str:
    return (text.replace("{setter_base}", f"{SETTER_BASE:.3f}")
            .replace("{tool1}", TRUTH["tools"]["1"]["name"]).replace("{tool2}", TRUTH["tools"]["2"]["name"]))


def scenario(iid: str) -> dict:
    s = json.loads(json.dumps(SCENARIOS[iid]))
    for t in s["tasks"]:
        t["hint"] = _fill(t.get("hint", ""))
    s.update(truth=TRUTH, programs=_raw["programs"], docs=_fill(_raw["docs"]), setterBase=SETTER_BASE)
    return s


def stamp(root: Path) -> str:
    h = hashlib.sha256()
    for p in [*(root / KIT / f for f in FILES), root / THREE, root / MODEL, root / DATA, Path(__file__)]:
        h.update(p.read_bytes())
    return h.hexdigest()[:16]


def page(iid: str, root: Path) -> str:
    sc = scenario(iid)
    def read(p):
        return (root / p).read_text(encoding="utf-8")
    css = read(KIT / "cnc.css") + "\n" + read(KIT / "cnclab.css")
    js = "\n".join(read(KIT / f) for f in ("cnc.js", "cncui.js", "cnclab.js"))
    glb = base64.b64encode((root / MODEL).read_bytes()).decode()
    data = json.dumps({"scenario": sc, "glb": glb}, ensure_ascii=False).replace("</", "<\\/")
    return (f'<!doctype html><html lang="zh-CN" data-machine="1"><head><meta charset="utf-8">\n'
            f'<meta name="viewport" content="width=device-width, initial-scale=1"><title>{sc["title"]} · 问渠虚拟实验室</title>\n'
            f'<style>{css}</style></head><body><div id="app"><div class="lab-loading">正在装载机床……</div></div>\n'
            f'<script>{read(THREE)}</script>\n<script>{js}</script>\n'
            f'<script id="lab-data" type="application/json">{data}</script>\n'
            '<script>WQCNCLAB.boot(JSON.parse(document.getElementById("lab-data").textContent));</script></body></html>')
