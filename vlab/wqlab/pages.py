"""Build one stand-alone page per item that has lab code, with the platform's own lab kit (same look, same protocol
as the textbook labs; the page loads nothing from outside). Pages go to <data>/pages/<ITEM>.html and are rebuilt
when the code or the kit changes."""
from __future__ import annotations

import base64
import hashlib
import importlib.util
import json
import re
from pathlib import Path

import yaml

from . import machine_labs
from .registry import Catalog

KIT_MODULE = Path("services/gateway/app/production/labs.py")
# 3D labs (view: "3d") show the robotics textbook's library models; the page embeds only the ones a lab names (第 207 轮 R1)
MODELS_DIR = Path("textbook/robotics/models")
LIBRARY = Path("services/gateway/app/library.py")
VIEW3D = re.compile(r"""view\s*:\s*["'](?:3d|physics)["']""")
# Physics labs (view: "physics") run MuJoCo's WebAssembly build, served by the local app from <app>/vendor/mujoco
# (install.ps1 downloads it); they use the book's MJCF robots (textbook/robotics/models/mjcf) (第 207 轮 R3)
MJCF_DIR = MODELS_DIR / "mjcf"
PHYSICS = re.compile(r"""view\s*:\s*["']physics["']""")
_MODELS: dict = {}


def _models(root: Path) -> dict:
    """{id: {entry, glb (base64), motion}} like the textbook build passes to the kit."""
    key = str(root)
    if key not in _MODELS:
        spec = importlib.util.spec_from_file_location("wq_library", root / LIBRARY)
        lib = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(lib)
        out = {}
        for d in sorted((root / MODELS_DIR).glob("*/entry.json")):
            entry = lib.normalize_entry(json.loads(d.read_text(encoding="utf-8")))
            out[d.parent.name] = {"entry": entry, "glb": base64.b64encode((d.parent / "default.glb").read_bytes()).decode(), "motion": []}
        _MODELS[key] = out
    return _MODELS[key]


def _mjcf(root: Path) -> dict:
    d = root / MJCF_DIR
    return {p.stem: p.read_text(encoding="utf-8") for p in sorted(d.glob("*.xml"))} if d.is_dir() else {}


def _kit(root: Path):
    spec = importlib.util.spec_from_file_location("wq_labkit", root / KIT_MODULE)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _stamp(root: Path, codes: list[Path]) -> str:
    h = hashlib.sha256()
    for c in codes:
        h.update(c.name.encode())
        h.update(c.read_bytes())
    for f in sorted((root / KIT_MODULE.parent / "labkit").glob("kit.*")):
        h.update(f.read_bytes())
    h.update((root / KIT_MODULE).read_bytes())
    if any(VIEW3D.search(c.read_text(encoding="utf-8")) for c in codes):
        for f in sorted((root / MODELS_DIR).glob("*/*")):
            if f.is_file():
                h.update(f.read_bytes())
    return h.hexdigest()[:16]


def build(cat: Catalog, out: Path, only: list[str] | None = None) -> dict[str, str]:
    """Build every page that is missing or stale. Returns {item: 'built' | 'fresh' | error text}."""
    out.mkdir(parents=True, exist_ok=True)
    kit = None
    result = {}
    for iid, it in cat.items.items():
        if only and iid not in only:
            continue
        if iid in machine_labs.SCENARIOS:      # a real machine to operate (第 210 轮), not a kit lab
            result[iid] = _build_machine(cat.root, out, iid)
            continue
        if not it["code"]:
            continue
        code_ps = [cat.root / c for c in it["code"]]
        page = out / f"{iid}.html"
        stamp_p = out / f"{iid}.stamp"
        stamp = _stamp(cat.root, code_ps)
        if page.exists() and stamp_p.exists() and stamp_p.read_text() == stamp:
            result[iid] = "fresh"
            continue
        kit = kit or _kit(cat.root)
        lab = cat.labs[it["lab"]]
        labs, problems = [], []
        for c in code_ps:
            code = c.read_text(encoding="utf-8")
            problems += [f"{c.name}: {p}" for p in kit.static_problems(code)]
            part = c.name[len(iid):-3].lstrip(".")          # "" for the main lab, "b" for J1-2.b.js
            labs.append((iid.replace("-", ".") + part, code))
        if problems:
            result[iid] = "; ".join(problems)
            continue
        models = _models(cat.root) if any(VIEW3D.search(code) for _, code in labs) else None
        mjcf = _mjcf(cat.root) if any(PHYSICS.search(code) for _, code in labs) else None
        html = kit.page(labs, course=["问渠虚拟实验室", "WenQuest Virtual Lab"],
                        chapter=[lab["name"], lab.get("name_en") or lab["name"]], key="wq-vlab", lang="both",
                        models=models, mjcf=mjcf)
        page.write_text(html, encoding="utf-8")
        stamp_p.write_text(stamp)
        result[iid] = "built"
    return result


def _build_machine(root: Path, out: Path, iid: str) -> str:
    page, stamp_p = out / f"{iid}.html", out / f"{iid}.stamp"
    stamp = machine_labs.stamp(root)
    if page.exists() and stamp_p.exists() and stamp_p.read_text() == stamp:
        return "fresh"
    page.write_text(machine_labs.page(iid, root), encoding="utf-8")
    stamp_p.write_text(stamp)
    return "built"


MACHINE_CSP = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; "
               "font-src data:; connect-src 'self'; form-action 'none'; base-uri 'none'")


def guide(cat: Catalog, iid: str) -> dict:
    """The item's guide (原理, 步骤, 数据表, 注意, 思考题) as JSON for the portal; {} when there is none."""
    it = cat.items[iid]
    if not it["guide"]:
        return {}
    return yaml.safe_load((cat.root / it["guide"]).read_text(encoding="utf-8")) or {}


def page_csp(cat: Catalog, html: str) -> str:
    if 'data-machine="1"' in html[:200]:
        return MACHINE_CSP       # machine labs ask this computer's lab server for programs and simulation runs
    return _kit(cat.root).csp_for(html)


def dumps(x) -> str:
    return json.dumps(x, ensure_ascii=False)
