"""示例摇篮式五轴加工中心的三维模型（第 210 轮样板一）：外形按教学用的示意比例，碰撞部件与问渠 CAM 机床文件
EX-5AX-AC 一致（床身、左右支架、立柱、摇篮、回转台、主轴端、主轴头的包络都包住或等于机床文件里的方块和圆柱）。
按运动分组导出 glb（节点名“组__零件”，three.js 会去掉名字里的“/”）：
base（不动）、shell（外壳，可整体变透明）、door_l / door_r（左右推拉门，沿 X 滑开）、
xslide（随 X）、yram（随 X、Y）、head（随 X、Y、Z）、cradle（随 A）、table（随 C）。
坐标与机床文件相同：毫米，Z 向上；glb 里换成米。示例机床，不仿任何品牌外观。

    python vlab/models/cnc5ax.py out.glb
"""
from __future__ import annotations

import sys

import numpy as np
import trimesh
from build123d import Align, Axis, Box, Cylinder, Pos, Rot, fillet

MAT = {   # 名字: (颜色 RGB 0–1, 金属度, 粗糙度, 不透明度)
    "paint": ((0.80, 0.81, 0.80), 0.05, 0.45, 1.0),
    "paint_mid": ((0.42, 0.45, 0.48), 0.15, 0.5, 1.0),
    "label": ((0.93, 0.93, 0.90), 0.0, 0.6, 1.0),
    "paint_dark": ((0.16, 0.17, 0.19), 0.3, 0.45, 1.0),
    "red": ((0.80, 0.08, 0.06), 0.1, 0.4, 1.0),
    "green": ((0.10, 0.65, 0.25), 0.1, 0.4, 1.0),
    "lamp": ((0.95, 0.95, 0.90), 0.0, 0.2, 1.0),
    "accent": ((0.05, 0.30, 0.62), 0.25, 0.35, 1.0),
    "steel": ((0.74, 0.76, 0.79), 0.9, 0.32, 1.0),
    "steel_dark": ((0.35, 0.37, 0.40), 0.8, 0.4, 1.0),
    "rubber": ((0.08, 0.08, 0.09), 0.0, 0.8, 1.0),
    "glass": ((0.62, 0.74, 0.80), 0.0, 0.05, 0.10),
    "screen": ((0.05, 0.10, 0.16), 0.2, 0.2, 1.0),
    "warn": ((0.95, 0.75, 0.10), 0.1, 0.5, 1.0),
    "shell": ((0.86, 0.87, 0.86), 0.05, 0.38, 1.0),        # 外壳浅灰（近 RAL 7035）
    "shell_dark": ((0.20, 0.22, 0.24), 0.2, 0.45, 1.0),    # 外壳深灰（近 RAL 7016）
    "seam": ((0.10, 0.11, 0.12), 0.0, 0.8, 1.0),
    "inox": ((0.70, 0.72, 0.74), 1.0, 0.28, 1.0),          # 内腔不锈钢
    "window": ((0.18, 0.21, 0.23), 0.0, 0.04, 0.38),       # 观察窗（茶色防护玻璃）
    "gasket": ((0.04, 0.04, 0.05), 0.0, 0.7, 1.0),
    "grille": ((0.12, 0.13, 0.14), 0.4, 0.6, 1.0),
}


def box(x0, x1, y0, y1, z0, z1, r=0.0):
    b = Pos((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) * Box(x1 - x0, y1 - y0, z1 - z0)
    if r > 0:
        try:
            b = fillet(b.edges(), r)
        except Exception:
            pass
    return b


def cyl(axis, c, r, h0, h1):
    """axis 方向的圆柱，c 为另外两轴坐标"""
    h = h1 - h0
    if axis == "z":
        return Pos(c[0], c[1], h0) * Cylinder(r, h, align=(Align.CENTER, Align.CENTER, Align.MIN))
    if axis == "x":
        return Pos(h0, c[0], c[1]) * Rot(0, 90, 0) * Cylinder(r, h, align=(Align.CENTER, Align.CENTER, Align.MIN))
    return Pos(c[0], h0, c[1]) * Rot(-90, 0, 0) * Cylinder(r, h, align=(Align.CENTER, Align.CENTER, Align.MIN))


def rbox(x0, x1, y0, y1, z0, z1, rv=0.0, r=0.0):
    """竖边圆角 rv、其余边圆角 r 的方块（钣金件）"""
    b = Pos((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) * Box(x1 - x0, y1 - y0, z1 - z0)
    try:
        if rv > 0:
            b = fillet(b.edges().filter_by(Axis.Z), rv)
        if r > 0:
            b = fillet(b.edges().filter_by(Axis.Z, reverse=True), r)
    except Exception:
        pass
    return b


FLOOR = -900.0    # 地面（机床坐标，毫米）


def shell(add):
    """整机防护：照真机的钣金外壳。前面左右固定板 + 两扇推拉门（带茶色观察窗、密封胶条、竖拉手），
    上部斜檐，下部深色裙边带踢脚凹槽；左侧刀库罩，后部电气柜，右后排屑器和集屑车，冷却水箱，
    右前悬臂操作箱，顶上三色灯；内腔不锈钢斜板。"""
    X0, X1, YF, YB, ZT = -980.0, 980.0, -760.0, 1250.0, 1750.0
    T = 30.0                                     # 板厚（示意）
    # 裙边（深灰，前面踢脚凹进 60）
    sk = rbox(X0, X1, YF, YB, FLOOR, -430, rv=40, r=4)
    sk = sk - box(X0 + 40, X1 - 40, YF - 1, YF + 60, FLOOR - 1, FLOOR + 90)
    add("shell", "skirt", sk, "shell_dark")
    # 两侧整板与后板（浅灰），侧板分缝
    for sgn in (-1, 1):
        xa, xb = (X0, X0 + T) if sgn < 0 else (X1 - T, X1)
        sp = rbox(xa, xb, YF + 40, YB, -430, ZT, r=3)
        for y in (250, 760):
            sp = sp - box(xa - 1 if sgn < 0 else xb - 4, xa + 4 if sgn < 0 else xb + 1, y, y + 4, -430, ZT)
        sp = sp - box(xa - 1 if sgn < 0 else xb - 4, xa + 4 if sgn < 0 else xb + 1, YF, YB, 600, 604)
        if sgn > 0:      # 右侧观察窗
            sp = sp - rbox(xb - 40, xb + 1, -560, 150, 50, 1150, rv=0, r=0)
            add("shell", "side_window", box(xb - 22, xb - 14, -560, 150, 50, 1150), "window")
            add("shell", "side_gasket", box(xb - 4, xb + 3, -570, 160, 40, 1160) - box(xb - 5, xb + 4, -555, 145, 55, 1145), "gasket")
        add("shell", f"side_{'l' if sgn < 0 else 'r'}", sp, "shell")
    add("shell", "back", rbox(X0, X1, YB - T, YB, -430, ZT, r=3), "shell")
    # 前面：左右固定板（外角大圆角）、门洞上面的斜檐、顶板
    for sgn in (-1, 1):
        xa, xb = (X0, -450.0) if sgn < 0 else (450.0, X1)
        fp = rbox(xa, xb, YF, YF + 40, -430, 1380, r=3)
        add("shell", f"front_{'l' if sgn < 0 else 'r'}", fp, "shell")
        add("shell", f"corner_{'l' if sgn < 0 else 'r'}",
            cyl("z", ((X0 + 40) if sgn < 0 else (X1 - 40), YF + 40), 40, -430, ZT), "shell")
    up = box(X0, X1, YF, YF + 260, 1380, ZT)
    up = up - (Pos(0, YF - 40, ZT + 40) * Rot(38, 0, 0) * Box(2400, 300, 400))      # 斜檐
    add("shell", "front_top", up, "shell")
    add("shell", "brand_strip", box(X0 + 40, X1 - 40, YF - 3, YF + 2, 1395, 1405), "accent")
    add("shell", "roof", rbox(X0, X1, YF + 160, YB, ZT - 20, ZT, rv=40, r=3), "shell")
    add("shell", "roof_light_box", rbox(-300, 300, 0, 500, ZT, ZT + 60, rv=20, r=4), "shell_dark")
    add("shell", "door_rail", box(X0 + 40, X1 - 40, YF - 75, YF, 1360, 1395, 3), "shell")
    add("shell", "door_track", box(X0 + 40, X1 - 40, YF - 70, YF, -440, -425, 2), "shell_dark")
    add("shell", "door_sill", box(-450, 450, YF, YF + 120, -440, -420, 3), "inox")
    # 内腔：不锈钢斜板把切屑导到床身中部排屑槽
    for sgn in (-1, 1):
        xo, xi = (X0 + T, -420.0) if sgn < 0 else (X1 - T, 420.0)
        pl = Pos((xo + xi) / 2, 250, -260) * Rot(0, (-1 if sgn < 0 else 1) * -32, 0) * Box(abs(xo - xi) / np.cos(np.radians(32)), 1900, 6)
        add("shell", f"chute_{'l' if sgn < 0 else 'r'}", pl, "inox")
        lx = sorted((xo, xo - 6 * sgn))
        add("shell", f"liner_{'l' if sgn < 0 else 'r'}", box(lx[0], lx[1], YF + 40, 690, -150, 1650), "inox")
    add("shell", "liner_top", box(X0 + T, X1 - T, YF + 260, 690, 1640, 1646), "inox")
    add("shell", "lamp_in", rbox(-250, 250, -350, -300, 1600, 1640, rv=10, r=4), "lamp")
    # 左侧刀库罩（凸出侧面），带检修门和小窗
    mg = rbox(X0 - 230, X0 + 1, 260, 1180, -430, 1560, rv=30, r=4)
    add("shell", "magazine_cover", mg, "shell")
    seam = box(X0 - 232, X0 - 228, 360, 1080, -300, 1450) - box(X0 - 233, X0 - 227, 364, 1076, -296, 1446)
    add("shell", "magazine_door_seam", seam, "seam")
    add("shell", "magazine_window", box(X0 - 236, X0 - 230, 520, 920, 700, 1200), "window")
    add("shell", "magazine_skirt", rbox(X0 - 230, X0 + 1, 260, 1180, FLOOR, -430, rv=30, r=4), "shell_dark")
    # 后部电气柜（带空调散热格栅）
    ec = rbox(-750, 450, YB, YB + 560, FLOOR, 1450, rv=12, r=4)
    ec = ec - box(-160, -156, YB + 559, YB + 561, -800, 1380)
    add("shell", "cabinet", ec, "shell_dark")
    add("shell", "cabinet_ac", rbox(460, 760, YB + 60, YB + 500, -100, 900, rv=10, r=4), "shell")
    add("shell", "cabinet_ac_grille", box(762, 768, YB + 110, YB + 450, 300, 820), "grille")
    for z in (200, 1100):
        for x in (-460, 140):
            add("shell", f"cab_lock_{x}_{z}", cyl("y", (x, z), 14, YB + 560, YB + 580), "steel")
    # 右后排屑器（链板式：水平段进机床，斜段升到集屑车上方）与集屑车、冷却水箱
    add("shell", "coolant_tank", rbox(X1, X1 + 760, 420, 1240, FLOOR, -520, rv=15, r=4), "shell_dark")
    add("shell", "coolant_pump", cyl("z", (X1 + 600, 560), 60, -520, -330), "paint_dark")
    add("shell", "coolant_level", box(X1 + 761, X1 + 766, 480, 560, -820, -600), "window")
    add("shell", "conv_flat", rbox(X1 - 40, X1 + 520, 700, 1060, -520, -320, rv=0, r=6), "shell")
    ang = np.radians(55)
    L = 1150
    cv = Pos(X1 + 520 + L / 2 * np.cos(ang), 880, -420 + L / 2 * np.sin(ang)) * Rot(0, -55, 0) * Box(L, 360, 200)
    add("shell", "conv_incline", cv, "shell")
    hx, hz = X1 + 520 + L * np.cos(ang), -420 + L * np.sin(ang)
    add("shell", "conv_head", rbox(hx - 120, hx + 160, 700, 1060, hz - 140, hz + 120, rv=0, r=10), "shell")
    add("shell", "conv_motor", cyl("y", (hx + 40, hz + 30), 70, 1060, 1260), "paint_dark")
    add("shell", "chip_cart", rbox(hx - 80, hx + 520, 640, 1120, FLOOR + 120, hz - 260, rv=20, r=6), "accent")
    for x in (hx - 20, hx + 460):
        for y in (690, 1070):
            add("shell", f"cart_wheel_{int(x)}_{y}", cyl("y", (x, FLOOR + 60), 60, y - 20, y + 20), "rubber")
    # 右前悬臂操作箱（转臂挂在右前角，箱体在操作者正面偏右）
    add("shell", "arm_pivot", cyl("z", (X1 + 60, YF + 120), 55, 1280, 1420), "shell_dark")
    add("shell", "arm", rbox(X1 + 20, X1 + 330, YF - 30, YF + 160, 1320, 1400, rv=30, r=6), "shell_dark")
    add("shell", "arm_drop", cyl("z", (X1 + 260, YF - 60), 40, 1180, 1340), "shell_dark")
    PX, PY = X1 + 260, YF - 160          # 操作箱中心
    pb = rbox(PX - 300, PX + 300, PY - 60, PY + 60, 300, 1180, rv=0, r=18)
    add("shell", "pendant", pb, "shell_dark")
    add("shell", "pendant_bezel", rbox(PX - 270, PX + 270, PY - 66, PY - 58, 760, 1150, rv=0, r=0), "paint_dark")
    add("shell", "pendant_screen", box(PX - 230, PX + 230, PY - 70, PY - 64, 790, 1120), "screen")
    add("shell", "pendant_keys", box(PX - 270, PX + 270, PY - 66, PY - 58, 520, 745), "steel_dark")
    add("shell", "pendant_mcp", box(PX - 270, PX + 270, PY - 66, PY - 58, 330, 505), "paint_dark")
    for k, x in enumerate((-180, -60, 60)):
        add("shell", f"knob_{k}", cyl("y", (PX + x, 400), 28, PY - 95, PY - 66), "rubber")
    add("shell", "estop_ring", cyl("y", (PX + 200, 420), 38, PY - 80, PY - 66), "warn")
    add("shell", "estop", cyl("y", (PX + 200, 420), 28, PY - 110, PY - 80), "red")
    add("shell", "mpg", cyl("x", (PY, 640), 45, PX + 300, PX + 340), "paint_dark")
    add("shell", "mpg_wheel", cyl("x", (PY, 640), 38, PX + 340, PX + 362), "steel")
    # 顶上三色灯
    for k, m in enumerate(("green", "warn", "red")):
        add("shell", f"tower_light_{k}", cyl("z", (X1 - 120, YF + 200), 32, ZT + 60 + 65 * k, ZT + 120 + 65 * k), m)
    add("shell", "tower_base", cyl("z", (X1 - 120, YF + 200), 26, ZT, ZT + 60), "shell_dark")
    add("shell", "tower_cap", cyl("z", (X1 - 120, YF + 200), 30, ZT + 255, ZT + 265), "shell_dark")
    # 推拉门（每扇 475 宽，开门行程 450，开足时在固定板前面不超出机身，关着时在门洞前面对接；带茶色窗、胶条、竖拉手）
    for side, sgn in (("door_l", -1), ("door_r", 1)):
        xa, xb = (-470.0, 5.0) if sgn < 0 else (-5.0, 470.0)
        d = rbox(xa, xb, YF - 60, YF - 20, -420, 1360, rv=0, r=6)
        wx0, wx1 = (xa + 70, xb - 40) if sgn < 0 else (xa + 40, xb - 70)
        d = d - rbox(wx0, wx1, YF - 61, YF - 19, -80, 1200, rv=0, r=0)
        add(side, "leaf", d, "shell")
        add(side, "window", box(wx0, wx1, YF - 44, YF - 36, -80, 1200), "window")
        add(side, "gasket", box(wx0 - 12, wx1 + 12, YF - 66, YF - 58, -92, 1212) - box(wx0, wx1, YF - 67, YF - 57, -80, 1200), "gasket")
        hx0 = xb - 45 if sgn < 0 else xa + 15
        add(side, "handle", rbox(hx0, hx0 + 30, YF - 110, YF - 70, 150, 950, rv=0, r=12), "steel")
        for z in (180, 920):
            add(side, f"handle_post_{z}", box(hx0 + 5, hx0 + 25, YF - 72, YF - 60, z - 10, z + 10), "steel")


def model() -> dict:
    g: dict[str, list] = {k: [] for k in ("base", "shell", "door_l", "door_r", "xslide", "yram", "head", "cradle", "table")}
    add = lambda grp, name, shp, mat: g[grp].append((name, shp, mat))   # noqa: E731
    # ---- 床身：铸件，前面排屑槽，四角调平脚
    bed = box(-450, 450, -400, 900, -560, -330, 15)
    bed = bed - box(-380, 380, -400, -250, -400, -330)            # 前面排屑槽
    add("base", "bed", bed, "paint_mid")
    add("base", "chip_trough", box(-380, 380, -398, -252, -400, -392), "steel_dark")
    for x in (-410, 410):
        for y in (-360, 860):
            add("base", f"foot_{x}_{y}", cyl("z", (x, y), 35, -900, -860), "steel_dark")
    add("base", "plinth", box(-470, 470, -420, 920, -860, -560, 8), "paint_dark")
    # ---- 摇篮支架（左：轴承座；右：A 轴电机与减速器）
    for s in (-1, 1):
        x0, x1 = (-385, -270) if s < 0 else (270, 385)
        t = box(x0, x1, -150, 150, -330, -100, 10) + cyl("x", (0, -100), 150, x0, x1)
        add("base", f"tower_{'l' if s < 0 else 'r'}", t, "paint_mid")
        c0, c1 = ((x0 - 12), x0) if s < 0 else (x1, x1 + 12)
        add("base", f"bearing_cap_{'l' if s < 0 else 'r'}", cyl("x", (0, -100), 95, c0, c1), "steel")
    add("base", "a_gearbox", cyl("x", (0, -100), 105, 397, 470), "paint_dark")
    add("base", "a_motor", cyl("x", (0, -100), 80, 470, 640), "paint_dark")
    add("base", "a_motor_cap", cyl("x", (0, -100), 70, 640, 655), "steel_dark")
    # ---- 立柱：后面加筋，顶部倒角，前面 X 向导轨
    col = box(-300, 300, 700, 900, -330, 1100, 12)
    for x in (-200, 0, 200):
        col = col + box(x - 18, x + 18, 900, 960, -330, 1000, 4)
    add("base", "column", col, "paint")
    add("base", "column_band", box(-302, 302, 698, 902, -330, 80, 6), "paint_mid")
    add("base", "nameplate", box(-180, 180, 694, 698, 160, 260, 3), "accent")
    add("base", "nameplate_text", box(-150, 40, 692, 694, 195, 225), "label")
    for z in range(150, 1000, 150):
        add("base", f"col_seam_{z}", box(-301, 301, 699, 701, z, z + 3), "paint_mid")
    for z in (990, 1070):
        add("base", f"x_rail_{z}", box(-330, 330, 684, 700, z - 10, z + 10), "steel")
    # ---- 刀库（盘式，立柱左侧）
    add("base", "magazine_disc", cyl("y", (-470, 950), 210, 640, 690), "paint_dark")
    add("base", "magazine_hub", cyl("y", (-470, 950), 70, 620, 640), "steel")
    for k in range(16):
        a = 2 * np.pi * k / 16
        x, z = -470 + 175 * np.cos(a), 950 + 175 * np.sin(a)
        add("base", f"pocket_{k}", cyl("y", (x, z), 24, 600, 640), "steel_dark")
    add("base", "magazine_arm", box(-500, -300, 640, 700, 930, 970, 6), "paint")
    shell(add)
    # 伸缩防护罩（Y 向，滑枕下面）与拖链
    for k in range(6):
        add("base", f"y_cover_{k}", box(-160 + 4 * k, 160 - 4 * k, 300 + 60 * k, 360 + 60 * k, 960 - 4 * k, 1000 - 4 * k), "steel_dark")
    add("base", "cable_chain", box(320, 380, 620, 900, 1120, 1170, 6), "rubber")
    # ---- X 滑座（在立柱导轨上）
    add("xslide", "saddle", box(-230, 230, 610, 684, 940, 1120, 10), "paint")
    add("xslide", "saddle_cover", box(-230, 230, 604, 612, 950, 1110, 4), "paint_dark")
    # ---- Y 滑枕（穿过滑座，前端是 Z 向导轨板）
    add("yram", "ram", box(-140, 140, 250, 860, 1000, 1110, 10), "paint")
    add("yram", "ram_front", box(-170, 170, 250, 300, 560, 1110, 8), "paint")
    for x in (-120, 120):
        add("yram", f"z_rail_{x}", box(x - 12, x + 12, 238, 250, 560, 1110), "steel")
    # ---- 主轴头（随 Z）：主轴箱、电机、主轴端
    head = box(-150, 150, -150, 238, 540, 900, 18)
    add("head", "headstock", head, "paint")
    add("head", "head_bottom", box(-150, 150, -150, 238, 540, 580, 10), "paint_mid")
    for k in range(5):
        add("head", f"z_bellow_{k}", box(-130, 130, 238, 252, 905 + 30 * k, 925 + 30 * k, 3), "rubber")
    add("head", "head_plate", box(-152, 152, -152, -146, 600, 880, 4), "shell")
    add("head", "head_stripe", box(-153, 153, -154, -151, 840, 852), "accent")
    add("head", "spindle_motor", cyl("z", (0, 60), 95, 900, 1040), "paint_dark")
    add("head", "motor_ring", cyl("z", (0, 60), 98, 1000, 1012), "steel")
    for x in (-110, 110):
        add("head", f"coolant_{x}", cyl("z", (x, -120), 6, 420, 560), "steel_dark")
    add("head", "spindle_housing", cyl("z", (0, 0), 92, 500, 545), "steel_dark")
    add("head", "spindle_nose", cyl("z", (0, 0), 70, 400, 500), "steel")
    add("head", "spindle_face", cyl("z", (0, 0), 50, 396, 402), "steel_dark")
    # ---- 摇篮（随 A）：底板 + 两侧耳板 + 枢轴
    cr = box(-250, 250, -200, 200, -160, -60, 10)
    for s in (-1, 1):
        xa, xb = (-270, -250) if s < 0 else (250, 270)
        cr = cr + box(xa, xb, -150, 150, -160, -40, 6)
    add("cradle", "cradle", cr, "paint_mid")
    for s in (-1, 1):
        add("cradle", f"pivot_{s}", cyl("x", (0, -100), 90, (-300 if s < 0 else 270), (-270 if s < 0 else 300)), "steel")
    # ---- 回转台（随 C）：带 T 形槽、中心孔
    t = cyl("z", (0, 0), 160, -60, 0)
    for k in range(4):
        slot = box(-14 / 2, 14 / 2, 20, 158, -12, 0.5)
        t = t - (Rot(0, 0, 90 * k) * slot)
    t = t - cyl("z", (0, 0), 20, -30, 0.5)
    add("table", "table", t, "steel")
    add("table", "table_skirt", cyl("z", (0, 0), 166, -62, -40), "steel_dark")
    return g


def export(path: str, tol: float = 0.4, ang: float = 0.3) -> str:
    scene = trimesh.Scene()
    for grp, parts in model().items():
        for name, shp, mat in parts:
            verts, tris = shp.tessellate(tol, ang)
            v = np.array([[p.X, p.Y, p.Z] for p in verts]) / 1000.0
            m = trimesh.Trimesh(vertices=v, faces=np.array(tris), process=False)
            c, metal, rough, alpha = MAT[mat]
            c = [((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c]   # glTF 颜色是线性值
            m.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(
                name=mat, baseColorFactor=[*c, alpha], metallicFactor=metal, roughnessFactor=rough,
                alphaMode="BLEND" if alpha < 1 else "OPAQUE", doubleSided=alpha < 1))
            scene.add_geometry(m, node_name=f"{grp}__{name}", geom_name=f"{grp}__{name}")
    scene.export(path)
    return path


if __name__ == "__main__":
    print(export(sys.argv[1] if len(sys.argv) > 1 else "wq-5ax.glb"))
