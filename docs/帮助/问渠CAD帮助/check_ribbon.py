"""帮助里写的命令区位置都要真有（wenquest-cad《细则-帮助更新-第二版》三.4）。

课文里命令区的位置一律写成 〔页 → 按钮〕 或 〔页 → 下拉按钮 → 命令〕（英文版同样用 〔Features → Fillet〕）。
本检查拿它们和 ribbon-zh.json / ribbon-en.json 对：页名、按钮名、下拉里的命令名都要和问渠 CAD 命令区上显示的一字不差。
两个 json 由 wenquest-cad 仓库的 mod/WenQuest/tests/test_help_ribbon_gui.py 在真界面里导出（命令区改了要重新导）。

  python3 docs/帮助/问渠CAD帮助/check_ribbon.py      （build.py 也会调用；有对不上的就报错退出）
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REF = re.compile(r"〔([^〕]+)〕")


def tree(lang):
    """{页名: {按钮名: {下拉命令名…}}}（三种文档的页合在一起；同名页的按钮合并）。"""
    data = json.loads((HERE / f"ribbon-{lang}.json").read_text(encoding="utf-8"))
    out: dict[str, dict[str, set]] = {}
    for pages in data.values():
        for p in pages:
            page = out.setdefault(p["label"], {})
            for b in p["buttons"]:
                page.setdefault(b["label"], set()).update(x["label"] for x in b.get("items", []))
    return out


def problems(lang):
    t = tree(lang)
    src = HERE / ("sections" if lang == "zh" else "sections_en")
    bad, n = [], 0
    for f in sorted(src.glob("*.md")):
        for line_no, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            for m in REF.finditer(line):
                n += 1
                parts = [x.strip() for x in m.group(1).split("→")]
                where = f"{f.name}:{line_no} 〔{m.group(1)}〕"
                if parts[0] not in t:
                    bad.append(f"{where}：没有“{parts[0]}”页")
                    continue
                if len(parts) >= 2 and parts[1] not in t[parts[0]]:
                    bad.append(f"{where}：“{parts[0]}”页上没有“{parts[1]}”")
                    continue
                if len(parts) >= 3 and parts[2] not in t[parts[0]][parts[1]]:
                    bad.append(f"{where}：“{parts[1]}”下拉里没有“{parts[2]}”")
                if len(parts) > 3:
                    bad.append(f"{where}：最多三级")
    return n, bad


def missing(lang):
    """反过来查（《细则-帮助更新-第三版》）：命令区上有、课文里一次也没写位置的命令。下拉里的命令，写到下拉按钮那一级
    （〔注解 → 表格〕）而且课文别处出现过它的名字也算写了。加了按钮没写帮助，这里就报出来。"""
    data = json.loads((HERE / f"ribbon-{lang}.json").read_text(encoding="utf-8"))
    src = HERE / ("sections" if lang == "zh" else "sections_en")
    text = "\n".join(f.read_text(encoding="utf-8") for f in sorted(src.glob("*.md")))
    refs = [tuple(x.strip() for x in m.group(1).split("→")) for m in REF.finditer(text)]
    plain = REF.sub("", text)
    tails = {r[1:] for r in refs if len(r) > 1}
    out = {}
    for pages in data.values():
        for p in pages:
            for b in p["buttons"]:
                for it in b.get("items") or [b]:
                    path = (b["label"], it["label"]) if b.get("items") else (b["label"],)
                    if path in tails or ((b["label"],) in tails and it["label"] in plain):
                        continue
                    out[it["cmd"]] = " → ".join((p["label"],) + path)
    return out


def main():
    all_bad = []
    for lang in ("zh", "en"):
        n, bad = problems(lang)
        print(f"命令区位置（{lang}）：{n} 处，对不上 {len(bad)} 处")
        all_bad += bad
        no = missing(lang)
        print(f"命令区有、帮助没写的命令（{lang}）：{len(no)} 个")
        all_bad += [f"没写帮助（{lang}）：{v}（{k}）" for k, v in no.items()]
    for b in all_bad:
        print("  " + b)
    return 1 if all_bad else 0


if __name__ == "__main__":
    sys.exit(main())
