"""图注里不许写 $…$：图注不过数学排版，会原样显示成美元符号。

2026-12-27 Eddie 截图抓到图 M1.3.1 的图注显示成「沿街走（$L_1$）」。这条检查修之前红、修之后绿，
顺带在《人工智能》正文里又抓出四处同样的老毛病（13.4、31.3）。
"""
import re
import sys
from pathlib import Path

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS))

CAP = re.compile(r"^\s*(?:说明|caption)\s*[:：]\s*(.*)$")
MATH = re.compile(r"\$[^$]+\$")


def captions(book: str):
    root = TOOLS.parent / book
    for md in sorted(root.glob("ch*/*.md")):
        for n, line in enumerate(md.read_text(encoding="utf-8").splitlines(), 1):
            m = CAP.match(line)
            if m:
                yield md, n, m.group(1)


def test_no_math_in_captions():
    bad = [f"{p.relative_to(TOOLS.parent)}:{n}: {cap}"
           for p, n, cap in captions("ai") if MATH.search(cap)]
    assert not bad, "图注里不要写 $…$（会原样显示）：\n" + "\n".join(bad)


def test_the_checker_itself_catches_one():
    """免得这条测试哪天自己失灵。"""
    assert MATH.search("沿街走（$L_1$）")
    assert not MATH.search("沿街走（L₁）")
