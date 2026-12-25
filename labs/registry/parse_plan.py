import re, yaml, pathlib, sys
src = pathlib.Path("docs/方案/四专业虚拟实验室规划.md").read_text()
TIERS = [("三、公共基础", "base", "公共基础实验平台", "Common foundation labs"),
         ("四、机械工程", "mech", "机械工程专业实验室", "Mechanical engineering labs"),
         ("五、机器人工程", "robot", "机器人工程专业实验室", "Robotics engineering labs"),
         ("六、微电子", "micro", "微电子专业实验室", "Microelectronics labs"),
         ("七、计算机与人工智能", "cs", "计算机与人工智能专业实验室", "Computer science & AI labs"),
         ("八、问渠特色", "feature", "问渠特色实验室", "WenQuest feature labs")]
KIND = {"验": "verify", "综": "integrate", "设": "design"}
item_re = re.compile(r"^\s*(?:(\d+)\s+)?(.+?)（(\d+)·(验|综|设)(?:，([^）]*))?）\s*$")
out = {"source": "docs/方案/四专业虚拟实验室规划.md（2026-11-24 第二版）", "tiers": []}
heads = [m.start() for m in re.finditer(r"^## ", src, re.M)]
def section(title):
    i = src.index("## " + title)
    j = min([h for h in heads if h > i] or [len(src)])
    return src[i:j]
total = 0
for key, tid, zh, en in TIERS:
    sec = section(key)
    labs = []
    for line in sec.splitlines():
        if not re.match(r"^\| [A-Z]\d+ \|", line):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if tid == "feature":
            code, name, basis, items, work, status = cells[:6]; bench = ""
        else:
            code, name, bench, basis, items, work, status = cells[:7]
        its = []
        for k, part in enumerate(re.split(r"[；;]", items), 1):
            part = part.strip()
            if not part:
                continue
            m = item_re.match(part)
            if not m:
                sys.exit(f"cannot parse item in {code}: {part!r}")
            its.append({"id": f"{code}-{m.group(1) or k}", "name": m.group(2), "hours": int(m.group(3)), "kind": KIND[m.group(4)], **({"note": m.group(5)} if m.group(5) else {})})
        st = "core" if status.startswith("●") else ("partial" if status.startswith("◐") else "new")
        labs.append({"id": code, "name": name, "benchmark": bench, "basis": basis, "work": work,
                     "plan_status": st, "plan_note": status.lstrip("●◐○ ").strip(), "items": its})
        total += len(its)
    out["tiers"].append({"id": tid, "name": zh, "name_en": en, "labs": labs})
print({t["id"]: (len(t["labs"]), sum(len(l["items"]) for l in t["labs"])) for t in out["tiers"]}, total)
pathlib.Path("labs/registry/plan.yaml").write_text(
    "# 由 docs/方案/四专业虚拟实验室规划.md 解析生成（tools: labs/registry/parse_plan.py）；规划改了重新生成，不手改。\n"
    + yaml.safe_dump(out, allow_unicode=True, sort_keys=False, width=200))
