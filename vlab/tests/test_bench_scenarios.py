"""The E1 / E2 bench scenarios (第 214 轮) hold together: what a task, a record condition or a result refers to exists.
Catches a YAML key read as a boolean (`k: off` → False: the record button then threw in the page — found in 第 214 轮)."""
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]


def _bench():
    for lab in ("E1", "E2", "J5", "J2", "J1"):
        d = yaml.safe_load((ROOT / "labs/vlab" / lab / "machine_labs.yaml").read_text(encoding="utf-8"))
        for k, s in d["scenarios"].items():
            if s.get("record"):
                yield lab, k, s


def test_bench_scenarios_consistent():
    n = 0
    for lab, k, s in _bench():
        n += 1
        rec, variants = s["record"], s.get("variants", {})
        conds = {c["k"]: c for c in rec["conds"]}
        assert all(isinstance(c, str) for c in conds), (k, list(conds))
        for c in conds.values():
            assert c.get("variant") is None or c["variant"] in variants, (k, c)
            for col in c.get("cols", []):
                assert col in {x["k"] for x in rec["cols"]}, (k, c["k"], col)
        assert set(rec.get("require", [])) <= set(conds), k
        for t in s["tasks"]:
            kind, *args = t["check"].split(":")
            if kind in ("row", "rows"):
                names = args if kind == "row" else args[:1]
                assert all(a in conds for a in names), (k, t["id"], t["check"])
            if kind == "match":
                assert args[0] in variants, (k, t["id"])
        assert len(s["tasks"]) >= 10, (k, "fewer than 10 steps")
        assert (ROOT / "labs/vlab" / lab / "sch" / f"{s['schematic']}.svg").exists(), k
        assert (ROOT / "labs/vlab" / lab / f"{k}.yaml").exists(), (k, "guide")
    assert n == 35
