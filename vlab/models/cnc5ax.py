"""示例摇篮式五轴加工中心的三维模型（第 210 轮样板一）：外形按教学用的示意比例，碰撞部件与问渠 CAM 机床文件
EX-5AX-AC 一致（床身、左右支架、立柱、摇篮、回转台、主轴端、主轴头的包络都包住或等于机床文件里的方块和圆柱）。
按运动分组导出 glb（节点名“组__零件”，three.js 会去掉名字里的“/”）：
base（不动）、xslide（随 X）、yram（随 X、Y）、head（随 X、Y、Z）、cradle（随 A）、table（随 C）。
坐标与机床文件相同：毫米，Z 向上；glb 里换成米。示例机床，不仿任何品牌外观。

    python vlab/models/cnc5ax.py out.glb
"""
from __future__ import annotations

import sys

import numpy as np
import trimesh
from build123d import Align, Box, Cylinder, Pos, Rot, fillet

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


def model() -> dict:
    g: dict[str, list] = {k: [] for k in ("base", "xslide", "yram", "head", "cradle", "table")}
    add = lambda grp, name, shp, mat: g[grp].append((name, shp, mat))   # noqa: E731
    # ---- 床身：铸件，前面排屑槽，四角调平脚
    bed = box(-450, 450, -400, 900, -560, -330, 15)
    bed = bed - box(-380, 380, -400, -250, -400, -330)            # 前面排屑槽
    add("base", "bed", bed, "paint_mid")
    add("base", "chip_trough", box(-380, 380, -398, -252, -400, -392), "steel_dark")
    for x in (-410, 410):
        for y in (-360, 860):
            add("base", f"foot_{x}_{y}", cyl("z", (x, y), 35, -600, -560), "steel_dark")
    add("base", "plinth", box(-470, 470, -420, 920, -580, -560, 5), "paint_dark")
    # ---- 摇篮支架（左：轴承座；右：A 轴电机与减速器）
    for s in (-1, 1):
        x0, x1 = (-385, -270) if s < 0 else (270, 385)
        t = box(x0, x1, -150, 150, -330, -100, 10) + cyl("x", (0, -100), 150, x0, x1)
        add("base", f"tower_{'l' if s < 0 else 'r'}", t, "paint_mid")
        c0, c1 = ((x0 - 12), x0) if s < 0 else (x1, x1 + 12)
        add("base", f"bearing_cap_{'l' if s < 0 else 'r'}", cyl("x", (0, -100), 95, c0, c1), "steel")
    add("base", "a_gearbox", cyl("x", (0, -100), 105, 397, 470), "paint_dark")
    add("base", "a_motor", cyl("x", (0, -100), 80, 470, 640), "paint_dark")
    add("base", "a_motor_cap", cyl("x", (0, -100), 70, 640, 655), "accent")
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
    # ---- 防护罩：下部钣金围挡、立柱两侧框架与玻璃、操作箱支臂
    add("base", "apron_front", box(-700, 700, -620, -600, -560, -250, 3), "paint_dark")
    for s in (-1, 1):
        xa = 700 * s
        add("base", f"side_panel_{s}", box(min(xa, xa + 20 * s), max(xa, xa + 20 * s), -620, 960, -560, -250, 3), "paint_dark")
        add("base", f"side_glass_{s}", box(min(xa, xa + 8 * s), max(xa, xa + 8 * s), -600, 940, -250, 1300), "glass")
        for y in (-610, 950):
            add("base", f"post_{s}_{y}", box(min(xa, xa + 40 * s), max(xa, xa + 40 * s), y - 20, y + 20, -560, 1340, 4), "paint_dark")
    add("base", "roof_frame", box(-740, 740, -630, 970, 1320, 1360, 4), "paint_dark")
    add("base", "door_glass", box(-680, 680, -612, -604, -250, 1300), "glass")
    add("base", "door_rail", box(-700, 700, -630, -600, 1290, 1320, 3), "paint_dark")
    for x in (-690, 690):
        add("base", f"door_post_{x}", box(x - 15, x + 15, -625, -605, -250, 1300, 3), "paint_dark")
    add("base", "door_handle", box(-60, -30, -650, -625, 300, 700, 8), "steel")
    add("base", "panel_arm", box(760, 800, -560, -520, -250, 600, 4), "steel_dark")
    add("base", "panel_box", box(760, 1100, -600, -540, 600, 1180, 12), "paint_dark")
    add("base", "panel_screen", box(790, 1070, -606, -598, 860, 1150), "screen")
    add("base", "panel_keys", box(790, 1070, -604, -598, 640, 840), "steel_dark")
    add("base", "estop_base", cyl("y", (1040, 680), 30, -615, -600), "warn")
    add("base", "estop", cyl("y", (1040, 680), 22, -635, -615), "red")
    # 三色灯与照明灯
    for k, m in enumerate(("red", "warn", "green")):
        add("base", f"tower_light_{k}", cyl("z", (650, 900), 35, 1360 + 70 * k, 1425 + 70 * k), m)
    add("base", "tower_pole", cyl("z", (650, 900), 12, 1360, 1580), "steel_dark")
    add("base", "work_light", cyl("x", (-300, 1250), 30, -500, -200), "lamp")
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
    add("head", "head_plate", box(-152, 152, -152, -146, 600, 880, 4), "accent")
    add("head", "spindle_motor", cyl("z", (0, 60), 95, 900, 1040), "paint_dark")
    add("head", "motor_ring", cyl("z", (0, 60), 98, 1000, 1012), "accent")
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
