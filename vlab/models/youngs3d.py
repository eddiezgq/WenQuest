"""J1-4 杨氏模量实验室的三维模型（第 219 轮：真实实验室样板）。

部件照高校光杠杆法讲义（中国民航飞行学院、中国科大、哈工大等讲义的仪器清单）：杨氏模量测定仪（三脚底座 + 三个调平
螺丝、水准泡、两根立柱、顶梁、上夹头、钢丝、管制器 = 下夹头、可升降平台带圆孔和前足凹槽、砝码托），光杠杆（T 形架、
两前足一后足、可俯仰反射镜），尺读望远镜（三脚座、立杆、高度锁紧手轮、镜筒、豁口准星、目镜、物镜调焦手轮、竖直标尺），
槽码与砝码架、螺旋测微器、钢卷尺、钢直尺、白纸，静态应变仪。尺寸取常见教学仪器的量级（示例值），外观是问渠自己的，不仿
任何品牌、不带商标。刻度、数字、读数面由页面用贴图画（模型里只留面）。

坐标：毫米，Z 向上，地面 z = 0；实验台 A（测定仪）台面中心 (0, 0, 760)；望远镜台 B 在 −y 方向，镜面到标尺 D ≈ 1500。
分组（节点名“组__零件”）：页面按组做动作（拧螺丝、升降平台、拿光杠杆、转望远镜、挂砝码……）。glb 里换成米。

    python vlab/models/youngs3d.py out.glb
"""
from __future__ import annotations

import math
import sys

import numpy as np
import trimesh
from build123d import Align, Box, Cone, Cylinder, Pos, Rot, Sphere, Torus
from cnc5ax import box, cyl, rbox

MAT = {   # 名字: (颜色 RGB 0–1, 金属度, 粗糙度, 不透明度)
    "bench": ((0.20, 0.21, 0.22), 0.0, 0.55, 1.0),        # 实验台面：深灰理化板
    "bench_edge": ((0.62, 0.63, 0.64), 0.6, 0.35, 1.0),   # 台面铝封边
    "leg": ((0.82, 0.83, 0.84), 0.1, 0.45, 1.0),          # 台腿：浅灰喷塑
    "cast": ((0.16, 0.30, 0.42), 0.2, 0.45, 1.0),         # 铸件底座：深蓝灰漆
    "chrome": ((0.86, 0.87, 0.89), 1.0, 0.12, 1.0),       # 镀铬立柱
    "steel": ((0.72, 0.74, 0.77), 0.9, 0.3, 1.0),
    "steel_dark": ((0.34, 0.36, 0.39), 0.8, 0.4, 1.0),
    "brass": ((0.80, 0.62, 0.30), 0.9, 0.3, 1.0),         # 夹头、滚花螺母
    "black": ((0.07, 0.07, 0.08), 0.1, 0.5, 1.0),          # 胶木旋钮
    "alu": ((0.80, 0.82, 0.85), 0.9, 0.28, 1.0),
    "mirror": ((0.95, 0.96, 0.97), 1.0, 0.02, 1.0),
    "glass": ((0.70, 0.85, 0.80), 0.0, 0.05, 0.35),       # 水准泡玻璃
    "iron": ((0.22, 0.23, 0.24), 0.6, 0.55, 1.0),          # 铸铁槽码
    "wood": ((0.66, 0.48, 0.30), 0.0, 0.6, 1.0),           # 砝码架
    "ivory": ((0.95, 0.94, 0.88), 0.0, 0.5, 1.0),          # 标尺面、尺面（刻度页面画）
    "paper": ((0.97, 0.97, 0.95), 0.0, 0.8, 1.0),
    "case": ((0.90, 0.55, 0.10), 0.1, 0.45, 1.0),          # 卷尺壳
    "panel": ((0.86, 0.87, 0.86), 0.05, 0.4, 1.0),         # 仪器机壳
    "panel_dark": ((0.18, 0.19, 0.21), 0.2, 0.45, 1.0),
    "lcd": ((0.04, 0.06, 0.05), 0.2, 0.2, 1.0),
    "lens": ((0.06, 0.09, 0.14), 0.6, 0.05, 1.0),
    "red": ((0.78, 0.10, 0.08), 0.1, 0.4, 1.0),
    "green": ((0.10, 0.55, 0.25), 0.1, 0.4, 1.0),
}

TOP = 760.0            # 台面高
BENCH_B_Y = -1500.0    # 望远镜台中心
# 测定仪的关键高度（台面以上）
BASE_T = 30.0          # 底座厚
COL_H = 1100.0         # 立柱顶
PLAT_Z = 300.0         # 平台上表面（管制器顶面与它共面）
CHUCK_LEN = 60.0       # 管制器长
TRAY_Z = 80.0         # 砝码托盘上表面
UPPER = 1060.0         # 上夹头下端（钢丝上端）
B_ARM = 70.0           # 光杠杆臂长（后足到两前足连线）
MIRROR_Y = -62.0       # 镜面所在 y（测定仪局部坐标）
SCALE_Y = BENCH_B_Y - 40.0   # 标尺面所在 y（望远镜台上）；D = MIRROR_Y − SCALE_Y ≈ 1498
WEIGHT_T = 16.0        # 1 kg 槽码厚（φ100）
TEL_Z = 340.0          # 望远镜光轴离台面高（和镜面中心同高）


def knurl(add, grp, name, c, r, z0, z1, mat="black", n=18):
    """滚花旋钮：圆柱 + 一圈浅槽（槽用细长方块阵列表示）"""
    add(grp, name, cyl("z", c, r, z0, z1), mat)
    for k in range(n):
        a = 2 * math.pi * k / n
        add(grp, f"{name}_k{k}", Pos(c[0] + r * math.cos(a), c[1] + r * math.sin(a), (z0 + z1) / 2) * Rot(0, 0, math.degrees(a))
            * Box(1.2, 1.6, (z1 - z0) * 0.8), mat)


def benches(add):
    for grp, cx, cy, w, d in (("bench_a", 0.0, 0.0, 900.0, 700.0), ("bench_b", 0.0, BENCH_B_Y, 760.0, 520.0)):
        add(grp, "top", box(cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, TOP - 25, TOP), "bench")
        add(grp, "edge", box(cx - w / 2 - 3, cx + w / 2 + 3, cy - d / 2 - 3, cy + d / 2 + 3, TOP - 28, TOP - 22), "bench_edge")
        for sx in (-1, 1):
            for sy in (-1, 1):
                add(grp, f"leg{sx}{sy}", box(cx + sx * (w / 2 - 50) - 20, cx + sx * (w / 2 - 50) + 20, cy + sy * (d / 2 - 50) - 20,
                                            cy + sy * (d / 2 - 50) + 20, 0, TOP - 28), "leg")
        add(grp, "rail", box(cx - w / 2 + 50, cx + w / 2 - 50, cy - 10, cy + 10, 120, 150), "leg")


def tester(add):
    """杨氏模量测定仪（局部坐标原点在台面上、两立柱中点正下方）"""
    z0 = TOP
    # 三脚底座：中间厚板 + 三条腿（前一后二），腿端是调平螺丝
    add("frame", "base_c", rbox(-110, 110, -70, 70, z0 + 18, z0 + 18 + BASE_T, rv=20, r=4), "cast")
    feet = {"foot_f": (0.0, -230.0), "foot_l": (-200.0, 130.0), "foot_r": (200.0, 130.0)}
    for k, (fx, fy) in feet.items():
        L = math.hypot(fx, fy)
        a = math.degrees(math.atan2(fy, fx))
        add("frame", f"arm_{k}", Pos(fx / 2, fy / 2, z0 + 18 + BASE_T / 2) * Rot(0, 0, a) * Box(L, 46, BASE_T), "cast")
        add("frame", f"boss_{k}", cyl("z", (fx, fy), 24, z0 + 18, z0 + 18 + BASE_T), "cast")
        # 调平螺丝：螺杆 + 滚花手轮（可转的组）+ 底下的垫脚
        g = f"screw_{k}"
        add(g, "rod", cyl("z", (fx, fy), 6, z0 + 6, z0 + 18 + BASE_T + 30), "steel")
        knurl(add, g, "wheel", (fx, fy), 18, z0 + 18 + BASE_T + 12, z0 + 18 + BASE_T + 26)
        add(g, "pad", cyl("z", (fx, fy), 14, z0, z0 + 6), "black")
    # 水准泡（底座前部）
    add("frame", "bubble_cup", cyl("z", (0, -150), 20, z0 + 18 + BASE_T, z0 + 18 + BASE_T + 8), "alu")
    add("bubble", "glass", cyl("z", (0, -150), 16, z0 + 18 + BASE_T + 8, z0 + 18 + BASE_T + 11), "glass")
    # 两根镀铬立柱、顶梁、上夹头
    for sx in (-1, 1):
        add("frame", f"col{sx}", cyl("z", (sx * 80, 0), 11, z0 + 18 + BASE_T, z0 + COL_H), "chrome")
        add("frame", f"colcap{sx}", cyl("z", (sx * 80, 0), 14, z0 + COL_H, z0 + COL_H + 12), "black")
    add("frame", "beam", rbox(-105, 105, -22, 22, z0 + COL_H - 40, z0 + COL_H, rv=6, r=2), "cast")
    add("frame", "chuck_up", cyl("z", (0, 0), 14, z0 + UPPER, z0 + COL_H - 40), "brass")
    add("frame", "chuck_up_screw", cyl("x", (0, z0 + UPPER + 22), 4, -26, 26), "steel")
    # 平台：带两侧导套、中间圆孔（管制器穿过）、前足凹槽；锁紧手轮
    g = "platform"
    add(g, "plate_l", box(-120, -16, -100, 40, z0 + PLAT_Z - 14, z0 + PLAT_Z), "cast")
    add(g, "plate_r", box(16, 120, -100, 40, z0 + PLAT_Z - 14, z0 + PLAT_Z), "cast")
    add(g, "plate_f", box(-16, 16, -100, -16, z0 + PLAT_Z - 14, z0 + PLAT_Z), "cast")
    add(g, "plate_b", box(-16, 16, 16, 40, z0 + PLAT_Z - 14, z0 + PLAT_Z), "cast")
    add(g, "groove", box(-60, 60, -B_ARM - 2.5, -B_ARM + 2.5, z0 + PLAT_Z - 0.2, z0 + PLAT_Z + 0.6), "steel_dark")
    for sx in (-1, 1):
        add(g, f"sleeve{sx}", cyl("z", (sx * 80, 0), 20, z0 + PLAT_Z - 40, z0 + PLAT_Z), "cast")
    add(g, "lock_rod", cyl("x", (0, z0 + PLAT_Z - 22), 5, 100, 150), "steel")
    add(g, "lock_knob", cyl("x", (0, z0 + PLAT_Z - 22), 14, 140, 160), "black")
    # 钢丝（页面会按伸长量缩放）与管制器、挂钩、砝码托
    add("wire", "wire", cyl("z", (0, 0), 0.6, z0 + PLAT_Z, z0 + UPPER), "steel")
    g = "hanger"
    add(g, "chuck", cyl("z", (0, 0), 11, z0 + PLAT_Z - CHUCK_LEN, z0 + PLAT_Z), "brass")
    add(g, "chuck_screw", cyl("x", (0, z0 + PLAT_Z - CHUCK_LEN + 14), 3, -16, 16), "steel")
    add(g, "hook", cyl("z", (0, 0), 3, z0 + TRAY_Z, z0 + PLAT_Z - CHUCK_LEN), "steel")
    add(g, "tray", cyl("z", (0, 0), 55, z0 + TRAY_Z - 6, z0 + TRAY_Z), "steel_dark")
    add(g, "tray_rim", Pos(0, 0, z0 + TRAY_Z) * Torus(55, 2), "steel_dark")


def lever(add):
    """光杠杆：放在平台上时后足在管制器顶面中心，两前足在凹槽里；镜子绕水平轴可俯仰（组 mirror）"""
    z = TOP + PLAT_Z
    g = "lever"
    for k, (x, y) in {"rear": (0.0, 0.0), "fl": (-24.0, -B_ARM), "fr": (24.0, -B_ARM)}.items():
        add(g, f"foot_{k}", Pos(x, y, z) * Cone(0.4, 2.5, 9, align=(Align.CENTER, Align.CENTER, Align.MIN)), "steel")
    add(g, "bar", box(-3, 3, -B_ARM, 0, z + 9, z + 14), "alu")
    add(g, "cross", box(-30, 30, -B_ARM - 3, -B_ARM + 3, z + 9, z + 14), "alu")
    add(g, "post_l", box(-30, -26, -B_ARM + 2, -B_ARM + 6, z + 14, z + 58), "alu")
    add(g, "post_r", box(26, 30, -B_ARM + 2, -B_ARM + 6, z + 14, z + 58), "alu")
    add("mirror", "frame", box(-25, 25, MIRROR_Y - 1, MIRROR_Y + 3, z + 18, z + 56), "black")
    add("mirror", "glass", box(-22, 22, MIRROR_Y - 1.4, MIRROR_Y - 0.9, z + 20, z + 54), "mirror")
    add("mirror", "pivot", cyl("x", (MIRROR_Y + 1, z + 40), 2, -31, 31), "steel")


def telescope(add):
    """尺读望远镜 + 竖直标尺（望远镜台 B 上）"""
    y0, z0 = BENCH_B_Y, TOP
    g = "tel_stand"
    add(g, "base", rbox(-90, 90, y0 - 70, y0 + 70, z0, z0 + 18, rv=16, r=3), "cast")
    add(g, "post", cyl("z", (0, y0), 11, z0 + 18, z0 + 292), "chrome")
    add(g, "scale_arm", box(-160, 0, y0 - 60, y0 - 50, z0 + 110, z0 + 126), "alu")
    add(g, "scale_post", cyl("z", (-150, y0 - 55), 7, z0 + 18, z0 + 570), "chrome")
    add(g, "scale_foot", cyl("z", (-150, y0 - 55), 30, z0, z0 + 12), "cast")
    # 标尺：竖直，刻度面朝 +y（朝镜子）；刻度由页面贴图（mm 刻线、每 cm 数字）
    add("scale", "board", box(-172, -128, SCALE_Y - 6, SCALE_Y, z0 + 140, z0 + 540), "ivory")
    # 可升降的滑块（高度锁紧手轮）与镜筒（绕竖轴、横轴转）
    g = "tel_slide"
    add(g, "collar", cyl("z", (0, y0), 17, z0 + 260, z0 + 300), "cast")
    add(g, "lock", cyl("x", (y0, z0 + 280), 6, 16, 40), "steel")
    add(g, "lock_knob", cyl("x", (y0, z0 + 280), 13, 36, 52), "black")
    add(g, "fork", box(-14, 14, y0 - 14, y0 + 14, z0 + 300, z0 + 322), "cast")
    g = "tel_tube"
    zt = z0 + TEL_Z
    add(g, "tube", cyl("y", (0, zt), 19, y0 - 150, y0 + 150), "panel_dark")
    add(g, "obj_ring", cyl("y", (0, zt), 22, y0 + 140, y0 + 160), "black")
    add(g, "obj_lens", cyl("y", (0, zt), 16, y0 + 159, y0 + 161), "lens")
    add(g, "sight_notch", box(-6, 6, y0 - 120, y0 - 110, zt + 19, zt + 30), "steel")
    add(g, "sight_bead", cyl("z", (0, y0 + 120), 2, zt + 19, zt + 32), "steel")
    add(g, "focus_shaft", cyl("x", (y0 + 20, zt), 4, 19, 40), "steel")
    add("tel_focus", "wheel", cyl("x", (y0 + 20, zt), 16, 36, 48), "black")
    add("tel_eye", "ring", cyl("y", (0, zt), 14, y0 - 190, y0 - 150), "black")
    add("tel_eye", "cup", cyl("y", (0, zt), 17, y0 - 200, y0 - 190), "black")


def weights(add):
    """木质砝码架 + 十个 1 kg 槽码（w0–w9；挂上托盘的由页面移过去）"""
    x0, y0, z0 = -300.0, 230.0, TOP
    add("rack", "base", rbox(x0 - 110, x0 + 110, y0 - 75, y0 + 45, z0, z0 + 20, rv=8, r=2), "wood")
    for sx in (-1, 1):
        add("rack", f"peg{sx}", cyl("z", (x0 + sx * 58, y0 - 20), 7, z0 + 20, z0 + 20 + 5 * WEIGHT_T + 20), "wood")
    # 预载砝码（2 kg 铸铁圆盘，红色标环，开口槽）：先挂上把钢丝拉直；放在台面前部
    px, py = -130.0, -290.0
    add("preload", "body", cyl("z", (px, py), 50, z0, z0 + 31.4), "iron")
    add("preload", "ring", cyl("z", (px, py), 50.6, z0 + 12, z0 + 19), "red")
    add("preload", "slot", box(px - 4, px + 4, py - 52, py, z0 - 0.2, z0 + 31.6), "bench")
    for k in range(10):
        sx = -1 if k < 5 else 1
        zz = z0 + 20 + (k % 5) * WEIGHT_T
        g = f"w{k}"
        add(g, "disc", cyl("z", (x0 + sx * 58, y0 - 20), 50, zz, zz + WEIGHT_T - 0.6), "iron")
        add(g, "slot", box(x0 + sx * 58 - 4, x0 + sx * 58 + 4, y0 - 72, y0 - 20, zz - 0.2, zz + WEIGHT_T - 0.4), "bench")


def small_tools(add):
    """千分尺、卷尺、钢直尺、白纸、静态应变仪（放在台面上，页面拿起来用）"""
    z0 = TOP
    # 螺旋测微器（0–25 mm），侧放在台面左前方：U 形弓架（带隔热护板）、测砧、测微螺杆、固定套管、微分筒、测力装置（棘轮）、锁紧
    x, y, zc = -330.0, -230.0, z0 + 9.6           # 测量轴线（沿 x）；弓架平放，厚 8
    g = "mic"
    from build123d import Axis, BuildPart, BuildSketch, Circle, Locations, Mode, Rectangle, extrude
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
    bow = Pos(0, 0, zc - 4) * bp.part
    add(g, "bow", bow, "panel_dark")
    with BuildPart() as pp:
        with BuildSketch():
            with Locations((cx, cy)):
                Circle(28.5)
                Circle(21.5, mode=Mode.SUBTRACT)
                with Locations((0, 14)):
                    Rectangle(80, 40, mode=Mode.SUBTRACT)
        extrude(amount=1.2)
    add(g, "pad", Pos(0, 0, zc + 4) * pp.part, "red")                          # 隔热护板
    add(g, "anvil", cyl("x", (y, zc), 3.2, x - 3, x + 4), "steel")
    add("mic_thimble", "spindle", cyl("x", (y, zc), 3.2, x + 4, x + 60), "steel")        # 读数 0：测微螺杆顶到测砧
    add(g, "sleeve", cyl("x", (y, zc), 6.4, x + 47, x + 82), "chrome")
    add(g, "lock", cyl("z", (x + 42, y + 4), 3.5, zc + 4, zc + 10), "steel_dark")
    add("mic_thimble", "thimble", cyl("x", (y, zc), 9.5, x + 49, x + 81), "chrome")        # 读数 0 时微分筒边缘压在零线上
    add("mic_thimble", "ratchet", cyl("x", (y, zc), 6.0, x + 81, x + 97), "steel_dark")
    # 钢卷尺（3 m）：圆角方壳、出尺口、制动按钮、挂钩；拉出的一段尺带页面画刻度
    cx, cy = -330.0, 60.0
    add("tape", "case", rbox(cx - 34, cx + 34, cy - 17, cy + 17, z0, z0 + 66, rv=10, r=6), "case")
    add("tape", "band", box(cx - 35, cx + 35, cy - 18, cy + 18, z0 + 20, z0 + 46), "black")
    add("tape", "lock", box(cx - 8, cx + 8, cy - 5, cy + 5, z0 + 66, z0 + 71), "red")
    add("tape", "blade", box(cx + 34, cx + 134, cy - 7, cy + 7, z0 + 1, z0 + 2), "ivory")
    add("tape", "hook", box(cx + 134, cx + 136, cy - 8, cy + 8, z0 + 1, z0 + 9), "steel")
    # 钢直尺 300 mm、白纸
    add("rule", "blade", box(-150, 150, 265, 290, z0, z0 + 1.2), "steel")
    add("paper", "sheet", box(120, 330, -320, -180, z0, z0 + 0.3), "paper")
    # 静态应变仪：机壳、前面板、数码窗（页面画数字）、调零旋钮、电源开关、接线柱
    x0, y0 = 330.0, -180.0
    g = "meter"
    add(g, "case", rbox(x0 - 110, x0 + 110, y0 - 90, y0 + 90, z0, z0 + 110, rv=8, r=3), "panel")
    add(g, "front", box(x0 - 104, x0 + 104, y0 - 92, y0 - 90, z0 + 6, z0 + 104), "panel_dark")
    add("meter_lcd", "window", box(x0 - 70, x0 + 40, y0 - 93, y0 - 92, z0 + 60, z0 + 92), "lcd")
    add("meter_zero", "knob", cyl("y", (x0 + 75, z0 + 76), 11, y0 - 104, y0 - 92), "black")
    add("meter_power", "switch", box(x0 - 92, x0 - 78, y0 - 100, y0 - 92, z0 + 20, z0 + 34), "red")
    for k, col in enumerate(("red", "black", "red", "black")):
        add(g, f"post{k}", cyl("y", (x0 - 30 + k * 28, z0 + 28), 5, y0 - 104, y0 - 92), col)


def model() -> dict:
    parts: dict[str, list] = {}

    def add(grp, name, shp, mat):
        parts.setdefault(grp, []).append((name, shp, mat))

    benches(add)
    tester(add)
    lever(add)
    telescope(add)
    weights(add)
    small_tools(add)
    return parts


def export(path: str, tol: float = 0.2, ang: float = 0.2) -> str:
    scene = trimesh.Scene()
    for grp, items in model().items():
        for name, shp, mat in items:
            try:
                verts, tris = shp.tessellate(tol, ang)
            except Exception:
                continue
            if not tris:
                continue
            v = np.array([[p.X, p.Y, p.Z] for p in verts]) / 1000.0
            m = trimesh.Trimesh(vertices=v, faces=np.array(tris), process=False)
            c, metal, rough, alpha = MAT[mat]
            c = [((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c]
            m.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(
                name=mat, baseColorFactor=[*c, alpha], metallicFactor=metal, roughnessFactor=rough,
                alphaMode="BLEND" if alpha < 1 else "OPAQUE", doubleSided=alpha < 1))
            scene.add_geometry(m, node_name=f"{grp}__{name}", geom_name=f"{grp}__{name}")
    scene.export(path)
    return path


if __name__ == "__main__":
    print(export(sys.argv[1] if len(sys.argv) > 1 else "youngs3d.glb"))
