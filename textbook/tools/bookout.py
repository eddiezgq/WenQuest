"""Helper for the programs behind worked examples.

A program computes its numbers and hands them to the book with ``out(name=value, ...)``. The build runs the
program, and every ``{{program.name}}`` placeholder in the text is filled from what it handed over, so the numbers
in the book and the numbers the program computes always come from the same place.

    from bookout import out
    out(x_p=0.12321, y_p=0.18660)

Run on its own (``python3 ex4_1_1.py``) a program just prints its values.
"""
from __future__ import annotations

import json
import os
import sys

_values: dict = {}

LANG = os.environ.get("WQ_LANG", "zh")       # the build runs every program once more with WQ_LANG=en for the English edition
BILINGUAL = LANG == "zhen"                   # 课件的中英对照图：T() 返回两行，个别图要给第二行让出位置（第 205 轮）


def T(zh: str, en: str) -> str:
    """Text in the edition's language: figure labels, and words a program hands to the text (第 8 轮 2.2).

    WQ_LANG=zhen 是课件专用的中英对照模式（第 205 轮）：图上同时写中文和英文，中文在上、英文在下。
    教材本身只用 zh 和 en 两种，不受影响。"""
    if LANG == "zhen":
        if zh == en or not en:
            return zh
        # 多行的文字块（图里的清单）一律只给中文：英文整块接在下面会把行数翻倍、撑爆固定高度的框，
        # 并排塞进同一行又会横着戳出框外——两种都试过，都糊（2026-12-25 图 1.7.1）。
        # 这种图的英文由课件的标题和说明承担。要中英并排的清单，figure 程序自己按 BILINGUAL 分支写。
        if "\n" in zh or "\n" in en:
            return zh
        return f"{zh}\n{en}"
    return en if LANG == "en" else zh


def out(**values) -> None:
    for k, v in values.items():
        if hasattr(v, "tolist"):          # numpy scalars and arrays
            v = v.tolist()
        _values[k] = v
    path = os.environ.get("WQ_BOOK_OUT")
    if path:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(_values, f, ensure_ascii=False)
    else:
        for k, v in values.items():
            print(f"{k} = {_values[k]}", file=sys.stdout)


# ---------------------------------------------------------------- figures (示意图)

COLORS = {"x": "#d62728", "y": "#2ca02c", "z": "#1f77b4", "ink": "#1d2327", "muted": "#7a868d", "accent": "#b8860b"}


def style():
    """The book's figure style: Chinese labels in Noto Sans CJK, thin lines, x red / y green / z blue."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    plt.rcParams.update({
        "font.family": ["Noto Sans CJK SC", "Noto Sans CJK JP", "DejaVu Sans"], "mathtext.fontset": "cm", "font.size": 11,
        "axes.unicode_minus": False, "svg.fonttype": "path", "figure.dpi": 100,
    })
    return plt


def figure(fig, name: str) -> None:
    """Save a static figure for the book as <name>.svg; the text shows it with ``::: 图 x.y.z`` / ``src: name``."""
    folder = os.environ.get("WQ_BOOK_FIGDIR")
    if LANG == "en":                      # an English figure must not keep Chinese words: write them with T(zh, en)
        import re
        from matplotlib.text import Text
        left = [t.get_text() for t in fig.findobj(Text) if re.search(r"[\u4e00-\u9fff]", t.get_text())]
        if left:
            raise SystemExit(f"figure {name}: Chinese text in the English figure, write it as T(zh, en): {left[:3]}")
    path = os.path.join(folder, f"{name}.svg") if folder else f"{name}.svg"
    fig.savefig(path, format="svg", bbox_inches="tight", pad_inches=0.05, transparent=True)
    if not folder:
        print(f"figure saved: {path}")
    _values.setdefault("_figures", []).append(name)
    out()


# ---------------------------------------------------------------- matrices for the text

def num(x: float, digits: int = 4) -> str:
    """A number as printed in the book: fixed decimals, exact integers without decimals, no "-0"."""
    if abs(x - round(x)) < 1e-12:
        return str(int(round(x)))
    s = f"{x:.{digits}f}"
    return "0" if float(s) == 0 else s


def tex(M, digits: int = 4, env: str = "pmatrix") -> str:
    """A matrix or column vector as LaTeX, e.g. out(R=tex(R)) and {{ex.R}} inside $$...$$."""
    import numpy as np
    A = np.atleast_2d(np.asarray(M, dtype=float))
    if A.shape[0] == 1 and np.asarray(M).ndim == 1:
        A = A.T
    rows = [" & ".join(num(v, digits) for v in row) for row in A]
    return f"\\begin{{{env}}} " + r" \\ ".join(rows) + f" \\end{{{env}}}"


def vec(v, digits: int = 4) -> str:
    """A column vector written on one line, (a, b, c)^T, for use inside running text."""
    return "(" + ",\\ ".join(num(float(x), digits) for x in v) + ")^{\\mathsf T}"
