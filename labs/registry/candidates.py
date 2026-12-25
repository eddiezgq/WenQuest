"""Suggest existing labs that may serve a planned item (shared character bigrams). Only a suggestion:
an item's status becomes 直接用 / 改造 only after a person (or the window building that lab) reviews it in status.yaml."""
import pathlib, re, yaml
HERE = pathlib.Path(__file__).parent
plan = yaml.safe_load((HERE / "plan.yaml").read_text())
labs = yaml.safe_load((HERE / "existing.yaml").read_text())
STOP = set("实验测定测量设计分析与和的及")
def grams(s):
    s = re.sub(r"实验\s*[\d.]+|[（）()·：:，,、\s\dA-Za-z]", "", s)
    s = "".join(c for c in s if c not in STOP)
    return {s[i:i + 2] for i in range(len(s) - 1)}
out = {}
for t in plan["tiers"]:
    for lab in t["labs"]:
        for it in lab["items"]:
            g = grams(it["name"])
            sc = sorted(((len(g & grams(x["title"])) / max(1, len(g)), x["id"]) for x in labs), reverse=True)
            c = [i for s, i in sc[:3] if s >= 0.34]
            if c:
                out[it["id"]] = c
(HERE / "candidates.yaml").write_text("# 自动建议（candidates.py 生成），未经核对，不算状态\n" + yaml.safe_dump(out, allow_unicode=True, width=200))
print(len(out), "items with candidates")
