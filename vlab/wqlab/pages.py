"""Build one stand-alone page per item that has lab code, with the platform's own lab kit (same look, same protocol
as the textbook labs; the page loads nothing from outside). Pages go to <data>/pages/<ITEM>.html and are rebuilt
when the code or the kit changes."""
from __future__ import annotations

import hashlib
import importlib.util
import json
from pathlib import Path

import yaml

from .registry import Catalog

KIT_MODULE = Path("services/gateway/app/production/labs.py")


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
    return h.hexdigest()[:16]


def build(cat: Catalog, out: Path, only: list[str] | None = None) -> dict[str, str]:
    """Build every page that is missing or stale. Returns {item: 'built' | 'fresh' | error text}."""
    out.mkdir(parents=True, exist_ok=True)
    kit = None
    result = {}
    for iid, it in cat.items.items():
        if not it["code"] or (only and iid not in only):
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
        html = kit.page(labs, course=["问渠虚拟实验室", "WenQuest Virtual Lab"],
                        chapter=[lab["name"], lab.get("name_en") or lab["name"]], key="wq-vlab", lang="both")
        page.write_text(html, encoding="utf-8")
        stamp_p.write_text(stamp)
        result[iid] = "built"
    return result


def guide(cat: Catalog, iid: str) -> dict:
    """The item's guide (原理, 步骤, 数据表, 注意, 思考题) as JSON for the portal; {} when there is none."""
    it = cat.items[iid]
    if not it["guide"]:
        return {}
    return yaml.safe_load((cat.root / it["guide"]).read_text(encoding="utf-8")) or {}


def page_csp(cat: Catalog, html: str) -> str:
    return _kit(cat.root).csp_for(html)


def dumps(x) -> str:
    return json.dumps(x, ensure_ascii=False)
