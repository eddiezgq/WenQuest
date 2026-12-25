import os
import re
from pathlib import Path

import yaml
from fastapi.testclient import TestClient

from wqlab import app as appmod
from wqlab import registry

ROOT = Path(__file__).resolve().parents[2]


def test_plan_matches_the_plan_document():
    """plan.yaml is generated from the plan; 86 labs, every tier present, ids unique."""
    cat = registry.load(ROOT)
    assert len(cat.labs) == 86
    assert [t["id"] for t in cat.tiers] == ["base", "mech", "robot", "micro", "cs", "feature"]
    ids = [i for i in cat.items]
    assert len(ids) == len(set(ids)) >= 458
    src = (ROOT / "docs/方案/四专业虚拟实验室规划.md").read_text(encoding="utf-8")
    for lab in cat.labs.values():
        assert re.search(rf"^\| {lab['id']} \| {re.escape(lab['name'])} \|", src, re.M), lab["id"]


def test_every_lab_and_item_has_an_english_name():
    cat = registry.load(ROOT)
    assert all(lab["name_en"] for lab in cat.labs.values())
    assert all(it["name_en"] for it in cat.items.values())


def test_status_file_is_consistent():
    """status.yaml only names planned items; 'done' needs the lab code (registry.load raises otherwise)."""
    status = yaml.safe_load((ROOT / "labs/registry/status.yaml").read_text(encoding="utf-8"))
    cat = registry.load(ROOT)
    assert set(status) <= set(cat.items)
    for k, v in status.items():
        assert v["status"] in registry.STATUSES, k


def test_portal_and_api(tmp_path):
    c = TestClient(appmod.create(ROOT, tmp_path))
    assert "问渠虚拟实验室" in c.get("/").text
    r = c.get("/api/catalog").json()
    assert r["labs"] == 86 and len(r["tiers"]) == 6
    j1 = c.get("/api/item/J1-1").json()
    assert j1["lab"]["id"] == "J1" and j1["item"]["name_en"]
    assert c.get("/api/item/Z9-9").status_code == 404
    assert c.get("/lab/../x").status_code == 404
    built = [i for t in r["tiers"] for lab in t["labs"] for i in lab["items"] if i["playable"]]
    for i in built:   # every built page is served with its own CSP and loads nothing from outside
        p = c.get(f"/lab/{i['id']}")
        assert p.status_code == 200 and "default-src 'none'" in p.headers["content-security-policy"]


def test_lab_pages_build_without_problems(tmp_path):
    from wqlab import pages
    cat = registry.load(ROOT)
    res = pages.build(cat, tmp_path)
    assert all(v in ("built", "fresh") for v in res.values()), res
    assert os.listdir(tmp_path) or not any(it["code"] for it in cat.items.values())


def test_platform_report_templates_up_to_date():
    """Every finished item has its platform report template, built from the current guide (vlab/tools/reports.py)."""
    import subprocess
    import sys
    r = subprocess.run([sys.executable, str(ROOT / "vlab" / "tools" / "reports.py"), "--check"], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
