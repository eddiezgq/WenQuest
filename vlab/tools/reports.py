"""Web report templates for the virtual-lab items (第 207 轮 E 段): the learning platform's online report for each item
that is "done", built with the textbooks' own generator (textbook/tools/labdocs.py) from the item's lab program and guide.
Output: services/gateway/app/production/vlab_reports/<ITEM>-report.json (shipped with the gateway).

    python3 vlab/tools/reports.py          # write
    python3 vlab/tools/reports.py --check  # fail if any template is missing or stale
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "textbook" / "tools"))
sys.path.insert(0, str(ROOT / "vlab"))
import labdocs  # noqa: E402

from wqlab import registry  # noqa: E402

OUT = ROOT / "services" / "gateway" / "app" / "production" / "vlab_reports"


def build() -> dict[str, str]:
    cat = registry.load(ROOT)
    res = {}
    for iid, it in sorted(cat.items.items()):
        if it["status"] != "done" or not it.get("guide"):
            continue
        lab = cat.labs[it["lab"]]
        m = {"scenes": []} if it.get("machine") else labdocs.meta(ROOT / it["code"][0])     # machine labs: no kit program
        m["title"] = [f"{iid} {it['name']}", f"{iid} {it.get('name_en') or it['name']}"]
        g = yaml.safe_load((ROOT / it["guide"]).read_text(encoding="utf-8"))
        where = (f"问渠虚拟实验室 · {lab['id']} {lab['name']}", f"WenQuest Virtual Lab · {lab['id']} {lab.get('name_en') or lab['name']}")
        doc = labdocs.report_doc(m, g, iid, where)
        res[iid] = json.dumps(doc, ensure_ascii=False, sort_keys=True)
    return res


def main() -> int:
    res = build()
    stale = []
    for iid, text in res.items():
        p = OUT / f"{iid}-report.json"
        if "--check" in sys.argv:
            if not p.exists() or p.read_text(encoding="utf-8") != text:
                stale.append(iid)
        else:
            OUT.mkdir(parents=True, exist_ok=True)
            p.write_text(text, encoding="utf-8")
    if stale:
        print("stale or missing report templates:", ", ".join(stale), "— run python3 vlab/tools/reports.py", file=sys.stderr)
        return 1
    print(f"{len(res)} report templates {'checked' if '--check' in sys.argv else 'written'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
