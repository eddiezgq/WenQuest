"""The lab catalogue: the plan (86 labs, their items) joined with the reviewed status and the lab code that exists.

Sources, all in the repository:
- labs/registry/plan.yaml     generated from docs/方案/四专业虚拟实验室规划.md (never edited by hand)
- labs/registry/status.yaml   per-item review: done / adapt / new / planned, materials used
- labs/registry/names_en.yaml English names of labs and items (optional; Chinese shown when missing)
- labs/vlab/<LAB>/<ITEM>.js   the item's interactive lab (WQ.lab kit) and <ITEM>.yaml its guide
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import yaml

STATUSES = ("done", "adapt", "new", "planned")
# items that are a machine to operate (第 210 轮; scenarios in labs/vlab/M7/machine_labs.yaml, pages by machine_labs.py)
MACHINE_ITEMS = ("M7-2", "M7-6", "R16-1", "R16-2", "R16-3",
                 "E1-1", "E1-2", "E1-3", "E1-4", "E1-5",
                 "E2-1", "E2-2", "E2-3", "E2-4", "E2-5", "E2-6", "E2-7", "E2-8",
                 "J5-1", "J5-2", "J5-3", "J5-4", "J5-5", "J5-6", "J5-7", "J5-8", "J5-9",
                 "J2-1", "J2-2", "J2-3", "J2-4", "J2-5", "J2-6", "J2-7", "J2-8", "J2-9",
                 "J1-1", "J1-2", "J1-3", "J1-4", "J1-5", "J1-6", "J1-7", "J1-8", "J1-9")


@dataclass
class Catalog:
    root: Path
    tiers: list[dict]
    items: dict[str, dict]
    labs: dict[str, dict]


def load(root: Path) -> Catalog:
    reg = root / "labs" / "registry"
    plan = yaml.safe_load((reg / "plan.yaml").read_text(encoding="utf-8"))
    status = yaml.safe_load((reg / "status.yaml").read_text(encoding="utf-8")) or {}
    en_file = reg / "names_en.yaml"
    en = (yaml.safe_load(en_file.read_text(encoding="utf-8")) or {}) if en_file.exists() else {}
    items: dict[str, dict] = {}
    labs: dict[str, dict] = {}
    for tier in plan["tiers"]:
        for lab in tier["labs"]:
            lab["tier"] = tier["id"]
            lab["name_en"] = en.get(lab["id"], "")
            counts = dict.fromkeys(STATUSES, 0)
            for it in lab["items"]:
                st = status.get(it["id"]) or {}
                it["status"] = st.get("status", "planned")
                if it["status"] not in STATUSES:
                    raise ValueError(f"{it['id']}: unknown status {it['status']!r}")
                it["from"] = st.get("from", [])
                it["note"] = st.get("note", it.get("note", ""))
                it["lab"] = lab["id"]
                it["name_en"] = en.get(it["id"], "")
                d = root / "labs" / "vlab" / lab["id"]
                main = d / f"{it['id']}.js"
                parts = sorted(d.glob(f"{it['id']}.*.js")) if d.is_dir() else []   # J1-2.b.js: a second lab on the same page
                it["code"] = [str(c.relative_to(root)) for c in ([main] if main.exists() else []) + parts]
                guide = d / f"{it['id']}.yaml"
                it["guide"] = str(guide.relative_to(root)) if guide.exists() else ""
                it["machine"] = it["id"] in MACHINE_ITEMS
                if it["status"] == "done" and not it["code"] and not it["machine"]:
                    raise ValueError(f"{it['id']} is marked done but has no lab code at {main.relative_to(root)}")
                counts[it["status"]] += 1
                items[it["id"]] = it
            lab["counts"] = counts
            labs[lab["id"]] = lab
    for tid in status:
        if tid not in items:
            raise ValueError(f"status.yaml names {tid}, which is not in the plan")
    return Catalog(root=root, tiers=plan["tiers"], items=items, labs=labs)
