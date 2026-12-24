#!/usr/bin/env python3
"""查“用了却没定义”的术语（2026-12-24）。

起因：Eddie 读到数学篇“特征值之和等于矩阵的迹”时问“这个迹是什么意思”。一查，「迹」在书里用了五次，
从没定义过，术语表里也没有。这种漏洞读者一遇到就卡住，而构建检查发现不了——现有的检查只管
“加粗的词必须在术语表里”，管不了“没加粗、也没定义，直接就用了”。

这个工具反过来查：把正文里反复出现的专业名词挑出来，凡是**既不在术语表、也从没被加粗定义过**的，列出来给人看。
它不自动改任何东西，只出清单；哪些是真漏洞、哪些是常用词，由人判断。

用法：
    python3 textbook/tools/termcheck.py <书名> [--min 3] [--top 60]
"""
from __future__ import annotations

import argparse
import csv
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TB = ROOT / "textbook"

# 常用词、非术语：出现得多但不需要定义
STOP = set("""
我们 可以 这个 那个 一个 两个 三个 因为 所以 但是 如果 就是 不是 没有 这样 那样 这里 那里
现在 已经 还是 或者 而且 然后 于是 虽然 只是 需要 可能 应该 必须 不用 什么 怎么 为什么
时候 地方 东西 问题 方法 办法 情况 结果 过程 方式 条件 要求 内容 部分 例子 时间 数据
本书 本章 本节 上节 下节 读者 作者 下面 上面 前面 后面 第一 第二 第三 其中 以上 以下
这些 那些 它们 他们 自己 别的 其他 更多 更少 一样 不同 相同 一起 之间 之后 之前
注意 说明 表示 得到 给出 看到 发现 记住 考虑 使用 采用 选择 决定 开始 结束 完成
""".split())

CJK = re.compile(r"[\u4e00-\u9fff]")
WORD = re.compile(r"[\u4e00-\u9fff]{2,8}")
BOLD = re.compile(r"\*\*([^*]+)\*\*")
# 公式、代码、指令块里的内容不算正文
STRIP = [re.compile(r"\$\$.*?\$\$", re.S), re.compile(r"`[^`]*`"), re.compile(r"\$[^$\n]*\$"),
         re.compile(r"^:::.*?$", re.M), re.compile(r"^(src|说明|caption|id|title):.*?$", re.M)]


def prose(book: str) -> tuple[str, set[str]]:
    """返回全书正文（去掉公式和代码）和所有被加粗过的词。"""
    text, bold = [], set()
    for f in sorted((TB / book).rglob("*.md")):
        if "/build/" in str(f):
            continue
        s = f.read_text(encoding="utf-8")
        bold |= {b.strip() for b in BOLD.findall(s)}
        for pat in STRIP:
            s = pat.sub(" ", s)
        text.append(s)
    return "\n".join(text), bold


def glossary(book: str) -> set[str]:
    f = TB / book / "conventions" / "术语表.csv"
    if not f.exists():
        return set()
    with f.open(encoding="utf-8") as fh:
        return {row[1].strip() for row in csv.reader(fh) if len(row) > 1 and row[1].strip()}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("book")
    ap.add_argument("--min", type=int, default=3, help="至少出现多少次才报")
    ap.add_argument("--top", type=int, default=60)
    a = ap.parse_args()

    text, bold = prose(a.book)
    gloss = glossary(a.book)
    known = gloss | bold | STOP

    cnt = Counter(w for w in WORD.findall(text) if w not in known)
    # 一个词如果是某个已知术语的一部分（例如「特征值之和」含「特征值」），不单独报
    rows = []
    for w, n in cnt.most_common():
        if n < a.min:
            break
        if any(w in k and w != k for k in known):
            continue
        rows.append((n, w))

    print(f"《{a.book}》正文里出现 ≥{a.min} 次、既不在术语表也从没加粗过的词，前 {a.top} 个：")
    print("（常用词难免混进来，人工挑出真正该定义的）\n")
    for n, w in rows[:a.top]:
        print(f"  {n:5d}  {w}")
    print(f"\n术语表 {len(gloss)} 条，加粗过的词 {len(bold)} 个，候选 {len(rows)} 个。")


if __name__ == "__main__":
    main()
