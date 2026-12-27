"""问渠 WQ-CR5 六轴协作机器人与整机标定工位的三维模型（第 212 轮样板二）。

几何取工厂标定用的名义 DH（factory/digital/sim/calib.py，示例值）：d1 150、a2 −400、a3 −360、d4 120、d5 100、d6 90 mm，
α = 90°、0、0、90°、−90°、0。每个连杆画在它自己的关节坐标系里（DH 坐标系 i−1 绕 z 转 θi 之后、还没做 Tz·Tx·Rx
的那个坐标系：关节 i 的轴是 z、原点在关节上；下一关节在 (ai, 0, di)，轴向 (0, −sin αi, cos αi)）。页面按 DH 逐级摆放。

分组（节点名“组__零件”）：base、link1…link6（随关节转）、smr（靶球座，装在法兰上，link6 的坐标）、
stand（标定底座）、ctrl（控制柜与示教器挂架）、trk_base（跟踪仪三脚架与控制箱）、trk_yoke（绕竖轴转）、trk_head（绕横轴转）。
造型是问渠自己的：白色连杆、浅灰关节模组、深灰端盖、蓝色状态灯环；不仿任何品牌。毫米，Z 向上；glb 里换成米。

    python vlab/models/wqcr5.py out.glb
"""
from __future__ import annotations

import math
import sys

import numpy as np
import trimesh
from build123d import Align, Cylinder, Pos, Rot, Sphere
from cnc5ax import MAT, box, cyl, rbox

MAT = dict(MAT, **{
    "body": ((0.93, 0.94, 0.94), 0.05, 0.32, 1.0),       # 连杆、外壳：白
    "module": ((0.78, 0.80, 0.82), 0.25, 0.35, 1.0),     # 关节模组外壳：浅灰
    "cap": ((0.22, 0.24, 0.26), 0.3, 0.4, 1.0),          # 端盖：深灰
    "ring": ((0.10, 0.55, 0.95), 0.0, 0.25, 1.0),        # 状态灯环：蓝
    "alu": ((0.80, 0.82, 0.85), 0.9, 0.3, 1.0),
    "iron": ((0.28, 0.30, 0.32), 0.5, 0.5, 1.0),
    "smr": ((0.85, 0.86, 0.88), 1.0, 0.08, 1.0),
    "tripod": ((0.12, 0.13, 0.14), 0.4, 0.5, 1.0),
    "lens": ((0.05, 0.08, 0.12), 0.6, 0.05, 1.0),
})

DH = [  # a, alpha, d (mm, rad)
    (0.0, math.pi / 2, 150.0), (-400.0, 0.0, 0.0), (-360.0, 0.0, 0.0),
    (0.0, math.pi / 2, 120.0), (0.0, -math.pi / 2, 100.0), (0.0, 0.0, 90.0),
]
MOD = {"L": (68.0, 150.0), "M": (56.0, 124.0), "S": (46.0, 104.0)}     # 关节模组：半径、长度
SIZE = ("L", "L", "M", "S", "S", "S")
STAND_H = 730.0        # 标定底座高：机器人基座面离地 730 mm
FLOOR = -STAND_H


def rod(p0, p1, r):
    """两点之间的圆杆"""
    d = np.subtract(p1, p0)
    L = float(np.linalg.norm(d))
    th = math.degrees(math.acos(d[2] / L))
    ph = math.degrees(math.atan2(d[1], d[0]))
    return Pos(*p0) * Rot(0, 0, ph) * Rot(0, th, 0) * Cylinder(r, L, align=(Align.CENTER, Align.CENTER, Align.MIN))


def module(add, grp, size, z0=None, ring=True):
    """关节模组：圆柱壳 + 两端深灰端盖 + 一端蓝色灯环（轴向为 z，居中于原点）"""
    r, L = MOD[size]
    z0 = -L / 2 if z0 is None else z0
    add(grp, f"mod_{size}", cyl("z", (0, 0), r, z0 + 8, z0 + L - 8), "module")
    add(grp, "cap_a", cyl("z", (0, 0), r - 3, z0, z0 + 8), "cap")
    add(grp, "cap_b", cyl("z", (0, 0), r - 3, z0 + L - 8, z0 + L), "cap")
    if ring:
        add(grp, "ring", cyl("z", (0, 0), r + 0.6, z0 + L - 14, z0 + L - 10), "ring")


def tube_x(add, grp, name, r, x0, x1, z=0.0):
    """沿 x 的连杆铝管（白色），两头带收口"""
    lo, hi = min(x0, x1), max(x0, x1)
    add(grp, name, cyl("x", (0, z), r, lo, hi), "body")
    add(grp, name + "_band_a", cyl("x", (0, z), r + 2, lo, lo + 10), "cap")
    add(grp, name + "_band_b", cyl("x", (0, z), r + 2, hi - 10, hi), "cap")


def robot(add):
    # 基座：安装法兰 + 接线盒（不动）
    add("base", "flange", cyl("z", (0, 0), 92, 0, 14), "cap")
    add("base", "housing", cyl("z", (0, 0), 78, 14, 44), "body")
    add("base", "connector", box(-30, 30, -96, -70, 16, 42, 4), "cap")
    add("base", "connector_plug", cyl("y", (0, 29), 9, -112, -96), "steel_dark")
    # link1：J1 模组竖放（灯环在下沿），上面的肩座托着 J2（J2 轴沿 link1 的 −y）
    add("link1", "j1_ring", cyl("z", (0, 0), 72, 44, 48), "ring")
    add("link1", "j1_mod", cyl("z", (0, 0), 70, 48, 96), "module")
    add("link1", "saddle", cyl("z", (0, 0), 62, 96, 118), "body")
    # link2：J2 模组（轴 z）+ 上臂管到 J3（−400, 0）
    module(add, "link2", "L")
    tube_x(add, "link2", "upper_arm", 46, -332, -66)
    # link3：J3 模组 + 前臂管到 J4（−360, 0）
    module(add, "link3", "M")
    tube_x(add, "link3", "forearm", 38, -310, -54)
    # link4：J4 模组（轴 z）+ 腕 1 向 +z 到 J5（0, 0, 120，轴 −y）
    module(add, "link4", "S")
    add("link4", "wrist1", cyl("z", (0, 0), 44, 50, 120 - 46), "body")
    # link5：J5 模组 + 腕 2 向 +z 到 J6（0, 0, 100，轴 +y）
    module(add, "link5", "S")
    add("link5", "wrist2", cyl("z", (0, 0), 44, 50, 100 - 46), "body")
    # link6：J6 模组 + 法兰（z 90 为法兰面）
    module(add, "link6", "S", z0=-52, ring=True)
    add("link6", "flange_neck", cyl("z", (0, 0), 36, 52, 84), "cap")
    add("link6", "flange", cyl("z", (0, 0), 32, 84, 90), "alu")
    for k in range(4):
        a = math.radians(45 + 90 * k)
        add("link6", f"flange_bolt_{k}", cyl("z", (25 * math.cos(a), 25 * math.sin(a)), 2.6, 89, 91), "steel_dark")
    # 靶球座：工具点在法兰坐标 (50, 0, 100)（calib.TOOL），法兰面 z = 90 → 这里 z = 90 + 100
    add("smr", "adapter", box(-12, 62, -14, 14, 90, 102, 3), "alu")
    add("smr", "post", cyl("z", (50, 0), 9, 102, 168), "steel")
    add("smr", "nest", cyl("z", (50, 0), 15, 160, 172), "iron")
    add("smr", "ball", Pos(50, 0, 190) * Sphere(19.05), "smr")


def station(add):
    # 标定底座：焊接钢立柱 + 顶板 + 地脚
    add("stand", "column", box(-170, 170, -170, 170, FLOOR + 40, -30), "iron")
    add("stand", "top", box(-260, 260, -260, 260, -30, 0, 3), "steel")
    add("stand", "foot", box(-320, 320, -320, 320, FLOOR, FLOOR + 40, 4), "iron")
    for x in (-280, 280):
        for y in (-280, 280):
            add("stand", f"anchor_{x}_{y}", cyl("z", (x, y), 14, FLOOR + 40, FLOOR + 52), "steel_dark")
    add("stand", "plate_label", box(-120, 120, -171, -169, -300, -200), "label")
    # 机器人控制柜 + 示教器挂架
    add("ctrl", "cabinet", rbox(-1050, -650, 250, 650, FLOOR, FLOOR + 900, rv=10, r=4), "body")
    add("ctrl", "cabinet_band", box(-1051, -649, 249, 651, FLOOR + 840, FLOOR + 850), "ring")
    add("ctrl", "estop", cyl("y", (-850, FLOOR + 760), 20, 236, 250), "red")
    add("ctrl", "estop_ring", cyl("y", (-850, FLOOR + 760), 30, 244, 250), "warn")
    add("ctrl", "switch", cyl("y", (-960, FLOOR + 760), 16, 238, 250), "cap")
    add("ctrl", "pendant_hook", box(-760, -700, 236, 250, FLOOR + 600, FLOOR + 700), "cap")
    add("ctrl", "pendant", rbox(-800, -660, 220, 248, FLOOR + 480, FLOOR + 700, rv=0, r=8), "cap")
    add("ctrl", "pendant_screen", box(-788, -672, 218, 221, FLOOR + 560, FLOOR + 690), "screen")
    add("ctrl", "cable", cyl("y", (-730, FLOOR + 470), 8, 220, 600), "rubber")
    # 激光跟踪仪：三脚架 + 控制箱（不动）、叉架（绕竖轴转）、测头（绕横轴转）；测头中心在 (1800, −900, 870)
    TX, TY, TZ = 1800.0, -900.0, 870.0
    add("trk_base", "column", cyl("z", (TX, TY), 28, FLOOR + 620, TZ - 230), "tripod")
    add("trk_base", "crank", cyl("x", (TY, TZ - 300), 10, TX + 28, TX + 70), "steel_dark")
    for k in range(3):
        a = math.radians(90 + 120 * k)
        fx, fy = TX + 520 * math.cos(a), TY + 520 * math.sin(a)
        add("trk_base", f"leg_{k}", rod((TX + 40 * math.cos(a), TY + 40 * math.sin(a), FLOOR + 630), (fx, fy, FLOOR + 12), 13), "tripod")
        add("trk_base", f"foot_{k}", cyl("z", (fx, fy), 22, FLOOR, FLOOR + 14), "rubber")
        add("trk_base", f"brace_{k}", rod((TX, TY, FLOOR + 330), ((TX + fx) / 2, (TY + fy) / 2, FLOOR + 330), 6), "steel_dark")
    add("trk_base", "spider", cyl("z", (TX, TY), 70, FLOOR + 610, FLOOR + 660), "tripod")
    add("trk_base", "mount", cyl("z", (TX, TY), 80, TZ - 230, TZ - 200), "cap")
    add("trk_base", "controller", rbox(TX + 300, TX + 650, TY + 120, TY + 330, FLOOR, FLOOR + 220, rv=8, r=4), "cap")
    add("trk_base", "controller_led", box(TX + 310, TX + 350, TY + 119, TY + 121, FLOOR + 190, FLOOR + 200), "green")
    add("trk_yoke", "turntable", cyl("z", (TX, TY), 95, TZ - 200, TZ - 160), "body")
    for s in (-1, 1):
        add("trk_yoke", f"arm_{s}", rbox(TX - 45, TX + 45, TY + s * 95 - 18, TY + s * 95 + 18, TZ - 165, TZ + 40, rv=12, r=4), "body")
    add("trk_yoke", "badge", box(TX - 30, TX + 30, TY - 114, TY - 112, TZ - 120, TZ - 100), "ring")
    add("trk_head", "head", cyl("y", (TX, TZ), 72, TY - 78, TY + 78), "body")
    add("trk_head", "head_cap", cyl("y", (TX, TZ), 74, TY - 80, TY - 70), "cap")
    add("trk_head", "lens_barrel", cyl("x", (TY, TZ), 34, TX - 92, TX - 60), "cap")
    add("trk_head", "lens", cyl("x", (TY, TZ), 26, TX - 96, TX - 91), "lens")
    add("trk_head", "camera", cyl("x", (TY + 50, TZ + 40), 10, TX - 82, TX - 60), "lens")


def model() -> dict:
    groups = ("base", "link1", "link2", "link3", "link4", "link5", "link6", "smr", "stand", "ctrl", "trk_base", "trk_yoke", "trk_head")
    g: dict[str, list] = {k: [] for k in groups}

    def add(grp, name, shp, mat):
        g[grp].append((name, shp, mat))
    robot(add)
    station(add)
    return g


TRACKER = (1800.0, -900.0, 870.0)       # 跟踪仪测头中心（基座坐标，mm）


def export(path: str, tol: float = 0.25, ang: float = 0.25) -> str:
    scene = trimesh.Scene()
    for grp, parts in model().items():
        for name, shp, mat in parts:
            verts, tris = shp.tessellate(tol, ang)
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
    print(export(sys.argv[1] if len(sys.argv) > 1 else "wqcr5.glb"))
