"""核对一本书正文里**精确**的内部引用：图/表/算例/程序/实验/动画 N.M.K 与 N.M 节，指的东西存不存在（第 202 轮）。

比"第 N 章讲没讲这件事"更硬：这些引用有唯一答案，能一次查全书。
数学篇的章号是 M1—M4，正则要认字母开头——第 202 轮第一版就漏了这一条，
结果数学篇的 77 个算例、31 节从头到尾没被检查过。

用法：python3 textbook/tools/refcheck.py [书名]
"""
import re
import sys
from collections import defaultdict
from pathlib import Path

BOOK = Path(__file__).resolve().parent.parent / (sys.argv[1] if len(sys.argv) > 1 else "ai")

# 正文里定义出来的东西
DEF = {
    "图": re.compile(r"^::: 图 ([0-9A-Z]+[0-9]*\.[0-9]+\.[0-9]+)", re.M),
    "表": re.compile(r"^::: 表 ([0-9A-Z]+[0-9]*\.[0-9]+\.[0-9]+)", re.M),
    "算例": re.compile(r"\*\*算例 ([0-9A-Z]+[0-9]*\.[0-9]+\.[0-9]+)"),
    "程序": re.compile(r"^::: 程序 ([0-9A-Z]+[0-9]*\.[0-9]+\.[0-9]+)", re.M),
    "实验": re.compile(r"^::: (?:GPU)?实验 ([0-9A-Z]+[0-9]*\.[0-9]+)", re.M),
    "动画": re.compile(r"^::: 动画 ([0-9A-Z]+[0-9]*\.[0-9]+\.[0-9]+)", re.M),
}
# 正文里引用的东西
USE = re.compile(r"(图|表|算例|程序|实验|动画)\s*([0-9A-Z]+[0-9]*\.[0-9]+(?:\.[0-9]+)?)")
SEC = re.compile(r"(?:第\s*)?([0-9A-Z]+[0-9]*\.[0-9]+)\s*节")


def main():
    defined = defaultdict(set)
    sections = set()
    texts = {}
    for f in sorted(BOOK.glob("ch*/*.md")):
        body = f.read_text(encoding="utf-8")
        texts[f] = body
        head = body.split("\n---\n")[0]
        m = re.search(r'id:\s*"?([0-9A-Z]+[0-9]*)\.([0-9a-z]+)"?', head)
        if m and m.group(2).isdigit():
            a = m.group(1)
            sections.add(f"{a if not a.isdigit() else int(a)}.{int(m.group(2))}")
        for kind, rx in DEF.items():
            defined[kind] |= set(rx.findall(body))

    bad = []
    seen = set()
    for f, body in texts.items():
        for ln_no, line in enumerate(body.split("\n"), 1):
            if line.lstrip().startswith("::: "):
                continue
            for kind, num in USE.findall(line):
                # 只核三段号；两段号的"实验"另算
                pool = defined[kind]
                if kind == "实验":
                    ok = num in pool or num.rsplit(".", 1)[0] in pool
                else:
                    if num.count(".") != 2:
                        continue
                    ok = num in pool
                if not ok and (f.name, kind, num) not in seen:
                    seen.add((f.name, kind, num))
                    bad.append((f.name, ln_no, f"{kind} {num}", line.strip()[:110]))
            for num in SEC.findall(line):
                n, sx = num.split(".")
                key = f"{n}.{int(sx)}" if not n.isdigit() else f"{int(n)}.{int(sx)}"
                if key not in sections and (f.name, "节", key) not in seen:
                    seen.add((f.name, "节", key))
                    bad.append((f.name, ln_no, f"{key} 节", line.strip()[:110]))

    for kind in DEF:
        print(f"全书定义的{kind}：{len(defined[kind])}")
    print(f"全书节：{len(sections)}")
    print(f"\n指向不存在的东西：**{len(bad)} 处**\n")
    for fn, ln, what, ctx in bad:
        print(f"- {fn} L{ln}  指向 {what}\n    {ctx}")


main()
