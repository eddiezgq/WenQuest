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
REF_Z = 150.0          # Z reference point in the CAM frame (EX-5AX-AC: Z max)
# kinds of machine lab: what each page carries (第 210 轮 CNC; 第 212 轮 robot)
KINDS = {
    "cnc": {"model": Path("vlab/models/cnc5ax.glb"), "css": ["cnc.css", "cnclab.css"],
            "js": ["labrec.js", "cnc.js", "cncui.js", "cnclab.js"],
            "boot": "WQCNCLAB.boot"},
    "robot": {"model": Path("vlab/models/wqcr5.glb"), "css": ["tp.css", "cnclab.css", "robotlab.css"],
              "js": ["labrec.js", "robot.js", "tpui.js", "plc.js", "cnclab.js", "robotcell.js", "robotlab.js"], "boot": "WQROBOTLAB.boot"},
    # 第 213 轮 electronics bench: no 3D model, the instruments are front panels
    "bench": {"model": None, "css": ["bench.css"],
              "js": ["labrec.js", "bench.js", "benchsim.js", "benchckt.js", "benchlogic.js", "powerbench.js", "cabinet.js", "physbench.js", "mechdyn.js", "mechbench.js", "lab3d.js", "youngs3d.js", "j1_13d.js", "j1_23d.js", "j1_33d.js", "j1_63d.js", "j1_93d.js", "benchlab.js", "benchlabs.js", "benchui.js"],
              "boot": "WQBENCHUI.boot", "three": False},
}
DATAS = [Path("labs/vlab/M7/machine_labs.yaml"), Path("labs/vlab/R16/machine_labs.yaml"), Path("labs/vlab/E1/machine_labs.yaml"),
         Path("labs/vlab/E2/machine_labs.yaml"), Path("labs/vlab/J5/machine_labs.yaml"), Path("labs/vlab/J2/machine_labs.yaml"),
         Path("labs/vlab/J1/machine_labs.yaml")]
_REPO = Path(__file__).resolve().parents[2]
_RAW = {d: yaml.safe_load((_REPO / d).read_text(encoding="utf-8")) for d in DATAS}
SCENARIOS, _SRC = {}, {}
for _d, _r in _RAW.items():
    for _k, _v in _r["scenarios"].items():
        SCENARIOS[_k] = _v
        _SRC[_k] = _d
DATA = DATAS[0]
_raw = _RAW[DATA]
TRUTH = _raw["truth"]
SETTER_BASE = TRUTH["toolSetter"]["top"] - TRUTH["gauge"] - REF_Z      # −520: tool setter in machine Z for a zero-length tool


def _fill(text: str) -> str:
    return (text.replace("{setter_base}", f"{SETTER_BASE:.3f}")
            .replace("{tool1}", TRUTH["tools"]["1"]["name"]).replace("{tool2}", TRUTH["tools"]["2"]["name"]))


def _sch(lab_dir: Path, text: str) -> str:
    """{{sch:name}} in station papers → the schematic SVG inlined (第 214 轮; drawn by vlab/models/schematics.py)"""
    import re

    def one(m):
        f = _REPO / lab_dir / "sch" / f"{m.group(1)}.svg"
        svg = f.read_text(encoding="utf-8")
        svg = svg[svg.index("<svg"):]
        return f'<div class="sch">{svg}</div>'
    return re.sub(r"\{\{sch:([\w-]+)\}\}", one, text)


def scenario(iid: str) -> dict:
    s = json.loads(json.dumps(SCENARIOS[iid]))
    raw = _RAW[_SRC[iid]]
    s.setdefault("kind", "cnc")
    for t in s["tasks"]:
        t["hint"] = _fill(t.get("hint", ""))
    if s["kind"] == "cnc":
        s.update(truth=TRUTH, programs=raw["programs"], docs=_fill(raw["docs"]), setterBase=SETTER_BASE)
    else:
        s.setdefault("docs", raw.get("docs", ""))         # a scenario may carry its own station papers
        d = _SRC[iid].parent
        s["docs"] = _sch(d, s["docs"])
        if s.get("schematic"):
            s["schSvg"] = _sch(d, "{{sch:%s}}" % s["schematic"])
    return s


def stamp(root: Path) -> str:
    h = hashlib.sha256()
    files = {f for k in KINDS.values() for f in k["css"] + k["js"]}
    for p in [*(root / KIT / f for f in sorted(files)), root / THREE, *(root / k["model"] for k in KINDS.values() if k["model"]),
              *(root / "vlab/models" / s["model"] for s in SCENARIOS.values() if s.get("model")),
              *(root / d for d in DATAS), *sorted(p for d in DATAS for p in (root / d).parent.glob("sch/*.svg")), Path(__file__)]:
        h.update(p.read_bytes())
    return h.hexdigest()[:16]


def page(iid: str, root: Path) -> str:
    sc = scenario(iid)
    K = KINDS[sc["kind"]]

    def read(p):
        return (root / p).read_text(encoding="utf-8")
    css = "\n".join(read(KIT / f) for f in K["css"])
    js = "\n".join(read(KIT / f) for f in K["js"])
    model = Path("vlab/models") / sc["model"] if sc.get("model") else K["model"]      # a scenario may bring its own cell
    glb = base64.b64encode((root / model).read_bytes()).decode() if model else ""
    data = json.dumps({"scenario": sc, "glb": glb}, ensure_ascii=False).replace("</", "<\\/")
    return (f'<!doctype html><html lang="zh-CN" data-machine="1"><head><meta charset="utf-8">\n'
            f'<meta name="viewport" content="width=device-width, initial-scale=1"><title>{sc["title"]} · 问渠虚拟实验室</title>\n'
            f'<style>{css}</style></head><body><div id="app"><div class="lab-loading">正在装载设备……</div></div>\n'
            + (f'<script>{read(THREE)}</script>\n' if K.get("three", True) or sc.get("real3d") else "") + f'<script>{js}</script>\n'
            f'<script id="lab-data" type="application/json">{data}</script>\n'
            f'<script>{K["boot"]}(JSON.parse(document.getElementById("lab-data").textContent));</script></body></html>')
