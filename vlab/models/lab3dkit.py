"""真实实验室的通用层（第 220 轮）：材质、实验台、导出，以及几项实验共用的仪器（通用仪器库）。

仪器外观照常见教学仪器（讲义与说明书的部件清单），尺寸取常见量级（示例值），不仿任何品牌、不带商标。刻度、数字、
读数面由页面画贴图（模型里只留面，面所在的零件名以 face / lcd / dial 结尾）。

坐标：毫米，Z 向上，地面 z = 0；仪器函数的 (x, y, z0) 是仪器在台面上的落点，仪器正面朝 −y（学生站在 −y 一侧）。
分组：节点名“组__零件”；会动的部分单独成组（组名在函数说明里写明），页面按组做动作。glb 里换成米。
"""
from __future__ import annotations

import math

import numpy as np
import trimesh
from build123d import Box, Pos, Rot, Sphere, Torus
from cnc5ax import box, cyl, rbox

MAT = {   # 名字: (颜色 RGB 0–1, 金属度, 粗糙度, 不透明度)
    "bench": ((0.20, 0.21, 0.22), 0.0, 0.55, 1.0),
    "bench_edge": ((0.62, 0.63, 0.64), 0.6, 0.35, 1.0),
    "leg": ((0.82, 0.83, 0.84), 0.1, 0.45, 1.0),
    "cast": ((0.16, 0.30, 0.42), 0.2, 0.45, 1.0),
    "cast_grey": ((0.45, 0.47, 0.49), 0.3, 0.5, 1.0),
    "chrome": ((0.86, 0.87, 0.89), 1.0, 0.12, 1.0),
    "steel": ((0.72, 0.74, 0.77), 0.9, 0.3, 1.0),
    "steel_satin": ((0.80, 0.81, 0.82), 0.85, 0.38, 1.0),   # 卡尺、千分尺的亚光面（刻线页面画）
    "steel_dark": ((0.34, 0.36, 0.39), 0.8, 0.4, 1.0),
    "brass": ((0.80, 0.62, 0.30), 0.9, 0.3, 1.0),
    "copper": ((0.78, 0.45, 0.28), 0.95, 0.3, 1.0),
    "black": ((0.07, 0.07, 0.08), 0.1, 0.5, 1.0),
    "rubber": ((0.10, 0.10, 0.11), 0.0, 0.85, 1.0),
    "alu": ((0.80, 0.82, 0.85), 0.9, 0.28, 1.0),
    "alu_anod": ((0.62, 0.66, 0.70), 0.7, 0.35, 1.0),
    "mirror": ((0.95, 0.96, 0.97), 1.0, 0.02, 1.0),
    "glass": ((0.80, 0.88, 0.90), 0.0, 0.05, 0.30),
    "glass_cyl": ((0.86, 0.92, 0.94), 0.0, 0.04, 0.22),    # 量筒、烧杯
    "oil": ((0.86, 0.66, 0.18), 0.0, 0.1, 0.55),             # 蓖麻油
    "water": ((0.55, 0.72, 0.85), 0.0, 0.05, 0.35),
    "plexi": ((0.92, 0.95, 0.96), 0.0, 0.08, 0.35),
    "iron": ((0.22, 0.23, 0.24), 0.6, 0.55, 1.0),
    "wood": ((0.66, 0.48, 0.30), 0.0, 0.6, 1.0),
    "ivory": ((0.95, 0.94, 0.88), 0.0, 0.5, 1.0),
    "paper": ((0.97, 0.97, 0.95), 0.0, 0.8, 1.0),
    "case": ((0.90, 0.55, 0.10), 0.1, 0.45, 1.0),
    "panel": ((0.86, 0.87, 0.86), 0.05, 0.4, 1.0),
    "panel_blue": ((0.22, 0.36, 0.52), 0.15, 0.45, 1.0),
    "panel_dark": ((0.18, 0.19, 0.21), 0.2, 0.45, 1.0),
    "white_plastic": ((0.93, 0.93, 0.92), 0.0, 0.45, 1.0),
    "lcd": ((0.04, 0.06, 0.05), 0.2, 0.2, 1.0),
    "screen": ((0.03, 0.05, 0.08), 0.3, 0.15, 1.0),
    "lens": ((0.06, 0.09, 0.14), 0.6, 0.05, 1.0),
    "red": ((0.78, 0.10, 0.08), 0.1, 0.4, 1.0),
    "green": ((0.10, 0.55, 0.25), 0.1, 0.4, 1.0),
    "yellow": ((0.92, 0.75, 0.10), 0.1, 0.4, 1.0),
    "rubber_red": ((0.70, 0.12, 0.10), 0.0, 0.7, 1.0),
    "string": ((0.75, 0.77, 0.80), 0.9, 0.35, 1.0),
    "felt": ((0.15, 0.32, 0.22), 0.0, 0.9, 1.0),
}

TOP = 760.0   # 台面高


def knurl(add, grp, name, c, r, z0, z1, mat="black", n=18, axis="z"):
    """滚花旋钮：圆柱 + 一圈浅槽。axis 为旋钮轴向；c 为另外两轴坐标"""
    add(grp, name, cyl(axis, c, r, z0, z1), mat)
    for k in range(n):
        a = 2 * math.pi * k / n
        u, v = c[0] + r * math.cos(a), c[1] + r * math.sin(a)
        m = (z0 + z1) / 2
        if axis == "z":
            add(grp, f"{name}_k{k}", Pos(u, v, m) * Rot(0, 0, math.degrees(a)) * Box(1.2, 1.6, (z1 - z0) * 0.8), mat)
        elif axis == "x":
            add(grp, f"{name}_k{k}", Pos(m, u, v) * Rot(math.degrees(a), 0, 0) * Box((z1 - z0) * 0.8, 1.2, 1.6), mat)
        else:
            add(grp, f"{name}_k{k}", Pos(u, m, v) * Rot(0, -math.degrees(a), 0) * Box(1.2, (z1 - z0) * 0.8, 1.6), mat)


def bench(add, grp, cx, cy, w, d):
    """一张实验台：理化板台面、铝封边、四条腿和横撑"""
    add(grp, "top", box(cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, TOP - 25, TOP), "bench")
    add(grp, "edge", box(cx - w / 2 - 3, cx + w / 2 + 3, cy - d / 2 - 3, cy + d / 2 + 3, TOP - 28, TOP - 22), "bench_edge")
    for sx in (-1, 1):
        for sy in (-1, 1):
            add(grp, f"leg{sx}{sy}", box(cx + sx * (w / 2 - 40) - 20, cx + sx * (w / 2 - 40) + 20,
                                          cy + sy * (d / 2 - 40) - 20, cy + sy * (d / 2 - 40) + 20, 0, TOP - 28), "leg")
    add(grp, "rail", box(cx - w / 2 + 40, cx + w / 2 - 40, cy + d / 2 - 60, cy + d / 2 - 20, 120, 150), "leg")


# ---------------------------------------------------------------- 通用仪器库

def caliper(add, p, x, y, z0):
    """游标卡尺（150 mm，0.02 mm）平放在台上，尺身沿 +x。组：p 尺身；p_slide 尺框（游标、活动量爪、深度尺跟着走）。
    主尺刻线面 p__face，游标刻线面 p_slide__vface。外量爪在 −y 一侧，内量爪在 +y 一侧。"""
    t = 3.5
    add(p, "beam", box(x, x + 230, y - 8, y + 8, z0 + 4, z0 + 4 + t), "steel_satin")
    add(p, "face", box(x + 18, x + 225, y - 7, y + 3, z0 + 4 + t, z0 + 4.2 + t), "steel_satin")
    add(p, "jaw_out", box(x, x + 12, y - 48, y - 8, z0 + 4, z0 + 4 + t), "steel_satin")       # 外量爪（固定）
    add(p, "jaw_in", box(x + 4, x + 12, y + 8, y + 24, z0 + 4, z0 + 4 + t), "steel_satin")     # 内量爪（固定）
    s = p + "_slide"
    add(s, "frame", box(x + 12, x + 62, y - 10, y + 10, z0 + 2, z0 + 10), "steel_satin")
    add(s, "vface", box(x + 14, x + 60, y - 10.5, y - 3, z0 + 10, z0 + 10.2), "steel_satin")
    add(s, "jaw_out", box(x + 12, x + 24, y - 48, y - 10, z0 + 4, z0 + 4 + t), "steel_satin")
    add(s, "jaw_in", box(x + 12, x + 20, y + 10, y + 24, z0 + 4, z0 + 4 + t), "steel_satin")
    add(s, "lock", cyl("z", (x + 40, y + 6), 3.2, z0 + 10, z0 + 15), "steel_dark")
    add(s, "thumb", cyl("y", (x + 50, z0 + 3), 5, y - 13, y - 10), "steel_dark")
    add(s, "depth", box(x + 62, x + 232, y - 1, y + 1, z0 + 4.5, z0 + 6), "steel")


def micrometer(add, p, x, y, z0):
    """外径千分尺（0–25 mm，0.01 mm），U 形弓架平放，测轴沿 +x，测砧面在 x + 4（同第 219 轮 J1-4 的千分尺）。
    组：p 弓架（固定套管 p__sleeve 画主尺刻线）；p_thimble 微分筒（含棘轮、测微螺杆，沿 +x 随读数移出）。"""
    from build123d import BuildPart, BuildSketch, Circle, Locations, Mode, Rectangle, extrude
    zc = z0 + 9.6
    cx, cy = x + 17, y - 10
    with BuildPart() as bp:
        with BuildSketch():
            with Locations((cx, cy)):
                Circle(30)
                Circle(20, mode=Mode.SUBTRACT)
                with Locations((0, 20)):
                    Rectangle(80, 40, mode=Mode.SUBTRACT)
            with Locations((x - 8, (cy + y + 6) / 2)):
                Rectangle(10, y + 6 - cy)
            with Locations((x + 42, (cy + y + 6) / 2)):
                Rectangle(10, y + 6 - cy)
        extrude(amount=8)
    add(p, "bow", Pos(0, 0, zc - 4) * bp.part, "panel_dark")
    with BuildPart() as pp:
        with BuildSketch():
            with Locations((cx, cy)):
                Circle(28.5)
                Circle(21.5, mode=Mode.SUBTRACT)
                with Locations((0, 14)):
                    Rectangle(80, 40, mode=Mode.SUBTRACT)
        extrude(amount=1.2)
    add(p, "pad", Pos(0, 0, zc + 4) * pp.part, "red")
    add(p, "anvil", cyl("x", (y, zc), 3.2, x - 3, x + 4), "steel")
    add(p, "sleeve", cyl("x", (y, zc), 6.4, x + 47, x + 82), "chrome")
    add(p, "lock", cyl("z", (x + 42, y + 4), 3.5, zc + 4, zc + 10), "steel_dark")
    add(p + "_thimble", "spindle", cyl("x", (y, zc), 3.2, x + 4, x + 60), "steel")
    add(p + "_thimble", "thimble", cyl("x", (y, zc), 9.5, x + 49, x + 81), "chrome")
    add(p + "_thimble", "ratchet", cyl("x", (y, zc), 6.0, x + 81, x + 97), "steel_dark")


def reading_microscope(add, p, x, y, z0):
    """读数显微镜（测量范围 0–50 mm，0.01 mm）：底座、立柱、横臂、竖直镜筒（目镜在上）。组：p 机身；p_focus 调焦手轮；
    p_drum 测微鼓轮（转动它，镜筒沿 x 走，读主尺 p__scale 与鼓轮刻度 p_drum__dial）；p_carriage 镜筒与滑台（随鼓轮走）；
    p_stage 载物台玻璃。"""
    add(p, "base", rbox(x - 90, x + 90, y - 70, y + 70, z0, z0 + 24, rv=14, r=3), "cast")
    add(p, "column", cyl("z", (x, y + 50), 14, z0 + 24, z0 + 260), "chrome")
    add(p, "rail", box(x - 85, x + 85, y + 20, y + 44, z0 + 200, z0 + 226), "cast")
    add(p, "scale", box(x - 60, x + 60, y + 19, y + 20, z0 + 206, z0 + 220), "ivory")
    add(p + "_stage", "glass", box(x - 60, x + 60, y - 50, y + 30, z0 + 24, z0 + 30), "glass")
    add(p + "_stage", "clip1", box(x - 50, x - 30, y - 45, y - 38, z0 + 30, z0 + 32), "steel")
    add(p + "_stage", "clip2", box(x + 30, x + 50, y - 45, y - 38, z0 + 30, z0 + 32), "steel")
    c = p + "_carriage"
    add(c, "slide", box(x - 22, x + 22, y + 8, y + 22, z0 + 196, z0 + 230), "cast")
    add(c, "arm", box(x - 12, x + 12, y - 10, y + 10, z0 + 150, z0 + 230), "cast")
    add(c, "tube", cyl("z", (x, y - 20), 11, z0 + 90, z0 + 250), "black")
    add(c, "objective", cyl("z", (x, y - 20), 7, z0 + 70, z0 + 90), "steel")
    add(c, "eyepiece", cyl("z", (x, y - 20), 13, z0 + 250, z0 + 272), "black")
    add(c, "eye_lens", cyl("z", (x, y - 20), 9, z0 + 272, z0 + 273), "lens")
    knurl(add, p + "_focus", "wheel", (y - 20, z0 + 160), 16, x + 12, x + 24, axis="x")
    knurl(add, p + "_drum", "wheel", (y + 32, z0 + 213), 20, x + 86, x + 104, mat="chrome", n=24, axis="x")
    add(p + "_drum", "dial", cyl("x", (y + 32, z0 + 213), 20.2, x + 86, x + 96), "ivory")


def ebalance(add, p, x, y, z0, lcd_w=60):
    """电子天平（0.01 g）：白色机身、圆秤盘、后部水准泡、前面板数码窗（p_lcd__window）、去皮键（p_tare）、开关键（p_on），
    四个调平脚（p_feet）。"""
    add(p, "body", rbox(x - 95, x + 95, y - 120, y + 110, z0 + 6, z0 + 62, rv=14, r=6), "white_plastic")
    add(p, "slope", box(x - 90, x + 90, y - 124, y - 96, z0 + 10, z0 + 40), "panel_dark")
    add(p, "pan_post", cyl("z", (x, y + 5), 10, z0 + 62, z0 + 70), "steel")
    add(p, "pan", cyl("z", (x, y + 5), 60, z0 + 70, z0 + 73), "steel_satin")
    add(p, "bubble_cup", cyl("z", (x + 70, y + 90), 9, z0 + 62, z0 + 66), "steel")
    add(p + "_lcd", "window", box(x - lcd_w / 2 - 10, x + lcd_w / 2 - 10, y - 125, y - 124, z0 + 18, z0 + 34), "lcd")
    add(p + "_tare", "key", box(x + 45, x + 70, y - 127, y - 124, z0 + 18, z0 + 32), "green")
    add(p + "_on", "key", box(x + 74, x + 86, y - 127, y - 124, z0 + 18, z0 + 32), "red")
    for k, (dx, dy) in enumerate(((-80, -100), (80, -100), (-80, 95), (80, 95))):
        add(p + "_feet", f"f{k}", cyl("z", (x + dx, y + dy), 7, z0, z0 + 6), "black")


def phys_balance(add, p, x, y, z0):
    """物理天平（感量 0.02 g，最大称量 500 g）：底座、两个调平螺丝（p_screw1、p_screw2）、水准泡（p__bubble）、立柱、
    横梁（p_beam：梁、中刀口、两端平衡螺母 nutL / nutR、长指针；绕中刀口转）、游码（p_rider，沿右臂滑 0–1 g，跟着横梁转）、
    两个秤盘（p_panL、p_panR：吊架 + 盘，随横梁升降）、指针标尺（p__scale，页面画 ±10 格）、止动旋钮（p_arrest）。
    梁的转轴：(x, y, z0 + 330) 沿 y。"""
    zb = z0 + 330
    add(p, "base", rbox(x - 160, x + 160, y - 70, y + 70, z0 + 14, z0 + 40, rv=16, r=3), "cast")
    add(p, "bubble", cyl("z", (x + 110, y + 30), 9, z0 + 40, z0 + 44), "steel")
    add(p, "bubble_glass", cyl("z", (x + 110, y + 30), 7.5, z0 + 44, z0 + 45), "glass")
    add(p, "column", cyl("z", (x, y), 13, z0 + 40, zb - 12), "chrome")
    add(p, "head", box(x - 18, x + 18, y - 14, y + 14, zb - 20, zb - 6), "cast")
    add(p, "scale", box(x - 40, x + 40, y - 16, y - 15, z0 + 60, z0 + 82), "ivory")
    add(p, "scale_bar", box(x - 44, x + 44, y - 15, y - 10, z0 + 56, z0 + 86), "cast")
    for k, sx in ((1, -1), (2, 1)):
        g = f"{p}_screw{k}"
        add(g, "pad", cyl("z", (x + sx * 135, y - 45), 11, z0, z0 + 3), "rubber")
        add(g, "rod", cyl("z", (x + sx * 135, y - 45), 3.5, z0 + 3, z0 + 22), "steel")
        knurl(add, g, "wheel", (x + sx * 135, y - 45), 9, z0 + 6, z0 + 13)
    add(p, "foot_back", cyl("z", (x, y + 50), 9, z0, z0 + 14), "rubber")
    add(p + "_arrest", "knob", cyl("y", (x, z0 + 27), 11, y - 86, y - 70), "black")
    add(p + "_arrest", "mark", box(x - 1, x + 1, y - 87, y - 86, z0 + 30, z0 + 37), "ivory")
    bm = p + "_beam"
    add(bm, "beam", box(x - 165, x + 165, y - 4, y + 4, zb - 5, zb + 5), "steel_satin")
    add(bm, "knife", Pos(x, y, zb - 6) * Rot(0, 45, 0) * Box(6, 20, 6), "steel_dark")
    add(bm, "pointer", box(x - 1.2, x + 1.2, y - 12, y - 10, z0 + 62, zb), "black")
    add(bm, "tip", box(x - 0.8, x + 0.8, y - 13, y - 12, z0 + 62, z0 + 84), "red")
    add(bm, "nutL", cyl("x", (y, zb), 6, x - 185, x - 165), "brass")
    add(bm, "nutR", cyl("x", (y, zb), 6, x + 165, x + 185), "brass")
    add(bm, "rider_scale", box(x + 20, x + 150, y - 5, y - 4, zb - 3, zb + 3), "ivory")
    add(p + "_rider", "rider", box(x + 18, x + 24, y - 7, y + 7, zb + 5, zb + 11), "steel")
    for side, sx in (("L", -1), ("R", 1)):
        g = f"{p}_pan{side}"
        px = x + sx * 150
        add(g, "hook", box(px - 10, px + 10, y - 3, y + 3, zb - 14, zb - 6), "steel")
        for q in (-1, 1):
            add(g, f"wire{q}", box(px + q * 45 - 1, px + q * 45 + 1, y - 1, y + 1, z0 + 118, zb - 14), "steel")
        add(g, "bar", box(px - 46, px + 46, y - 2, y + 2, zb - 16, zb - 12), "steel")
        add(g, "pan", cyl("z", (px, y), 55, z0 + 112, z0 + 116), "steel_satin")
        add(g, "rim", cyl("z", (px, y), 56, z0 + 116, z0 + 119) - cyl("z", (px, y), 53, z0 + 115, z0 + 120), "steel_satin")


def weight_box(add, p, x, y, z0, grams=(100, 50, 20, 20, 10, 5, 2, 2, 1)):
    """砝码盒：木盒、红绒衬、掀开的盒盖，一套砝码（p_w0…，组名按 grams 顺序）和一把镊子（p_tw）。"""
    add(p, "box", rbox(x - 110, x + 110, y - 60, y + 60, z0, z0 + 40, rv=6, r=2), "wood")
    add(p, "felt", box(x - 104, x + 104, y - 54, y + 54, z0 + 39, z0 + 40.5), "rubber_red")
    add(p, "lid", box(x - 110, x + 110, y + 60, y + 66, z0 + 40, z0 + 150), "wood")
    for k, gm in enumerate(grams):
        r = 6 + 4.5 * (gm ** (1 / 3))
        h = r * 1.6
        cx = x - 88 + (k % 5) * 44
        cy = y - 24 + (k // 5) * 48
        g = f"{p}_w{k}"
        add(g, "body", cyl("z", (cx, cy), r * 0.9, z0 + 40, z0 + 40 + h), "brass")
        add(g, "neck", cyl("z", (cx, cy), r * 0.35, z0 + 40 + h, z0 + 46 + h), "brass")
        add(g, "knob", Pos(cx, cy, z0 + 48 + h) * Sphere(r * 0.45), "brass")
    tweezers(add, p + "_tw", x - 100, y - 80, z0)


def photogate(add, p, x, y, z0, axis="x", gap=30, h=80):
    """光电门：U 形黑色门体（两臂夹着被测物通过的缝，缝宽 gap），臂上红色发射头、接收头，底座与一根线。
    axis：被测物运动方向（门体横跨它）。组：p。"""
    if axis == "x":
        add(p, "foot", box(x - 14, x + 14, y - gap / 2 - 22, y + gap / 2 + 22, z0, z0 + 10), "black")
        for s in (-1, 1):
            add(p, f"arm{s}", box(x - 10, x + 10, y + s * (gap / 2 + 2) - (0 if s > 0 else 12), y + s * (gap / 2 + 2) + (12 if s > 0 else 0), z0 + 10, z0 + h), "black")
            add(p, f"eye{s}", cyl("y", (x, z0 + h - 18), 3, y + s * (gap / 2) - (2 if s > 0 else 0), y + s * (gap / 2) + (0 if s > 0 else 2)), "red")
    else:
        add(p, "foot", box(x - gap / 2 - 22, x + gap / 2 + 22, y - 14, y + 14, z0, z0 + 10), "black")
        for s in (-1, 1):
            add(p, f"arm{s}", box(x + s * (gap / 2 + 2) - (0 if s > 0 else 12), x + s * (gap / 2 + 2) + (12 if s > 0 else 0), y - 10, y + 10, z0 + 10, z0 + h), "black")
            add(p, f"eye{s}", cyl("x", (y, z0 + h - 18), 3, x + s * (gap / 2) - (2 if s > 0 else 0), x + s * (gap / 2) + (0 if s > 0 else 2)), "red")


def box_instrument(add, p, x, y, z0, w, d, h, lcd=(0.15, 0.55, 0.55, 0.85), keys=3, knob=True, body="panel", posts=2):
    """台式仪器的机壳：前面板、数码窗（p_lcd__window，lcd=(左, 下, 右, 上) 按面板宽高比例）、按键（p_key0…）、
    一个旋钮（p_knob）、接线柱或 BNC 口、电源开关（p_power）。"""
    add(p, "case", rbox(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z0 + 4, z0 + h, rv=6, r=3), body)
    add(p, "front", box(x - w / 2 + 4, x + w / 2 - 4, y - d / 2 - 2, y - d / 2, z0 + 8, z0 + h - 4), "panel_dark")
    for sx in (-1, 1):
        add(p, f"foot{sx}", box(x + sx * (w / 2 - 20) - 10, x + sx * (w / 2 - 20) + 10, y - d / 2 + 10, y - d / 2 + 30, z0, z0 + 4), "rubber")
    l, b, r, t = lcd
    add(p + "_lcd", "window", box(x - w / 2 + w * l, x - w / 2 + w * r, y - d / 2 - 3, y - d / 2 - 2, z0 + h * b, z0 + h * t), "lcd")
    for k in range(keys):
        kx = x - w / 2 + w * (0.62 + 0.1 * k)
        add(f"{p}_key{k}", "key", box(kx - 9, kx + 9, y - d / 2 - 6, y - d / 2 - 2, z0 + h * 0.62, z0 + h * 0.62 + 12), "panel")
    if knob:
        add(p + "_knob", "knob", cyl("y", (x + w / 2 - 34, z0 + h * 0.34), 13, y - d / 2 - 16, y - d / 2 - 2), "black")
        add(p + "_knob", "mark", box(x + w / 2 - 35, x + w / 2 - 33, y - d / 2 - 17, y - d / 2 - 16, z0 + h * 0.34 + 4, z0 + h * 0.34 + 12), "ivory")
    add(p + "_power", "switch", box(x - w / 2 + 14, x - w / 2 + 30, y - d / 2 - 8, y - d / 2 - 2, z0 + 14, z0 + 28), "red")
    for k in range(posts):
        px = x - w / 2 + w * (0.42 + 0.1 * k)
        add(p, f"post{k}", cyl("y", (px, z0 + h * 0.26), 5, y - d / 2 - 12, y - d / 2 - 2), "red" if k % 2 == 0 else "black")


def digital_timer(add, p, x, y, z0):
    """数字毫秒计 / 光电计时器：机壳、数码窗、功能键、复位键、两路光电门插口。"""
    box_instrument(add, p, x, y, z0, 200, 160, 90, lcd=(0.08, 0.5, 0.58, 0.86), keys=3, knob=False, posts=0)
    for k in range(2):
        add(p, f"jack{k}", cyl("y", (x - 30 + k * 40, z0 + 26), 6, y - 83, y - 80), "steel")


def stopwatch(add, p, x, y, z0):
    """机械秒表：圆壳（竖放在小支架上，表盘朝 −y）、表盘 p__dial、表冠按钮 p_crown。"""
    add(p, "stand", box(x - 20, x + 20, y - 10, y + 25, z0, z0 + 6), "black")
    add(p, "case", cyl("y", (x, z0 + 36), 28, y - 6, y + 8), "chrome")
    add(p, "dial", cyl("y", (x, z0 + 36), 25, y - 7, y - 6), "ivory")
    add(p, "glass", cyl("y", (x, z0 + 36), 25.5, y - 9, y - 7), "glass")
    add(p + "_crown", "stem", cyl("z", (x, y + 1), 3, z0 + 64, z0 + 72), "chrome")
    add(p + "_crown", "button", cyl("z", (x, y + 1), 5, z0 + 72, z0 + 78), "chrome")


def thermometer(add, p, x, y, z_bot, length=300, axis="z"):
    """玻璃温度计（0–100 ℃，0.1 ℃ 分度）：玻璃管、乳白色刻度板 p__face、红色液柱 p_col（页面按温度伸缩）、下端液泡。
    默认竖直，z_bot 是液泡底。"""
    add(p, "bulb", cyl("z", (x, y), 3.5, z_bot, z_bot + 14), "red")
    add(p, "tube", cyl("z", (x, y), 4, z_bot + 14, z_bot + length), "glass")
    add(p, "face", box(x - 3, x + 3, y + 1, y + 2, z_bot + 20, z_bot + length - 8), "ivory")
    add(p + "_col", "col", cyl("z", (x, y - 1.5), 0.8, z_bot + 14, z_bot + length * 0.5), "red")


def dvm(add, p, x, y, z0):
    """数字电压表 / 温度表：小机壳、数码窗、量程旋钮、两个接线柱。"""
    box_instrument(add, p, x, y, z0, 180, 150, 85, lcd=(0.1, 0.55, 0.62, 0.85), keys=1, knob=True, posts=2)


def signal_generator(add, p, x, y, z0):
    """音频信号源：频率数码窗、频段键、频率细调旋钮、幅度旋钮、输出接线柱。"""
    box_instrument(add, p, x, y, z0, 260, 200, 110, lcd=(0.08, 0.55, 0.55, 0.86), keys=3, knob=True, posts=2)
    add(p + "_amp", "knob", cyl("y", (x + 60, z0 + 38), 10, y - 116, y - 100), "black")


def oscilloscope(add, p, x, y, z0):
    """双踪示波器：机壳、屏幕 p_screen__face（页面画波形与方格）、一排旋钮（p_k0…p_k5）、两路 BNC 口。"""
    w, d, h = 360, 300, 190
    add(p, "case", rbox(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z0 + 6, z0 + h, rv=8, r=4), "panel_blue")
    add(p, "front", box(x - w / 2 + 5, x + w / 2 - 5, y - d / 2 - 2, y - d / 2, z0 + 10, z0 + h - 5), "panel_dark")
    add(p + "_screen", "face", box(x - w / 2 + 16, x - w / 2 + 196, y - d / 2 - 3, y - d / 2 - 2, z0 + 40, z0 + 175), "screen")
    add(p + "_screen", "bezel", box(x - w / 2 + 12, x - w / 2 + 200, y - d / 2 - 2.5, y - d / 2 - 2, z0 + 36, z0 + 179), "black")
    for k in range(6):
        kx, kz = x - w / 2 + 225 + (k % 3) * 44, z0 + 150 - (k // 3) * 46
        add(f"{p}_k{k}", "knob", cyl("y", (kx, kz), 11, y - d / 2 - 14, y - d / 2 - 2), "black")
        add(f"{p}_k{k}", "mark", box(kx - 1, kx + 1, y - d / 2 - 15, y - d / 2 - 14, kz + 4, kz + 10), "ivory")
    for k in range(2):
        add(p, f"bnc{k}", cyl("y", (x - w / 2 + 240 + k * 60, z0 + 40), 7, y - d / 2 - 14, y - d / 2 - 2), "chrome")
    add(p + "_power", "switch", box(x + w / 2 - 40, x + w / 2 - 22, y - d / 2 - 8, y - d / 2 - 2, z0 + 20, z0 + 34), "red")
    for sx in (-1, 1):
        add(p, f"foot{sx}", box(x + sx * (w / 2 - 30) - 14, x + sx * (w / 2 - 30) + 14, y - d / 2 + 14, y - d / 2 + 40, z0, z0 + 6), "rubber")


def tape(add, p, x, y, z0):
    """钢卷尺（3 m）：圆角方壳、出尺口、制动按钮、挂钩；拉出的尺带页面画刻度。"""
    add(p, "case", rbox(x - 34, x + 34, y - 17, y + 17, z0, z0 + 66, rv=10, r=6), "case")
    add(p, "band", box(x - 35, x + 35, y - 18, y + 18, z0 + 20, z0 + 46), "black")
    add(p, "lock", box(x - 8, x + 8, y - 5, y + 5, z0 + 66, z0 + 71), "red")
    add(p, "blade", box(x + 34, x + 134, y - 7, y + 7, z0 + 1, z0 + 2), "ivory")
    add(p, "hook", box(x + 134, x + 136, y - 8, y + 8, z0 + 1, z0 + 9), "steel")


def rule(add, p, x, y, z0, length=300):
    """钢直尺，沿 +x 放，刻线面页面画。"""
    add(p, "blade", box(x, x + length, y - 12.5, y + 12.5, z0, z0 + 1.2), "steel_satin")


def tweezers(add, p, x, y, z0):
    """镊子。"""
    for s in (-1, 1):
        add(p, f"leg{s}", Pos(x + 55, y + s * 3, z0 + 2) * Rot(0, 0, s * 2.5) * Box(120, 3, 1.5), "steel")


def ball(add, p, x, y, z0, r, mat="chrome"):
    add(p, "ball", Pos(x, y, z0 + r) * Sphere(r), mat)


def ring(add, p, x, y, z0, r_in, r_out, h, mat="brass"):
    add(p, "ring", cyl("z", (x, y), r_out, z0, z0 + h) - cyl("z", (x, y), r_in, z0 - 1, z0 + h + 1), mat)


def torus(add, p, name, x, y, z, R, r, mat):
    add(p, name, Pos(x, y, z) * Torus(R, r), mat)


# ---------------------------------------------------------------- 导出

def export(parts: dict, path: str, tol: float = 0.2, ang: float = 0.2) -> str:
    scene = trimesh.Scene()
    for grp, items in parts.items():
        for name, shp, mat in items:
            try:
                verts, tris = shp.tessellate(tol, ang)
            except Exception:
                continue
            if not tris:
                continue
            v = np.array([[q.X, q.Y, q.Z] for q in verts]) / 1000.0
            m = trimesh.Trimesh(vertices=v, faces=np.array(tris), process=False)
            c, metal, rough, alpha = MAT[mat]
            c = [((u + 0.055) / 1.055) ** 2.4 if u > 0.04045 else u / 12.92 for u in c]
            m.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(
                name=mat, baseColorFactor=[*c, alpha], metallicFactor=metal, roughnessFactor=rough,
                alphaMode="BLEND" if alpha < 1 else "OPAQUE", doubleSided=alpha < 1))
            scene.add_geometry(m, node_name=f"{grp}__{name}", geom_name=f"{grp}__{name}")
    scene.export(path)
    return path


def collector():
    parts: dict[str, list] = {}

    def add(grp, name, shp, mat):
        parts.setdefault(grp, []).append((name, shp, mat))
    return parts, add
