"""生成一本书的术语索引：术语 → 第一次出现在哪一节 → 还在哪几节用到（第 202 轮）。

从 conventions/术语表.csv 和各节正文、程序、实验现扫，不手写。顺带查出
登记了却全书没用过的词。

用法：python3 textbook/tools/mkindex.py > docs/教材/人工智能/术语索引.md
"""
import csv
import re
from pathlib import Path

BOOK = Path("/home/claude/wenquest/textbook/ai")


def chkey_ch(c):
    return (0, int(c[1:])) if c.startswith("M") else (1, int(c))


def chkey(s):
    n = s.split(".")[0]
    return (0, int(n[1:])) if n.startswith("M") else (1, int(n))


def seckey(sid):
    a, b = sid.split(".", 1)
    return (*chkey(sid), 0 if b == "0" else (9999 if b == "end" else int(b)))


def main():
    rows = list(csv.reader((BOOK / "conventions/术语表.csv").open(encoding="utf-8")))[1:]
    terms = [(r[1].strip(), r[2].strip(), (r[3].strip() if len(r) > 3 else ""), r[0].strip())
             for r in rows if len(r) >= 3 and r[1].strip()]

    # 正文之外，程序、实验与指导书里出现的词也算数（有的术语只给图的坐标轴用）
    other = {}
    for f in list(BOOK.glob("ch*/code/*.py")) + list(BOOK.glob("ch*/lab/*.yaml")) \
             + list(BOOK.glob("ch*/lab/*.js")) + list(BOOK.glob("ch*/gpulab/*/*.yaml")):
        m = re.search(r"ch([0-9M]+[0-9]*)/", str(f))
        if m:
            other.setdefault(m.group(1), []).append(f.read_text(encoding="utf-8", errors="replace"))

    secs = []
    for f in sorted(BOOK.glob("ch*/*.md")):
        body = f.read_text(encoding="utf-8")
        head, _, text = body.partition("\n---\n")
        m = re.search(r'id:\s*"?([0-9A-Za-z]+\.[0-9a-z]+)"?', head)
        t = re.search(r'title:\s*"?(.+?)"?\s*$', head, re.M)
        if m:
            secs.append((m.group(1), t.group(1) if t else "", text))
    secs.sort(key=lambda s: seckey(s[0]))

    print("# 《人工智能》术语索引\n")
    print("> 由 `textbook/tools/mkindex.py` 从 `conventions/术语表.csv` 与各节正文现扫生成，不手写。")
    print("> 「首见」是这个词在全书正文里第一次出现的那一节；「另见」最多列 12 节。\n")
    print(f"共 {len(terms)} 条术语，{len(secs)} 节正文。\n")
    print("| 术语 | English | 首见 | 另见 | 术语表登记的章 |")
    print("|---|---|---|---|---|")

    missing = []
    for cn, en, note, ch in sorted(terms, key=lambda t: t[0]):
        hits = [sid for sid, _, text in secs if cn in text]
        if not hits:
            where = [c for c, texts in other.items() if any(cn in t for t in texts)]
            if where:
                print(f"| {cn} | {en} | 只在第 {'、'.join(sorted(where, key=chkey_ch))} 章的程序或实验里 | — | {ch} |")
            else:
                missing.append((cn, en, ch))
            continue
        first, rest = hits[0], hits[1:]
        more = "、".join(rest[:12]) + ("…" if len(rest) > 12 else "") if rest else "—"
        print(f"| {cn} | {en} | {first} | {more} | {ch} |")

    if missing:
        print(f"\n## 术语表里登记了、正文里却找不到的（{len(missing)} 条）\n")
        print("正文、程序、实验、指导书里全都找不到。要么是正文改写后用了别的说法，要么是登记时写错了字。\n")
        print("| 术语 | English | 登记的章 |")
        print("|---|---|---|")
        for cn, en, ch in missing:
            print(f"| {cn} | {en} | {ch} |")


main()
