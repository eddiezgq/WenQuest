#!/usr/bin/env python3
"""查插图里文字有没有叠在一起（2026-12-25）。

起因：课件的中英对照插图模式（WQ_LANG=zhen）给每条文字多加一行英文，图 1.7.1 那种本来就排得满的图，
英文整块压在下一行中文上，糊成一团，一直到 Eddie 截图发来才发现。人眼逐张看 31 讲几百张图不现实。

做法：SVG 里每个 <text>/<g id="text_*"> 都有位置和字号，据此估一个包围盒，两两比较，重叠超过阈值就报。
估的是包围盒不是字形，所以宁可多报一点，报出来的人再看一眼。

用法：
    python3 textbook/tools/figcheck.py <svg 或目录> [--overlap 0.30]
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path
from xml.etree import ElementTree as ET

NS = {"s": "http://www.w3.org/2000/svg"}
# matplotlib 出的 SVG：每段文字是 <g id="text_N">，里面若干 <use>（字形）带 transform
XF = re.compile(r"translate\(([-\d.]+)[ ,]+([-\d.]+)\)(?:\s*scale\(([-\d.]+)\))?")


def boxes(svg: Path) -> list[tuple[float, float, float, float, str]]:
    """返回每段文字的包围盒 (x0, y0, x1, y1, 文字)。"""
    root = ET.parse(svg).getroot()
    out = []
    for g in root.iter("{http://www.w3.org/2000/svg}g"):
        gid = g.get("id", "")
        if not gid.startswith("text_"):
            continue
        xs, ys, size = [], [], 12.0
        for use in g.iter("{http://www.w3.org/2000/svg}use"):
            x, y = use.get("x"), use.get("y")
            if x is not None:
                xs.append(float(x))
                ys.append(float(y or 0))
        for sub in g.iter("{http://www.w3.org/2000/svg}g"):
            m = XF.search(sub.get("transform", ""))
            if m:
                tx, ty, sc = float(m.group(1)), float(m.group(2)), float(m.group(3) or 1)
                size = max(size, sc * 100 if sc < 1 else sc)
                xs2 = [tx + x * sc for x in xs] or [tx]
                ys2 = [ty + y * sc for y in ys] or [ty]
                out.append((min(xs2), min(ys2) - size * 0.8, max(xs2) + size * 0.6,
                            max(ys2) + size * 0.25, gid))
                xs, ys = [], []
    return out


def overlaps(bs, thr: float):
    bad = []
    for i in range(len(bs)):
        for j in range(i + 1, len(bs)):
            ax0, ay0, ax1, ay1, an = bs[i]
            bx0, by0, bx1, by1, bn = bs[j]
            w = min(ax1, bx1) - max(ax0, bx0)
            h = min(ay1, by1) - max(ay0, by0)
            if w <= 0 or h <= 0:
                continue
            inter = w * h
            small = min((ax1 - ax0) * (ay1 - ay0), (bx1 - bx0) * (by1 - by0)) or 1
            if an == bn:          # 同一段文字的上下两行挨着是正常的，不算重叠
                continue
            if inter / small >= thr:
                bad.append((inter / small, an, bn))
    return sorted(bad, reverse=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("path")
    ap.add_argument("--overlap", type=float, default=0.30, help="重叠占较小那块的比例，超过就报")
    a = ap.parse_args()
    p = Path(a.path)
    files = sorted(p.glob("*.svg")) if p.is_dir() else [p]
    bad_files = 0
    for f in files:
        try:
            bs = boxes(f)
        except ET.ParseError as e:
            print(f"✗ {f.name}：读不了（{e}）")
            bad_files += 1
            continue
        ov = overlaps(bs, a.overlap)
        if ov:
            bad_files += 1
            print(f"✗ {f.name}：{len(ov)} 处文字叠在一起，最重的 {ov[0][0]:.0%}（{ov[0][1]} 与 {ov[0][2]}）")
        else:
            print(f"  {f.name}：{len(bs)} 段文字，没有重叠")
    print(f"\n共 {len(files)} 张，{bad_files} 张有问题。")
    sys.exit(1 if bad_files else 0)


if __name__ == "__main__":
    main()
