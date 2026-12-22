"""核对一本书正文里的内部引用：图/表/算例/程序/实验/动画 N.M.K 与 N.M 节（第 202 轮，12-22 订正）。

book.yaml 由提纲生成，登记的是**全书计划**（含尚未写出的章节），所以分三种：
  - 目标在提纲里、正文已写出 → 对
  - 目标在提纲里、正文还没写 → 正常的前向引用（书在按顺序写，不算错）
  - 目标**不在提纲里**       → 真的指错了，要改

12-22 订正了三个把好引用误报成错的毛病（第一版把九本书报出 183 处"指错"，实际 0 处）：
  1. 数学篇章号是 M1—M4，字母开头，原正则不认；
  2. 引用别人的书会写"第 I.1–I.3 节"，罗马数字要排除；
  3. 《机器人学》用三级节号（14.5.7 节），不加前后界的正则会从中截出"5.7 节"来误报。

用法：python3 textbook/tools/refcheck.py [书名...]
"""
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

DEF = {
    "图": re.compile(r"^::: 图 ([0-9A-Z]+[0-9]*\.[0-9]+\.[0-9]+)", re.M),
    "表": re.compile(r"^::: 表 ([0-9A-Z]+[0-9]*\.[0-9]+\.[0-9]+)", re.M),
    "算例": re.compile(r"\*\*算例 ([0-9A-Z]+[0-9]*\.[0-9]+\.[0-9]+)"),
    "程序": re.compile(r"^::: 程序 ([0-9A-Z]+[0-9]*\.[0-9]+\.[0-9]+)", re.M),
    "实验": re.compile(r"^::: (?:GPU)?实验 ([0-9A-Z]+[0-9]*\.[0-9]+)", re.M),
    "动画": re.compile(r"^::: 动画 ([0-9A-Z]+[0-9]*\.[0-9]+\.[0-9]+)", re.M),
}
USE = re.compile(r"(图|表|算例|程序|实验|动画)\s*([0-9A-Z]+[0-9]*\.[0-9]+(?:\.[0-9]+)?)(?![0-9.])")
# 机器人书用三级节号（14.5.7 节）。不加前后界，正则会从中截出"5.7 节"来误报。
SEC = re.compile(r"(?<![0-9.])([0-9A-Z]+[0-9]*\.[0-9]+)(?![0-9.])\s*节")
# 引用别人的书时也会写"第 I.1–I.3 节"这种，排除罗马数字与纯字母开头
ROMAN = re.compile(r"^[IVX]+\.")


def norm(sid):
    a, b = sid.split(".", 1)
    return f"{a if not a.isdigit() else int(a)}.{int(b)}" if b.isdigit() else sid


def planned(book):
    """提纲（book.yaml）登记的章与节。"""
    y = (ROOT / book / "book.yaml").read_text(encoding="utf-8")
    chaps, secs = set(), set()
    for m in re.finditer(r"^- 'no': (\S+)", y, re.M):
        chaps.add(m.group(1).strip("'"))
    for m in re.finditer(r"^  - id: '(\S+?)'", y, re.M):
        secs.add(norm(m.group(1)))
    return chaps, secs


def run(book):
    chaps, plan_secs = planned(book)
    defined = defaultdict(set)
    written = set()
    texts = {}
    for f in sorted((ROOT / book).glob("ch*/*.md")):
        body = f.read_text(encoding="utf-8")
        texts[f] = body
        head = body.split("\n---\n")[0]
        m = re.search(r'id:\s*"?([0-9A-Z]+[0-9]*)\.([0-9a-z]+)"?', head)
        if m and m.group(2).isdigit():
            written.add(norm(f"{m.group(1)}.{m.group(2)}"))
        for kind, rx in DEF.items():
            defined[kind] |= set(rx.findall(body))

    wrong, pending = [], []
    seen = set()
    for f, body in texts.items():
        for ln, line in enumerate(body.split("\n"), 1):
            if line.lstrip().startswith("::: "):
                continue
            for kind, num in USE.findall(line):
                if kind != "实验" and num.count(".") != 2:
                    continue
                ok = num in defined[kind] or (kind == "实验" and num.rsplit(".", 1)[0] in defined[kind])
                if ok or (f.name, kind, num) in seen:
                    continue
                seen.add((f.name, kind, num))
                ch = num.split(".")[0]
                (pending if ch in chaps and norm(".".join(num.split(".")[:2])) not in written
                 else wrong).append((f.name, ln, f"{kind} {num}", line.strip()[:100]))
            for num in SEC.findall(line):
                if ROMAN.match(num):
                    continue
                key = norm(num)
                if key in written or (f.name, "节", key) in seen:
                    continue
                seen.add((f.name, "节", key))
                ch = key.split(".")[0]
                if key in plan_secs or (ch in chaps and ch not in {c for c in chaps if norm(f"{c}.1") in written}):
                    pending.append((f.name, ln, f"{key} 节", line.strip()[:100]))
                else:
                    wrong.append((f.name, ln, f"{key} 节", line.strip()[:100]))
    return wrong, pending


if __name__ == "__main__":
    books = sys.argv[1:] or ["ai", "robotics", "physics", "calculus", "linalg",
                             "mechdesign", "plc", "dic", "mfgtech"]
    print(f"{'书':<12}{'真指错':>8}{'还没写到':>10}")
    detail = {}
    for b in books:
        w, p = run(b)
        detail[b] = w
        print(f"{b:<12}{len(w):>8}{len(p):>10}")
    print()
    for b, w in detail.items():
        if not w:
            continue
        print(f"\n## {b}：真指错 {len(w)} 处\n")
        for fn, ln, what, ctx in w:
            print(f"- {fn} L{ln} 指向 {what}\n    {ctx}")
