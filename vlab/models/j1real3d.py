"""J1 力学热学其余八项的三维实验室模型（第 220 轮，照第 219 轮 J1-4 样板）。

部件照高校讲义与仪器说明书（来源见 docs/调研/虚拟实验对标_实物仪器与动手操作_2027-01-02.md 第 2 节），尺寸取常见
教学仪器量级（示例值），外观是问渠自己的，不仿品牌、不带商标。共用仪器来自 lab3dkit（通用仪器库）。

坐标：毫米，Z 向上，地面 z = 0，主实验台台面中心 (0, 0, 760)，学生站在 −y 一侧。会动的部分单独成组（见各函数说明）。

    python vlab/models/j1real3d.py J1-2 out.glb     # 一项
    python vlab/models/j1real3d.py all               # 八项都出到 vlab/models/j1_<n>3d.glb
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

from build123d import Box, Pos, Rot, Sphere
from cnc5ax import box, cyl, rbox
import lab3dkit as K
from lab3dkit import TOP, knurl

Z = TOP


def level_screw(add, grp, x, y, z0, h=30, r=9):
    """调平螺丝：螺杆 + 滚花手轮 + 垫脚"""
    add(grp, "pad", cyl("z", (x, y), r + 3, z0, z0 + 3), "rubber")
    add(grp, "rod", cyl("z", (x, y), 3.5, z0 + 3, z0 + h + 10), "steel")
    knurl(add, grp, "wheel", (x, y), r, z0 + 8, z0 + 16)


# ---------------------------------------------------------------- J1-1 长度与质量
def j1_1(add):
    """组：cal/cal_slide（游标卡尺）、mic/mic_thimble（千分尺）、rm…（读数显微镜）、eb…（电子天平）、bal…（物理天平）、
    wbox…（砝码盒与砝码 wbox_w0…w8、镊子）、paper（称量纸）、
    tube（空心铜管）、rod（实心钢柱）、sball（小钢球）、wire（细铜丝，放显微镜载物台上）、mat（绒布垫）"""
    K.bench(add, "bench", 0, 0, 1300, 700)
    add("mat", "felt", box(-520, -60, -300, -80, Z, Z + 2), "felt")
    K.caliper(add, "cal", -500, -250, Z + 2)
    K.micrometer(add, "mic", -200, -160, Z + 2)
    K.reading_microscope(add, "rm", 120, 110, Z)
    K.ebalance(add, "eb", 430, 80, Z)
    K.ring(add, "tube", -430, -130, Z + 2, 10, 15, 40, "brass")
    add("rod", "rod", cyl("z", (-360, -130), 8, Z + 2, Z + 52), "steel")
    K.ball(add, "sball", -300, -120, Z + 2, 5)
    add("wire", "wire", cyl("y", (120, Z + 31), 0.3, 30, 110), "copper")
    K.phys_balance(add, "bal", -260, 180, Z)
    K.weight_box(add, "wbox", -560, 200, Z)
    add("paper", "sheet", box(340, 420, -260, -180, Z, Z + 0.4), "paper")


# ---------------------------------------------------------------- J1-2 气垫导轨
def j1_2(add):
    """组：track（导轨、底座、标尺 track__scale）、screw_a、screw_b1、screw_b2（调平螺丝：单脚端一个、双脚端两个）、
    blower / blower_power（气源与开关）、hose、slider1 / slider2（滑块，flag 遮光片）、pg1 / pg2（光电门，可沿导轨挪）、
    timer…（数字毫秒计）、pulley（端部滑轮）、hanger、w0…w4（5 g 砝码）、bumper_a / bumper_b（缓冲弹簧）"""
    K.bench(add, "bench", 0, 0, 1900, 700)       # 滑轮端伸出台边，砝码挂在台外
    L, z1 = 1800.0, Z + 95       # 导轨长、棱线高
    x0 = -L / 2
    # 工字钢底座 + 三个调平脚
    add("track", "beam", box(x0, x0 + L, -30, 30, Z + 30, Z + 50), "alu_anod")
    add("track", "web", box(x0, x0 + L, -6, 6, Z + 50, z1 - 40), "alu_anod")
    # 三角形导轨：倒 V 两个斜面，棱线在 z1
    for s in (-1, 1):
        add("track", f"face{s}", Pos(0, s * 16, z1 - 16) * Rot(s * -45, 0, 0) * Box(L, 45, 4), "alu")
    add("track", "ridge", box(x0, x0 + L, -2, 2, z1 - 3, z1), "alu")
    add("track", "scale", box(x0 + 20, x0 + L - 20, -44, -34, Z + 50, Z + 51), "ivory")
    add("track", "end_a", box(x0 - 20, x0, -40, 40, Z + 30, z1 + 10), "alu_anod")
    add("track", "end_b", box(x0 + L, x0 + L + 20, -40, 40, Z + 30, z1 + 10), "alu_anod")
    add("track", "inlet", cyl("x", (0, z1 - 30), 8, x0 - 45, x0 - 20), "brass")
    level_screw(add, "screw_a", x0 + 60, 0, Z)
    level_screw(add, "screw_b1", x0 + L - 60, -25, Z)
    level_screw(add, "screw_b2", x0 + L - 60, 25, Z)
    # 气源 + 气管
    add("blower", "case", rbox(x0 + 100, x0 + 280, 130, 310, Z, Z + 160, rv=10, r=4), "panel_blue")
    add("blower", "grill", box(x0 + 110, x0 + 270, 129, 130, Z + 30, Z + 130), "panel_dark")
    add("blower_power", "switch", box(x0 + 120, x0 + 138, 123, 129, Z + 135, Z + 150), "red")
    add("hose", "hose1", cyl("y", (x0 + 190, Z + 40), 6, 60, 130), "black")
    add("hose", "hose2", cyl("x", (60, Z + 40), 6, x0 - 45, x0 + 196), "black")
    add("hose", "hose3", cyl("z", (x0 - 45, 60), 6, Z + 34, z1 - 30), "black")
    add("hose", "hose4", cyl("y", (x0 - 45, z1 - 30), 6, 0, 66), "black")
    # 滑块：倒 V 形两块铝板 + 顶板 + 遮光片（凹形挡光片）
    for k, xs in ((1, -350.0), (2, 150.0)):
        g = f"slider{k}"
        for s in (-1, 1):
            add(g, f"plate{s}", Pos(xs, s * 20, z1 - 14) * Rot(s * -45, 0, 0) * Box(120, 48, 3), "alu_anod")
        add(g, "top", box(xs - 60, xs + 60, -20, 20, z1 + 6, z1 + 10), "alu_anod")
        add(g, "flag", box(xs - 15, xs + 15, -1, 1, z1 + 10, z1 + 60), "black")
        add(g, "hook", cyl("x", (0, z1 + 14), 2, xs + 60, xs + 70), "steel")
    # 光电门（跨在导轨上方，门缝对着遮光片）
    for k, xs in ((1, -200.0), (2, 425.0)):       # 光电门 A、B：物理模型 x = 0.40、0.90 m（导轨坐标 x_model = −700 + 1250·x）
        g = f"pg{k}"
        add(g, "clamp", box(xs - 14, xs + 14, -55, -35, Z + 30, Z + 60), "black")
        add(g, "post", box(xs - 6, xs + 6, -50, -40, Z + 60, z1 + 90), "black")
        add(g, "head", box(xs - 14, xs + 14, -50, 30, z1 + 80, z1 + 100), "black")
        for s in (-1, 1):
            add(g, f"arm{s}", box(xs - 10, xs + 10, s * 12 - 4, s * 12 + 4, z1 + 30, z1 + 80), "black")
        add(g, "eye", cyl("y", (xs, z1 + 45), 2.5, -9, -8), "red")
    K.digital_timer(add, "timer", 300, 230, Z)
    # 滑轮、挂线、砝码
    add("pulley", "bracket", box(x0 + L + 20, x0 + L + 40, -8, 8, z1 - 40, z1 + 20), "alu_anod")
    add("pulley", "wheel", cyl("y", (x0 + L + 50, z1 + 14), 18, -3, 3), "white_plastic")
    add("hanger", "hook", cyl("z", (x0 + L + 68, 0), 1, z1 - 180, z1 + 10), "string")
    add("hanger", "pan", cyl("z", (x0 + L + 68, 0), 14, z1 - 186, z1 - 180), "steel")
    for k in range(6):                            # 6 个 5 g 小砝码（槽码）
        add(f"w{k}", "disc", cyl("z", (520 + k * 40, -230), 12, Z, Z + 5), "brass")
    for k in range(4):                            # 4 块 50 g 加重片
        add(f"plate{k}", "plate", box(300 + k * 55, 345 + k * 55, -300, -260, Z, Z + 6), "steel_dark")
    add("spring_pc", "base", box(-100, -60, -300, -270, Z, Z + 6), "alu_anod")      # 弹簧片碰撞头
    add("spring_pc", "leaf", box(-64, -60, -300, -270, Z + 6, Z + 40), "steel")
    add("velcro_pc", "base", box(0, 40, -300, -270, Z, Z + 6), "alu_anod")           # 尼龙搭扣碰撞头
    add("velcro_pc", "pad", box(36, 44, -300, -270, Z + 6, Z + 30), "rubber_red")
    add("fsensor", "body", box(100, 160, -310, -260, Z, Z + 40), "panel_blue")       # 力传感器（带弹簧缓冲头）
    add("fsensor", "bumper", cyl("x", (-285, Z + 24), 6, 80, 100), "steel")
    for g, xs in (("bumper_a", x0 + 10), ("bumper_b", x0 + L - 10)):
        add(g, "spring", cyl("x", (0, z1 + 14), 4, xs - 5 if g == "bumper_b" else xs, xs + 5 if g == "bumper_a" else xs), "steel")


# ---------------------------------------------------------------- J1-3 三线摆、扭摆
def j1_3(add):
    """三线摆（左）：组 tri（底座、立柱、横梁）、tri_screw1…3（地脚调平螺丝）、tri_upper（上圆盘 + 启动扳手 + 调线长旋钮）、
    tri_lower（下圆盘 + 挡杆 + 三根悬线，绕轴转）、tri_level（下盘上的水准仪）、tri_pg（光电门）、ring_s（圆环）、
    tc1 / tc2（两个小圆柱）。扭摆（右）：组 tor（底座、涡卷弹簧、轴）、tor_plate（载物盘 + 挡片）、tor_pg（光电门）、
    tcyl（标准圆柱）、tsph（实心球）、rod_s（细杆 + 两个滑块 rod_m1 / rod_m2）。timer…（光电计时器，两路）、sw…（电子秒表）。
    尺寸按 mechdyn.js 的 K.TRI、K.TOR（下盘半径 80、悬点半径 R 70 / r 30、两盘间距 H 500；标准圆柱直径 100、实心球直径 110、
    细杆长 610）。"""
    K.bench(add, "bench", 0, 0, 1500, 750)
    cx, cy = -330.0, 40.0
    add("tri", "base", rbox(cx - 200, cx + 200, cy - 180, cy + 220, Z + 10, Z + 40, rv=60, r=4), "cast")
    for k, a in enumerate((90, 210, 330)):
        level_screw(add, f"tri_screw{k+1}", cx + 170 * math.cos(math.radians(a)), cy + 20 + 170 * math.sin(math.radians(a)), Z, h=36)
    add("tri", "column", cyl("z", (cx, cy + 190), 16, Z + 40, Z + 800), "chrome")
    add("tri", "beam", box(cx - 30, cx + 30, cy - 10, cy + 210, Z + 780, Z + 820), "cast")
    up, zu = "tri_upper", Z + 755
    add(up, "disc", cyl("z", (cx, cy), 40, zu, zu + 20), "alu")
    add(up, "knob", cyl("z", (cx, cy), 10, zu + 20, zu + 30), "steel")
    add(up, "lever", box(cx + 30, cx + 110, cy - 4, cy + 4, zu + 7, zu + 13), "steel")
    add(up, "grip", cyl("z", (cx + 110, cy), 6, zu, zu + 20), "black")
    lo, zl = "tri_lower", zu - 500 - 12
    add(lo, "disc", cyl("z", (cx, cy), 80, zl, zl + 12), "alu")
    add(lo, "rim", cyl("z", (cx, cy), 81, zl + 4, zl + 8), "steel_dark")
    add(lo, "flag", box(cx + 76, cx + 100, cy - 0.8, cy + 0.8, zl - 30, zl), "black")
    for k in range(4):
        for sgn in (-1, 1):
            add(lo, f"hole{k}{sgn}", cyl("z", (cx + sgn * (20 + 10 * k), cy), 1.5, zl + 12, zl + 12.3), "black")
    for k, a in enumerate((90, 210, 330)):
        ux, uy = cx + 30 * math.cos(math.radians(a)), cy + 30 * math.sin(math.radians(a))
        lx, ly = cx + 70 * math.cos(math.radians(a)), cy + 70 * math.sin(math.radians(a))
        dx, dy, dz = ux - lx, uy - ly, zu - (zl + 12)
        length = math.sqrt(dx * dx + dy * dy + dz * dz)
        tilt = math.degrees(math.acos(dz / length))
        az = math.degrees(math.atan2(dy, dx))
        add(lo, f"line{k}", Pos((ux + lx) / 2, (uy + ly) / 2, (zu + zl + 12) / 2) * Rot(0, 0, az) * Rot(0, tilt, 0) * Box(1, 1, length), "string")
    add("tri_level", "cup", cyl("z", (cx - 40, cy - 40), 10, zl + 12, zl + 17), "steel")
    add("tri_level", "glass", cyl("z", (cx - 40, cy - 40), 8, zl + 17, zl + 18), "glass")
    add("tri_pg", "post", box(cx + 100, cx + 118, cy - 9, cy + 9, Z + 40, zl - 57), "black")
    K.photogate(add, "tri_pg", cx + 89, cy, zl - 57, axis="y", gap=40, h=60)
    K.ring(add, "ring_s", cx - 80, cy - 330, Z, 50, 75, 14, "brass")
    for k, xs in ((1, cx + 60), (2, cx + 100)):
        add(f"tc{k}", "cyl", cyl("z", (xs, cy - 330), 10, Z, Z + 30), "steel")
    # 扭摆
    tx, ty = 330.0, 60.0
    add("tor", "base", rbox(tx - 120, tx + 120, ty - 120, ty + 120, Z, Z + 30, rv=20, r=3), "cast")
    add("tor", "post", cyl("z", (tx, ty), 8, Z + 30, Z + 90), "steel")
    for k in range(6):
        K.torus(add, "tor", f"spring{k}", tx, ty, Z + 42 + k * 6, 14 + k * 5, 1.2, "steel")
    add("tor", "shaft", cyl("z", (tx, ty), 4, Z + 90, Z + 140), "steel")
    add("tor_plate", "plate", cyl("z", (tx, ty), 55, Z + 140, Z + 146), "alu")
    add("tor_plate", "screw", cyl("z", (tx, ty), 6, Z + 146, Z + 152), "steel_dark")
    add("tor_plate", "flag", box(tx + 50, tx + 80, ty - 1, ty + 1, Z + 130, Z + 146), "black")
    add("tor_pg", "post", box(tx + 60, tx + 80, ty - 150, ty - 130, Z + 30, Z + 100), "black")
    K.photogate(add, "tor_pg", tx + 65, ty - 20, Z + 100, axis="y", gap=20, h=50)
    add("tcyl", "cyl", cyl("z", (tx - 60, ty - 330), 50, Z, Z + 100), "steel_satin")
    add("tsph", "ball", Pos(tx + 110, ty - 310, Z + 55) * Sphere(55), "steel")
    add("tsph", "stand", cyl("z", (tx + 110, ty - 310), 20, Z, Z + 8), "black")
    add("rod_s", "rod", cyl("x", (ty + 260, Z + 10), 5, tx - 305, tx + 305), "steel")
    for k, sgn in ((1, -1), (2, 1)):
        add(f"rod_m{k}", "mass", cyl("x", (ty + 260, Z + 10), 14, tx + sgn * 50 - 15, tx + sgn * 50 + 15), "brass")
    K.digital_timer(add, "timer", 20, 250, Z)
    K.stopwatch(add, "sw", -60, -260, Z)


# ---------------------------------------------------------------- J1-5 弦振动
def j1_5(add):
    """吉他型弦音实验仪：组 son（琴身、固定端、导轮支架）、son_string1…4（钢弦）、son_tension（张力调节旋钮）、
    bridge_a / bridge_b（两个劈尖，可沿弦挪）、drive / pickup（驱动线圈、接收线圈，可挪）、son_pan + w0…w4（砝码盘与砝码）、
    son__scale（米尺面）。信号源 sg…、示波器 os…"""
    K.bench(add, "bench", 0, 0, 1700, 750)
    L, y0, zb = 1100.0, -120.0, Z + 60
    x0 = 830.0 - L            # 尾端伸到台边，砝码盘挂在台外
    add("son", "body", rbox(x0, x0 + L, y0 - 80, y0 + 80, Z, zb, rv=20, r=6), "wood")
    add("son", "scale", box(x0 + 40, x0 + L - 60, y0 - 78, y0 - 66, zb, zb + 1), "ivory")
    add("son", "head", box(x0 + 10, x0 + 40, y0 - 60, y0 + 60, zb, zb + 30), "steel_dark")
    add("son", "tail", box(x0 + L - 40, x0 + L - 10, y0 - 60, y0 + 60, zb, zb + 60), "steel_dark")
    for k in range(4):
        yy = y0 - 45 + k * 30
        add(f"son_string{k+1}", "wire", cyl("x", (yy, zb + 22), 0.5 + 0.15 * k, x0 + 25, x0 + L - 5), "string")
        add("son", f"wheel{k}", cyl("y", (x0 + L + 25, zb + 40), 14, yy - 3, yy + 3), "white_plastic")
        add("son", f"wbracket{k}", box(x0 + L - 10, x0 + L + 30, yy - 6, yy - 4, zb + 20, zb + 44), "steel_dark")
    knurl(add, "son_tension", "knob", (y0 + 60, zb + 15), 14, x0 + 40, x0 + 60, axis="x")
    for g, xs in (("bridge_a", x0 + 120), ("bridge_b", x0 + 880)):
        add(g, "base", box(xs - 12, xs + 12, y0 - 70, y0 + 70, zb, zb + 8), "alu_anod")
        add(g, "edge", Pos(xs, y0, zb + 16) * Rot(0, 45, 0) * Box(12, 130, 12), "steel")
    for g, xs in (("drive", x0 + 300), ("pickup", x0 + 700)):
        add(g, "core", cyl("z", (xs, y0 - 15), 9, zb, zb + 18), "copper" if g == "drive" else "red")
        add(g, "foot", box(xs - 18, xs + 18, y0 - 35, y0 + 5, zb, zb + 4), "black")
    add("son_pan", "pan", cyl("z", (x0 + L + 40, y0 - 45), 22, Z - 260, Z - 254), "steel")
    add("son_pan", "thread", cyl("z", (x0 + L + 40, y0 - 45), 0.5, Z - 254, zb + 40), "string")
    for k in range(5):
        add(f"w{k}", "disc", cyl("z", (-600 + k * 60, -320), 22, Z, Z + 10), "iron")
    K.signal_generator(add, "sg", -350, 220, Z)
    K.oscilloscope(add, "os", 250, 200, Z)


# ---------------------------------------------------------------- J1-6 落球法
def j1_6(add):
    """组：jar1 / jar2（齿轮油、甘油两支量筒：内管内径 40、液柱 400，外面套水浴夹套，顶上中心导管 jarN__guide）、oil1 / oil2（液柱）、
    gateA（上光电门，夹在量筒上，可上下挪到液面下 20 / 60 / 100 mm）、gateB（下光电门，在 A 下方 200 mm，跟着 A 走）、
    laser（激光光电门组，竖杆上 8 个激光头，点一下装到量筒旁）、dish（三格培养皿）+ bs0 / bs1 / bs2（2、3、4 mm 钢球各一格）、
    tw（镊子）、th / th_col（插在齿轮油里的温度计）、bath…（恒温水浴：设定旋钮 bath_knob、循环泵开关 bath_power、数码窗）、hoseb（水浴管）、
    mic / mic_thimble（千分尺）、timer…（计时器）。尺寸按 mechdyn.js 的 K.VIS。"""
    K.bench(add, "bench", 0, 0, 1300, 700)
    H, z0 = 400.0, Z + 30
    for k, (jx, mat) in enumerate(((-250.0, "oil"), (-90.0, "water")), start=1):
        jy = 80.0
        add(f"jar{k}", "base", cyl("z", (jx, jy), 70, Z, z0), "cast")
        add(f"jar{k}", "jacket", cyl("z", (jx, jy), 45, z0, z0 + H + 30) - cyl("z", (jx, jy), 42, z0 + 3, z0 + H + 35), "glass_cyl")
        add(f"jar{k}", "tube", cyl("z", (jx, jy), 22, z0, z0 + H + 60) - cyl("z", (jx, jy), 20, z0 + 3, z0 + H + 65), "glass")
        add(f"oil{k}", "liq", cyl("z", (jx, jy), 19.6, z0 + 3, z0 + H), "oil" if k == 1 else "plexi")
        add(f"jar{k}", "cap", cyl("z", (jx, jy), 24, z0 + H + 60, z0 + H + 68) - cyl("z", (jx, jy), 5, z0 + H + 55, z0 + H + 75), "black")
        add(f"jar{k}", "guide", cyl("z", (jx, jy), 6, z0 + H + 68, z0 + H + 100) - cyl("z", (jx, jy), 3.5, z0 + H + 60, z0 + H + 105), "glass")
        for q in (-1, 1):
            add(f"jar{k}", f"nip{q}", cyl("y", (jx + q * 30, z0 + (60 if q < 0 else H)), 5, jy - 70, jy - 40), "glass")
    # 光电门 A、B（画在齿轮油量筒上；A 在液面下 100 mm 的位置建模）
    jx, jy, top = -250.0, 80.0, z0 + H
    for g, zz in (("gateA", top - 100), ("gateB", top - 300)):
        add(g, "ring", cyl("z", (jx, jy), 56, zz - 6, zz + 6) - cyl("z", (jx, jy), 47, zz - 8, zz + 8), "black")
        for q in (-1, 1):
            add(g, f"head{q}", box(jx + q * 56 - 8, jx + q * 56 + 8, jy - 10, jy + 10, zz - 14, zz + 14), "black")
            add(g, f"eye{q}", cyl("x", (jy, zz), 3, jx + q * 48 - 1, jx + q * 48 + 1), "red")
        add(g, "screw", cyl("y", (jx, zz), 4, jy - 70, jy - 56), "steel")
    add("laser", "bar", box(-420, -404, 60, 76, Z, Z + 470), "alu_anod")
    add("laser", "foot", box(-450, -374, 40, 96, Z, Z + 12), "black")
    for k in range(8):
        add("laser", f"led{k}", cyl("x", (68, Z + 440 - k * 50), 4, -404, -398), "red")
    add("dish", "dish", cyl("z", (130, -180), 60, Z, Z + 12) - cyl("z", (130, -180), 57, Z + 2, Z + 14), "glass")
    for q in range(3):
        a = math.radians(90 + q * 120)
        add("dish", f"wall{q}", Pos(130 + 28 * math.cos(a), -180 + 28 * math.sin(a), Z + 7) * Rot(0, 0, math.degrees(a)) * Box(56, 1.5, 10), "glass")
    for q, r in enumerate((1.0, 1.5, 2.0)):
        a = math.radians(30 + q * 120)
        cx, cy = 130 + 32 * math.cos(a), -180 + 32 * math.sin(a)
        for n in range(4):
            K.ball(add, f"bs{q}", cx + (n % 2) * 6 - 3, cy + (n // 2) * 6 - 3, Z + 2, r)
    K.tweezers(add, "tw", 220, -270, Z)
    K.thermometer(add, "th", jx + 12, jy + 10, z0 + 150, length=340)
    K.box_instrument(add, "bath", 330, 170, Z, 240, 220, 150, lcd=(0.1, 0.6, 0.6, 0.86), keys=0, knob=True, posts=0, body="white_plastic")
    add("hoseb", "h1", cyl("x", (150, Z + 50), 6, -250, 210), "black")
    add("hoseb", "h2", cyl("x", (165, Z + 70), 6, -90, 210), "black")
    for hx in (-250.0, -90.0):
        add("hoseb", f"up{int(hx)}", cyl("z", (hx, 135), 6, Z + 44, Z + 90), "black")
    K.micrometer(add, "mic", -500, -200, Z)
    K.digital_timer(add, "timer", 80, 230, Z)


# ---------------------------------------------------------------- J1-7 混合法比热
def j1_7(add):
    """组：calo（量热器外筒 + 内筒 + 绝热架）、calo_lid（有机玻璃盖）、calo_stir（搅拌器，上下拉）、calo_th / calo_th_col
    （插在盖上的温度计）、water（内筒里的水）、heater / heater_power（电炉）、boiler（沸水锅）+ boiler_water、
    block（待测金属块 + 细线，挂在锅里）、eb…（电子天平）、th2 / th2_col（锅里的温度计）、sw…（秒表）、beaker（冷水烧杯）"""
    K.bench(add, "bench", 0, 0, 1400, 700)
    cx, cy = -300.0, 60.0
    add("calo", "outer", cyl("z", (cx, cy), 80, Z, Z + 170) - cyl("z", (cx, cy), 76, Z + 4, Z + 175), "alu")
    add("calo", "ring", cyl("z", (cx, cy), 76, Z + 20, Z + 26) - cyl("z", (cx, cy), 56, Z + 18, Z + 28), "black")
    add("calo", "inner", cyl("z", (cx, cy), 55, Z + 26, Z + 160) - cyl("z", (cx, cy), 53, Z + 28, Z + 165), "copper")
    add("water", "water", cyl("z", (cx, cy), 52.5, Z + 28, Z + 110), "water")
    add("calo_lid", "lid", cyl("z", (cx, cy), 84, Z + 170, Z + 180) - cyl("z", (cx + 30, cy), 4, Z + 165, Z + 185)
        - cyl("z", (cx - 30, cy), 3, Z + 165, Z + 185), "plexi")
    add("calo_stir", "rod", cyl("z", (cx - 30, cy), 2, Z + 40, Z + 260), "steel")
    add("calo_stir", "ring", cyl("z", (cx - 30, cy), 35, Z + 40, Z + 42) - cyl("z", (cx - 30, cy), 28, Z + 38, Z + 44), "steel")
    add("calo_stir", "grip", cyl("z", (cx - 30, cy), 6, Z + 250, Z + 270), "black")
    K.thermometer(add, "calo_th", cx + 30, cy, Z + 60, length=300)
    # 电炉 + 沸水锅 + 挂着的金属块
    bx, by = 120.0, 100.0
    add("heater", "body", cyl("z", (bx, by), 95, Z, Z + 60), "panel_dark")
    add("heater", "plate", cyl("z", (bx, by), 80, Z + 60, Z + 66), "iron")
    add("heater_power", "knob", cyl("y", (bx, Z + 30), 12, by - 110, by - 95), "black")
    add("boiler", "pot", cyl("z", (bx, by), 75, Z + 66, Z + 226) - cyl("z", (bx, by), 72, Z + 69, Z + 230), "steel_satin")
    add("boiler_water", "water", cyl("z", (bx, by), 71.5, Z + 69, Z + 190), "water")
    add("boiler", "bar", box(bx - 90, bx + 90, by - 4, by + 4, Z + 226, Z + 232), "steel")
    add("block", "thread", cyl("z", (bx, by), 0.5, Z + 140, Z + 232), "string")
    add("block", "metal", cyl("z", (bx, by), 18, Z + 100, Z + 140), "copper")
    K.thermometer(add, "th2", bx + 40, by, Z + 90, length=260)
    K.ebalance(add, "eb", 430, 60, Z)
    K.stopwatch(add, "sw", -40, -220, Z)
    add("beaker", "glass", cyl("z", (-520, -150), 45, Z, Z + 120) - cyl("z", (-520, -150), 42, Z + 3, Z + 125), "glass_cyl")
    add("beaker", "water", cyl("z", (-520, -150), 41.5, Z + 3, Z + 90), "water")


# ---------------------------------------------------------------- J1-8 稳态法导热
def j1_8(add):
    """组：stand（三脚支架 + 风扇罩）、stand_screw1…3（支撑散热盘的三个调节螺钉）、disc_p（散热铜盘）、
    sample（待测样品盘，可抽出）、disc_a（加热盘 + 电热丝引线，可抬起）、fan / fan_power（风扇）、tc1 / tc2（两副热电偶，
    插进加热盘、散热盘侧孔）、flask（冷端保温杯）、dvm…（数字电压表）、ctrl…（加热控制箱）、sw…（秒表）"""
    K.bench(add, "bench", 0, 0, 1400, 700)
    sx, sy = -250.0, 60.0
    add("stand", "base", rbox(sx - 150, sx + 150, sy - 150, sy + 150, Z, Z + 20, rv=20, r=3), "cast")
    for k in range(3):
        a = math.radians(90 + k * 120)
        add("stand", f"post{k}", cyl("z", (sx + 120 * math.cos(a), sy + 120 * math.sin(a)), 7, Z + 20, Z + 330), "chrome")
        level_screw(add, f"stand_screw{k+1}", sx + 45 * math.cos(a), sy + 45 * math.sin(a), Z + 170, h=20, r=7)
    add("stand", "plate", cyl("z", (sx, sy), 127, Z + 162, Z + 170) - cyl("z", (sx, sy), 30, Z + 160, Z + 172), "cast")
    add("stand", "ring", cyl("z", (sx, sy), 130, Z + 320, Z + 330) - cyl("z", (sx, sy), 110, Z + 315, Z + 335), "cast")
    add("fan", "shroud", cyl("z", (sx, sy), 80, Z + 20, Z + 90) - cyl("z", (sx, sy), 75, Z + 25, Z + 95), "panel_dark")
    for k in range(5):
        add("fan", f"blade{k}", Pos(sx, sy, Z + 60) * Rot(0, 0, k * 72) * Rot(20, 0, 0) * Box(130, 22, 2), "white_plastic")
    add("fan_power", "switch", box(sx + 130, sx + 146, sy - 156, sy - 150, Z + 6, Z + 16), "red")
    add("disc_p", "disc", cyl("z", (sx, sy), 65, Z + 200, Z + 210), "copper")
    add("disc_p", "hole", cyl("y", (sx, Z + 205), 1.5, sy - 66, sy - 50), "black")
    add("sample", "disc", cyl("z", (sx, sy), 65, Z + 210, Z + 218), "rubber")
    add("disc_a", "disc", cyl("z", (sx, sy), 65, Z + 218, Z + 238), "brass")
    add("disc_a", "hole", cyl("y", (sx, Z + 228), 1.5, sy - 66, sy - 50), "black")
    add("disc_a", "lead", cyl("x", (sy + 40, Z + 232), 2, sx + 60, sx + 200), "red")
    for g, zz in (("tc1", Z + 228), ("tc2", Z + 205)):
        add(g, "probe", cyl("y", (sx, zz), 1.0, sy - 110, sy - 55), "steel")
        add(g, "wire", cyl("x", (sy - 110, zz), 1.2, sx - 200, sx), "yellow" if g == "tc1" else "green")
    add("flask", "body", cyl("z", (-520, -150), 45, Z, Z + 180), "panel_blue")
    add("flask", "cap", cyl("z", (-520, -150), 30, Z + 180, Z + 200), "white_plastic")
    K.dvm(add, "dvm", 150, 180, Z)
    K.box_instrument(add, "ctrl", 420, 180, Z, 220, 170, 100, lcd=(0.1, 0.55, 0.55, 0.85), keys=2, knob=True, posts=2)
    K.stopwatch(add, "sw", 100, -220, Z)


# ---------------------------------------------------------------- J1-9 凯特可逆摆
def j1_9(add):
    """组：frame（落地支架：底座、立柱、顶臂、刀承平台 frame__bearing*）、frame_screw1 / frame_screw2（底座调平螺丝）、
    pend（可逆摆杆 + 两个刀口 + 杆上刻度面 pend__face）、mass_big（下端固定重锤）、mass_mov（活动摆锤）+ mass_fine（它的细调旋钮），
    pg…（光电门，放在摆杆下端）、hg / hg_slide（数显测高仪与游标滑座，滑座上有数码窗）、kstand（台上的单刀口支座，平放找重心）、
    timer…（计时器，放台上）。尺寸按 mechdyn.js 的 K.KAT：杆长 1200、刀口离上端 150、两刀口相距 900、下端重锤离上端 1180、
    活动摆锤离上端 200–1000。正挂时上刀口落在刀承上（z = 2105）。"""
    K.bench(add, "bench", 450, -150, 900, 600)
    fx, fy = -350.0, 80.0
    kz = 2105.0                       # 刀口落点
    top = kz + 150                    # 正挂时杆的上端
    add("frame", "base", rbox(fx - 220, fx + 220, fy - 180, fy + 180, 0, 40, rv=30, r=4), "cast")
    level_screw(add, "frame_screw1", fx - 180, fy - 140, 0, h=40)
    level_screw(add, "frame_screw2", fx + 180, fy - 140, 0, h=40)
    add("frame", "column", box(fx - 30, fx + 30, fy + 100, fy + 160, 40, 2320), "cast_grey")
    add("frame", "arm", box(fx - 60, fx + 60, fy - 10, fy + 160, 2080, 2120), "cast_grey")
    for sx in (-1, 1):
        x0, x1 = sorted((fx + sx * 9, fx + sx * 45))
        add("frame", f"bearing{sx}", box(x0, x1, fy - 80, fy - 10, kz - 12, kz), "steel_dark")
        x0, x1 = sorted((fx + sx * 9, fx + sx * 30))
        add("frame", f"agate{sx}", box(x0, x1, fy - 52, fy - 28, kz - 1, kz), "ivory")
    # 摆杆（正挂姿态建模）
    add("pend", "bar", box(fx - 14, fx + 14, fy - 44, fy - 36, top - 1200, top), "steel_satin")
    add("pend", "face", box(fx - 12, fx + 12, fy - 44.5, fy - 44, top - 1195, top - 5), "ivory")
    for name, zk in (("knife1", kz), ("knife2", kz - 900)):
        add("pend", name, Pos(fx, fy - 40, zk + 5) * Rot(0, 45, 0) * Box(10, 90, 10), "steel_dark")
        add("pend", name + "_block", box(fx - 22, fx + 22, fy - 50, fy - 30, zk + 4, zk + 24), "brass")
    add("mass_big", "bob", cyl("z", (fx, fy - 40), 50, top - 1180 - 30, top - 1180 + 30), "brass")
    zm = top - 600
    add("mass_mov", "bob", cyl("z", (fx, fy - 40), 40, zm - 25, zm + 25) - cyl("z", (fx, fy - 40), 16, zm - 30, zm + 30), "brass")
    add("mass_mov", "screw", cyl("y", (fx + 30, zm + 10), 4, fy - 90, fy - 78), "steel_dark")
    knurl(add, "mass_fine", "ring", (fx, fy - 40), 30, zm - 35, zm - 25, mat="steel_dark", n=16)
    add("pg", "pedestal", box(fx - 40, fx + 40, fy - 80, fy, 40, 980), "cast_grey")
    K.photogate(add, "pg", fx, fy - 40, 980, axis="x", gap=40, h=90)
    # 数显测高仪（高 2.3 m）
    hx, hy = fx + 280, fy - 40
    add("hg", "base", rbox(hx - 90, hx + 90, hy - 70, hy + 70, 0, 50, rv=14, r=3), "cast")
    add("hg", "column", box(hx - 14, hx + 14, hy - 14, hy + 14, 50, 2300), "steel_satin")
    add("hg", "scale", box(hx - 12, hx + 12, hy - 15, hy - 14, 60, 2290), "ivory")
    add("hg_slide", "block", box(hx - 30, hx + 30, hy - 30, hy + 30, kz - 40, kz + 20), "panel_dark")
    add("hg_slide", "lcd", box(hx - 24, hx + 18, hy - 31, hy - 30, kz - 20, kz + 6), "lcd")
    add("hg_slide", "arm", box(fx + 20, hx - 30, hy - 3, hy + 3, kz + 2, kz + 6), "steel")
    K.digital_timer(add, "timer", 450, -50, Z)
    # 单刀口支座（平放找重心）
    add("kstand", "block", box(120, 200, -320, -200, Z, Z + 60), "cast")
    add("kstand", "edge", Pos(160, -260, Z + 62) * Rot(45, 0, 0) * Box(80, 8, 8), "steel_dark")


LABS = {"J1-1": j1_1, "J1-2": j1_2, "J1-3": j1_3, "J1-5": j1_5, "J1-6": j1_6, "J1-7": j1_7, "J1-8": j1_8, "J1-9": j1_9}


def build(lab: str, path: str) -> str:
    parts, add = K.collector()
    LABS[lab](add)
    return K.export(parts, path)


if __name__ == "__main__":
    here = Path(__file__).resolve().parent
    if sys.argv[1] == "all":
        for lab in LABS:
            print(build(lab, str(here / f"j1_{lab.split('-')[1]}3d.glb")))
    else:
        print(build(sys.argv[1], sys.argv[2]))
