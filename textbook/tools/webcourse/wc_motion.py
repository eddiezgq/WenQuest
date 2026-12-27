"""页内小动画（第 206 轮）：用 SVG 画、自己动起来的示意图。

为什么要它：教材每章只有一两段 Manim 动画，而课件每讲要五六十页、十处以上的动态画面
（2026-12-22 Eddie 定）。Manim 片子渲染慢、体积大，不适合每页都用；这里的画面是矢量 SVG
加 CSS 动画，秒开、清楚、改一行就换一个数，适合“讲道理的地方”。

六个通用模板，够全书反复用：

  flow   数据在方框之间流动          —— 流水线、主机与设备、各层之间搬数据
  fill   一根条按比例填满            —— 利用率、带宽占比、份额
  grid   格子一格一格亮起来          —— 访存模式、线程束通道、分块
  plot   曲线一点一点画出来带游标    —— 屋顶线、损失曲线、增长曲线
  stack  层层叠起，越近越快越小      —— 存储层次、网络层数
  race   两条以上同时跑，比快慢      —— 两种写法的耗时对比

在课件 yaml 里这样写：

    visual:
      motion:
        kind: race
        items: [["朴素", "naive", 916], ["cuBLAS", "cuBLAS", 4.4]]
        unit: ms

每个模板都只认自己那几个字段，缺字段就报错（别默默画错）。颜色用课件的调色板，
不要在这里写死别的颜色。
"""
from __future__ import annotations

import html
import math

# 与 wc_slides 的 :root 一致
C = {"ink": "#f3f6fa", "en": "#8fa3ba", "mut": "#5f7189", "amber": "#f2b705",
     "teal": "#2ec4b6", "blue": "#4c8dff", "orange": "#ff7a45", "violet": "#a78bfa",
     "card": "#101b2e", "line": "#22324d", "bg": "#0b1322"}
SERIES = [C["amber"], C["teal"], C["blue"], C["orange"], C["violet"]]
ZH = "'Noto Sans CJK SC','Noto Sans SC','Microsoft YaHei',sans-serif"
EN = "'Inter','DejaVu Sans',Arial,sans-serif"
W, H = 1700, 620          # 宽高比 2.74，和课件画面区（约 1770×640）接近，画面才铺得满


def _e(s) -> str:
    return html.escape(str(s), quote=False)


def _lbl(x, y, zh, en, size=30, anchor="middle", fill=None, gap=24):
    """中文一行、英文一行——课件一律中英对照。"""
    out = [f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}" fill="{fill or C["ink"]}" '
           f'font-family="{ZH}" font-size="{size}">{_e(zh)}</text>']
    if en:
        out.append(f'<text x="{x:.1f}" y="{y + gap:.1f}" text-anchor="{anchor}" fill="{C["en"]}" '
                   f'font-family="{EN}" font-size="{size * 0.72:.0f}">{_e(en)}</text>')
    return "".join(out)


def _svg(body: str, css: str = "") -> str:
    return (f'<svg viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg">'
            f'<style>{css}</style>{body}</svg>')


def _need(spec: dict, *keys):
    miss = [k for k in keys if k not in spec]
    if miss:
        raise SystemExit(f"motion {spec.get('kind')}：少了字段 {'、'.join(miss)}")


# ------------------------------------------------------------------ flow

def flow(spec: dict) -> str:
    """方框 + 箭头 + 一个来回跑的小包。boxes: [[中,英], …]；可选 note: [中,英]、dur 秒。"""
    _need(spec, "boxes")
    boxes = spec["boxes"]
    n = len(boxes)
    dur = float(spec.get("dur", 2.4))
    bw, gap = (W - 120 - (n - 1) * 40) / n, 40
    y = 170
    body, cx = [], []
    for i, b in enumerate(boxes):
        x = 60 + i * (bw + gap)
        cx.append(x + bw / 2)
        col = SERIES[i % len(SERIES)]
        body.append(f'<rect x="{x:.1f}" y="{y}" width="{bw:.1f}" height="190" rx="16" fill="{C["card"]}" '
                    f'stroke="{col}" stroke-width="2.5"/>')
        body.append(_lbl(x + bw / 2, y + 82, b[0], b[1] if len(b) > 1 else "", 26, fill=col))
        if i < n - 1:
            x1, x2 = x + bw + 6, x + bw + gap - 6
            body.append(f'<path d="M{x1:.1f} {y + 95} L{x2:.1f} {y + 95}" stroke="{C["line"]}" stroke-width="3" '
                        f'marker-end="url(#mh)"/>')
    # 小包：沿着一串方框中心依次跑过去
    pts = " ".join(f"{c:.1f},{y + 95}" for c in cx)
    body.append(f'<circle r="13" fill="{C["amber"]}"><animateMotion dur="{dur * n:.1f}s" repeatCount="indefinite" '
                f'path="M{cx[0]:.1f},{y + 95} {"".join(f"L{c:.1f},{y + 95} " for c in cx[1:])}"/></circle>')
    if spec.get("note"):
        body.append(_lbl(W / 2, y + 320, spec["note"][0], spec["note"][1] if len(spec["note"]) > 1 else "", 24))
    defs = (f'<defs><marker id="mh" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" '
            f'orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="{C["line"]}"/></marker></defs>')
    return _svg(defs + f'<polyline points="{pts}" fill="none"/>' + "".join(body))


# ------------------------------------------------------------------ fill

def fill(spec: dict) -> str:
    """几根条按比例填满。bars: [[中,英,百分比], …]；第四项可写成要显示的文字（比例只管条长）；可选 unit。"""
    _need(spec, "bars")
    bars = spec["bars"]
    body = []
    top, bh, gap = 100, 92, 46
    x0, x1 = 330, W - 120
    for i, b in enumerate(bars):
        if len(b) >= 3:
            zh, en, pct = b[0], b[1], float(b[2])
        else:
            zh, en, pct = b[0], "", float(b[1])
        show = str(b[3]) if len(b) > 3 else f'{pct:g}{spec.get("unit", "%")}'
        y = top + i * (bh + gap)
        col = SERIES[i % len(SERIES)]
        body.append(_lbl(x0 - 28, y + bh / 2 + 4, zh, en, 24, anchor="end", gap=22))
        body.append(f'<rect x="{x0}" y="{y}" width="{x1 - x0}" height="{bh}" rx="10" fill="{C["card"]}" '
                    f'stroke="{C["line"]}"/>')
        w = (x1 - x0) * max(0.0, min(100.0, pct)) / 100
        body.append(f'<rect x="{x0}" y="{y}" height="{bh}" rx="10" fill="{col}" opacity="0.88">'
                    f'<animate attributeName="width" from="0" to="{w:.1f}" dur="1.3s" begin="0.2s" fill="freeze"/></rect>')
        body.append(f'<text x="{x0 + w + 16:.1f}" y="{y + bh / 2 + 10}" fill="{col}" font-family="{EN}" '
                    f'font-size="36" font-weight="700" opacity="0">{_e(show)}'
                    f'<animate attributeName="opacity" from="0" to="1" dur="0.4s" begin="1.3s" fill="freeze"/></text>')
    return _svg("".join(body))


# ------------------------------------------------------------------ grid

def grid(spec: dict) -> str:
    """一排格子按某种步长依次亮起。cols、rows、stride；可选 note。"""
    _need(spec, "cols", "stride")
    cols, rows, stride = int(spec["cols"]), int(spec.get("rows", 4)), int(spec["stride"])
    cw = min(78, (W - 160) / cols)
    x0, y0 = (W - cw * cols) / 2, 120
    body = []
    k = 0
    for r in range(rows):
        for c in range(cols):
            i = r * cols + c
            x, y = x0 + c * cw, y0 + r * cw
            hot = (i % stride == 0)
            body.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{cw - 6:.1f}" height="{cw - 6:.1f}" rx="6" '
                        f'fill="{C["card"]}" stroke="{C["line"]}"/>')
            if hot:
                body.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{cw - 6:.1f}" height="{cw - 6:.1f}" rx="6" '
                            f'fill="{C["amber"]}" opacity="0">'
                            f'<animate attributeName="opacity" values="0;0.95;0.95;0" keyTimes="0;0.08;0.8;1" '
                            f'dur="3.2s" begin="{k * 0.09:.2f}s" repeatCount="indefinite"/></rect>')
                k += 1
    if spec.get("note"):
        body.append(_lbl(W / 2, y0 + rows * cw + 70, spec["note"][0],
                         spec["note"][1] if len(spec["note"]) > 1 else "", 26))
    return _svg("".join(body))


# ------------------------------------------------------------------ plot

def plot(spec: dict) -> str:
    """曲线一点一点画出来，带一个游标。pts: [[x,y],…]（任意单位），xlab/ylab，可选 mark。"""
    _need(spec, "pts")
    pts = [(float(a), float(b)) for a, b in spec["pts"]]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    L, R, T, B = 185, W - 100, 85, H - 130
    def X(v): return L + (R - L) * (v - min(xs)) / ((max(xs) - min(xs)) or 1)
    def Y(v): return B - (B - T) * (v - min(ys)) / ((max(ys) - min(ys)) or 1)
    d = "M" + " L".join(f"{X(a):.1f} {Y(b):.1f}" for a, b in pts)
    ln = sum(math.dist((X(pts[i][0]), Y(pts[i][1])), (X(pts[i + 1][0]), Y(pts[i + 1][1])))
             for i in range(len(pts) - 1))
    body = [f'<line x1="{L}" y1="{B}" x2="{R}" y2="{B}" stroke="{C["line"]}" stroke-width="2"/>',
            f'<line x1="{L}" y1="{T}" x2="{L}" y2="{B}" stroke="{C["line"]}" stroke-width="2"/>',
            f'<path d="{d}" fill="none" stroke="{C["amber"]}" stroke-width="4" stroke-linejoin="round" '
            f'stroke-dasharray="{ln:.0f}" stroke-dashoffset="{ln:.0f}">'
            f'<animate attributeName="stroke-dashoffset" from="{ln:.0f}" to="0" dur="2.2s" begin="0.3s" fill="freeze"/></path>',
            f'<circle r="11" fill="{C["teal"]}"><animateMotion dur="2.2s" begin="0.3s" fill="freeze" path="{d}"/></circle>']
    if spec.get("xlab"):
        body.append(_lbl((L + R) / 2, B + 54, spec["xlab"][0], spec["xlab"][1] if len(spec["xlab"]) > 1 else "", 22))
    if spec.get("ylab"):
        body.append(f'<g transform="translate(46,{(T + B) / 2:.0f}) rotate(-90)">'
                    + _lbl(0, 0, spec["ylab"][0], spec["ylab"][1] if len(spec["ylab"]) > 1 else "", 22) + "</g>")
    if spec.get("mark"):
        mx, my, zh, en = spec["mark"][0], spec["mark"][1], spec["mark"][2], spec["mark"][3]
        body.append(f'<line x1="{X(mx):.1f}" y1="{T}" x2="{X(mx):.1f}" y2="{B}" stroke="{C["orange"]}" '
                    f'stroke-width="2" stroke-dasharray="7 6" opacity="0">'
                    f'<animate attributeName="opacity" from="0" to="0.9" dur="0.5s" begin="2.5s" fill="freeze"/></line>')
        body.append(f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" dur="0.5s" begin="2.6s" '
                    f'fill="freeze"/>' + _lbl(X(mx), Y(my) - 36, zh, en, 22, fill=C["orange"]) + "</g>")
    return _svg("".join(body))


# ------------------------------------------------------------------ stack

def stack(spec: dict) -> str:
    """层层叠起：越上面越快越小。layers: [[中,英,右侧的数], …]，从快到慢。"""
    _need(spec, "layers")
    ls = spec["layers"]
    body = []
    top, lh, gap = 70, 110, 18
    for i, l in enumerate(ls):
        zh, en, val = l[0], (l[1] if len(l) > 2 else ""), (l[-1] if len(l) > 1 else "")
        w = (W - 260) * (0.42 + 0.58 * i / max(1, len(ls) - 1))
        x, y = (W - w) / 2, top + i * (lh + gap)
        col = SERIES[i % len(SERIES)]
        body.append(f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" dur="0.5s" '
                    f'begin="{0.25 * i:.2f}s" fill="freeze"/>'
                    f'<rect x="{x:.1f}" y="{y}" width="{w:.1f}" height="{lh}" rx="12" fill="{C["card"]}" '
                    f'stroke="{col}" stroke-width="2.5"/>'
                    + _lbl(x + w / 2, y + 36, zh, en, 25, fill=col, gap=23)
                    + (f'<text x="{x + w - 24:.1f}" y="{y + 48}" text-anchor="end" fill="{C["ink"]}" '
                       f'font-family="{EN}" font-size="32" font-weight="700">{_e(val)}</text>' if val else "")
                    + "</g>")
    return _svg("".join(body))


# ------------------------------------------------------------------ race

def race(spec: dict) -> str:
    """两条以上同时跑，比快慢。items: [[中,英,数值], …]，数值越小跑得越快。"""
    _need(spec, "items")
    items = spec["items"]
    vals = [float(i[-1]) for i in items]
    fastest = min(v for v in vals if v > 0)
    body = []
    top, bh, gap = 110, 96, 56
    x0, x1 = 340, W - 150
    for i, it in enumerate(items):
        zh, en, v = it[0], (it[1] if len(it) > 2 else ""), float(it[-1])
        y = top + i * (bh + gap)
        col = SERIES[i % len(SERIES)]
        dur = 1.2 * v / fastest
        body.append(_lbl(x0 - 28, y + bh / 2 + 4, zh, en, 24, anchor="end", gap=22))
        body.append(f'<line x1="{x0}" y1="{y + bh / 2}" x2="{x1}" y2="{y + bh / 2}" stroke="{C["line"]}" '
                    f'stroke-width="3" stroke-dasharray="4 8"/>')
        body.append(f'<rect x="{x0}" y="{y + 14}" height="{bh - 28}" rx="8" fill="{col}" opacity="0.9" width="0">'
                    f'<animate attributeName="width" from="0" to="{x1 - x0}" dur="{min(dur, 9):.2f}s" '
                    f'begin="0.3s" fill="freeze"/></rect>')
        body.append(f'<text x="{x1 + 16}" y="{y + bh / 2 + 10}" fill="{col}" font-family="{EN}" font-size="34" '
                    f'font-weight="700" opacity="0">{v:g}{_e(spec.get("unit", ""))}'
                    f'<animate attributeName="opacity" from="0" to="1" dur="0.4s" '
                    f'begin="{0.3 + min(dur, 9):.2f}s" fill="freeze"/></text>')
    if spec.get("note"):
        body.append(_lbl(W / 2, top + len(items) * (bh + gap) + 46, spec["note"][0],
                         spec["note"][1] if len(spec["note"]) > 1 else "", 24))
    return _svg("".join(body))


KINDS = {"flow": flow, "fill": fill, "grid": grid, "plot": plot, "stack": stack, "race": race}


def render(spec: dict) -> str:
    kind = spec.get("kind")
    if kind not in KINDS:
        raise SystemExit(f"motion：不认识的 kind «{kind}»，只有 {'、'.join(KINDS)}")
    return KINDS[kind](spec)
