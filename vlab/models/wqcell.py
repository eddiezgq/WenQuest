"""问渠机器人上下料工作站的三维模型（第 212 轮样板二，R16-2）：WQ-CR5 + 两台立式数控车床 + 进料、出料输送线 +
安全围栏（门开关）+ 光幕 + 操作面板与 PLC 柜。机器人沿用 wqcr5.py 的造型，法兰上换成二指气动夹爪。

坐标与 wqcr5.py 相同：机器人基座面为 z = 0，毫米，Z 向上（glb 里换成米）。站点（基座坐标，示例值）：
  进料位 IN (−560, −180)、出料位 OUT (−560, 180)：带面 z = −40；
  车床 1 卡盘 (−180, 620)、车床 2 卡盘 (−180, −620)：卡盘顶面 z = −50，前门面 y = ±420，自动门沿 +x 滑开 500 mm。
工件 Ø50 × 60（页面画），夹爪工具点在法兰 Z 175（夹在工件半高）。

分组（节点名“组__零件”）：base、link1…link6（机器人，同 wqcr5）、grip（夹爪体，link6 坐标）、fing_a、fing_b（两指，沿 y 动）、
pedestal、lathe1、lathe1_door、lathe1_chuck（转）、lathe2…、conv_in、conv_out、belt_in、belt_out、fence、fence_door（沿 y 滑）、
curtain、panel。造型是问渠自己的，不仿任何品牌。

    python vlab/models/wqcell.py out.glb
"""
from __future__ import annotations

import math
import sys

import numpy as np
import trimesh
from cnc5ax import box, cyl, rbox
from wqcr5 import MAT as MAT0
from wqcr5 import robot

MAT = dict(MAT0, **{
    "mesh": ((0.16, 0.17, 0.18), 0.4, 0.6, 0.28),          # 围栏网板（透过去看得见里面）
    "belt": ((0.10, 0.11, 0.12), 0.0, 0.85, 1.0),
    "curtain_beam": ((0.95, 0.15, 0.10), 0.0, 0.3, 1.0),
})
FLOOR = -730.0
CHUCK = {"lathe1": (-180.0, 620.0), "lathe2": (-180.0, -620.0)}
CHUCK_TOP = -50.0
BELT_Z = -40.0
STATIONS = {"IN": (-560.0, -180.0), "OUT": (-560.0, 180.0)}


def gripper(add):
    """二指平行气动夹爪：法兰面 z = 90（link6 坐标），工具点 z = 265（法兰 + 175）"""
    add("grip", "adapter", cyl("z", (0, 0), 34, 90, 102), "alu")
    add("grip", "body", rbox(-44, 44, -36, 36, 102, 162, rv=6, r=3), "cap")
    add("grip", "rail", box(-30, 30, -48, 48, 162, 176, 2), "steel")
    add("grip", "valve", box(-44, -30, -20, 20, 112, 150, 2), "accent")
    add("grip", "sensor", cyl("x", (24, 130), 5, 44, 60), "steel_dark")
    for s, g in ((1, "fing_a"), (-1, "fing_b")):          # 张开位置：内面在 y = ±40（夹紧时页面把它们挪到 ±25）
        y0, y1 = (40, 54) if s > 0 else (-54, -40)
        add(g, "jaw", box(-16, 16, y0, y1, 170, 296, 2), "alu")
        add(g, "pad", box(-12, 12, (y0 - 2) if s > 0 else y1, y0 if s > 0 else (y1 + 2), 240, 290), "rubber")


def pedestal(add):
    add("pedestal", "column", box(-160, 160, -160, 160, FLOOR + 30, -26), "iron")
    add("pedestal", "top", box(-220, 220, -220, 220, -26, 0, 3), "steel")
    add("pedestal", "foot", box(-300, 300, -300, 300, FLOOR, FLOOR + 30, 4), "iron")
    for x in (-260, 260):
        for y in (-260, 260):
            add("pedestal", f"anchor_{x}_{y}", cyl("z", (x, y), 13, FLOOR + 30, FLOOR + 42), "steel_dark")


def lathe(add, g, s):
    """立式数控车床（s = +1 在 +y，−1 在 −y）：前门面 y = s·420；卡盘轴竖直"""
    cx, cy = CHUCK[g]
    f = 420.0 * s                       # 前门面
    back = 1300.0 * s
    y0, y1 = sorted((f, back))
    add(g, "base", box(-720, 420, y0, y1, FLOOR, FLOOR + 90, 4), "shell_dark")
    # 机身：四面钣金，前面开门洞（x −430…70，z −230…380）
    add(g, "body_back", rbox(-720, 420, *sorted((back - 60 * s, back)), FLOOR + 90, 1250, rv=10, r=4), "shell")
    add(g, "body_left", box(-720, -660, y0, y1, FLOOR + 90, 1250), "shell")
    add(g, "body_right", box(360, 420, y0, y1, FLOOR + 90, 1250), "shell")
    add(g, "roof", rbox(-720, 420, y0, y1, 1190, 1250, rv=10, r=6), "shell")
    fy0, fy1 = sorted((f, f + 40 * s))
    add(g, "front_low", box(-660, 360, fy0, fy1, FLOOR + 90, -230), "shell")
    add(g, "front_high", box(-660, 360, fy0, fy1, 380, 1190), "shell")
    add(g, "front_left", box(-660, -430, fy0, fy1, -230, 380), "shell")
    add(g, "front_right", box(70, 360, fy0, fy1, -230, 380), "shell")
    add(g, "band", box(-721, 421, *sorted((f - 1 * s, f + 41 * s)), 1100, 1120), "accent")
    add(g, "label", box(-600, -440, *sorted((f - 1.5 * s, f)), 1000, 1060), "label")
    # 内腔：不锈钢护板、主轴座、卡盘（单独一组，加工时转）、刀塔
    add(g, "cavity_floor", box(-640, 340, *sorted((f + 40 * s, back - 60 * s)), -260, -230), "inox")
    add(g, "spindle", cyl("z", (cx, cy), 120, -230, -110), "steel_dark")
    add(g + "_chuck", "chuck", cyl("z", (cx, cy), 95, -110, CHUCK_TOP - 18), "steel")
    add(g + "_chuck", "chuck_face", cyl("z", (cx, cy), 88, CHUCK_TOP - 18, CHUCK_TOP - 12), "steel_dark")
    for k in range(3):
        a = math.radians(90 + 120 * k)
        jx, jy = cx + 52 * math.cos(a), cy + 52 * math.sin(a)
        add(g + "_chuck", f"jaw_{k}", box(jx - 14, jx + 14, jy - 14, jy + 14, CHUCK_TOP - 12, CHUCK_TOP + 18, 2), "steel")
    add(g, "turret", cyl("z", (cx + 300, cy + 40 * s), 70, -230, 120), "paint_mid")
    add(g, "turret_head", cyl("x", (cy + 40 * s, 160), 80, cx + 250, cx + 330), "steel_dark")
    add(g, "tool", box(cx + 120, cx + 250, cy + 30 * s - 12, cy + 30 * s + 12, 140, 170, 2), "steel")
    # 自动门（单独一组，沿 +x 滑开 500）：门框 + 观察窗
    dy0, dy1 = sorted((f - 22 * s, f - 4 * s))
    add(g + "_door", "frame", rbox(-450, 90, dy0, dy1, -250, 400, rv=4, r=2), "shell_dark")
    add(g + "_door", "window", box(-410, 50, *sorted((f - 24 * s, f - 2 * s)), -190, 340), "window")
    add(g + "_door", "handle", box(60, 76, *sorted((f - 40 * s, f - 22 * s)), 0, 160, 3), "steel")
    add(g, "door_rail", box(-460, 620, *sorted((f - 30 * s, f - 4 * s)), 400, 420), "steel_dark")
    # 操作箱（侧前方）、三色灯
    add(g, "ctrl_box", rbox(130, 340, *sorted((f - 90 * s, f)), 0, 620, rv=8, r=4), "shell_dark")
    add(g, "ctrl_screen", box(160, 310, *sorted((f - 92 * s, f - 89 * s)), 330, 560), "screen")
    for i, m in enumerate(("red", "warn", "green")):
        add(g, f"tower_{m}", cyl("z", (300, back - 200 * s), 34, 1250 + 70 * i, 1250 + 70 * i + 60), m)
    add(g, "tower_pole", cyl("z", (300, back - 200 * s), 12, 1250, 1260 + 210), "steel_dark")


def conveyor(add, name, y):
    """皮带输送线：x −1700…−480，带宽 160，带面 z = −40；末端挡板与对射光电"""
    x0, x1 = -1700.0, -480.0
    belt = "belt_" + name.split("_")[1]
    add(belt, "belt", box(x0 + 40, x1 - 20, y - 80, y + 80, BELT_Z - 8, BELT_Z), "belt")
    for s in (-1, 1):
        add(name, f"side_{s}", box(x0, x1, y + s * 90 - 6, y + s * 90 + 6, BELT_Z - 70, BELT_Z + 22, 2), "alu")
    for xr in (x0 + 40, x1 - 20):
        add(name, f"roller_{int(xr)}", cyl("y", (xr, BELT_Z - 22), 22, y - 84, y + 84), "steel")
    for xl in (x0 + 80, (x0 + x1) / 2, x1 - 80):
        for s in (-1, 1):
            add(name, f"leg_{int(xl)}_{s}", box(xl - 20, xl + 20, y + s * 70 - 20, y + s * 70 + 20, FLOOR, BELT_Z - 70), "alu")
        add(name, f"cross_{int(xl)}", box(xl - 15, xl + 15, y - 70, y + 70, FLOOR + 150, FLOOR + 180), "alu")
    add(name, "motor", cyl("y", (x0 + 40, BELT_Z - 22), 40, y + 96, y + 220), "accent")
    xs = STATIONS["IN" if "in" in name else "OUT"][0]
    if "in" in name:                                   # 进料线末端挡板：工件（半径 25）靠上去时中心正好在进料位
        add(name, "stop", box(xs + 25, xs + 37, y - 90, y + 90, BELT_Z, BELT_Z + 40, 2), "steel_dark")
    for s in (-1, 1):
        mat = "warn" if s > 0 else "steel_dark"            # 发射端黄、接收端深灰
        add(name, f"sensor_{s}", box(xs - 12, xs + 12, y + s * 100 - 10, y + s * 100 + 10, BELT_Z + 10, BELT_Z + 50, 2), mat)


def fence(add):
    """安全围栏：x −1150…950、y −1400…1400；前面输送线口（y −320…320）装光幕，后面滑门"""
    X0, X1, Y0, Y1, H = -1150.0, 950.0, -1400.0, 1400.0, FLOOR + 1800
    posts = [(X0, Y0), (X0, -700), (X0, -320), (X0, 320), (X0, 700), (X0, Y1), (-100, Y0), (-100, Y1),
             (X1, Y0), (X1, -900), (X1, -450), (X1, 450), (X1, 900), (X1, Y1)]
    for i, (x, y) in enumerate(posts):
        add("fence", f"post_{i}", box(x - 25, x + 25, y - 25, y + 25, FLOOR, H, 2), "warn")
        add("fence", f"foot_{i}", box(x - 60, x + 60, y - 60, y + 60, FLOOR, FLOOR + 8), "steel_dark")

    def panel(k, a, b, along_x, c):
        lo, hi = sorted((a, b))
        if along_x:
            add("fence", f"mesh_{k}", box(lo + 25, hi - 25, c - 3, c + 3, FLOOR + 150, H - 50), "mesh")
            for z in (FLOOR + 150, H - 50):
                add("fence", f"rail_{k}_{int(z)}", box(lo + 25, hi - 25, c - 12, c + 12, z - 12, z + 12), "warn")
        else:
            add("fence", f"mesh_{k}", box(c - 3, c + 3, lo + 25, hi - 25, FLOOR + 150, H - 50), "mesh")
            for z in (FLOOR + 150, H - 50):
                add("fence", f"rail_{k}_{int(z)}", box(c - 12, c + 12, lo + 25, hi - 25, z - 12, z + 12), "warn")
    for k, (a, b) in enumerate(((Y0, -700), (-700, -320), (320, 700), (700, Y1))):
        panel(f"f{k}", a, b, False, X0)
    for k, (a, b) in enumerate(((Y0, -900), (-900, -450), (450, 900), (900, Y1))):
        panel(f"b{k}", a, b, False, X1)
    for k, (a, b) in enumerate(((X0, -100), (-100, X1))):
        panel(f"l{k}", a, b, True, Y0)
        panel(f"r{k}", a, b, True, Y1)
    # 滑门（关着时在 y −450…450），门开关
    add("fence_door", "frame", box(X1 + 30, X1 + 50, -425, 425, FLOOR + 40, H - 30, 2), "warn")
    add("fence_door", "mesh", box(X1 + 37, X1 + 43, -400, 400, FLOOR + 150, H - 80), "mesh")
    add("fence_door", "handle", box(X1 + 50, X1 + 70, 300, 330, FLOOR + 900, FLOOR + 1100, 3), "steel_dark")
    add("fence", "door_switch", box(X1 - 20, X1 + 25, 455, 490, FLOOR + 950, FLOOR + 1050, 3), "red")
    add("fence", "door_track", box(X1 + 25, X1 + 60, -450, 1300, H - 30, H), "steel_dark")
    # 光幕：两根立柱，红色光束窗（光束最低一束在带面以上，输送线上的工件从下面过）
    for s in (-1, 1):
        add("curtain", f"col_{s}", rbox(X0 - 50, X0 - 10, s * 350 - 20, s * 350 + 20, FLOOR + 60, FLOOR + 1650, rv=4, r=2), "cap")
        add("curtain", f"window_{s}", box(X0 - 52, X0 - 8, s * 350 - (21 if s > 0 else -19), s * 350 - (19 if s > 0 else -21),
                                          BELT_Z + 120, FLOOR + 1600), "curtain_beam")
        add("curtain", f"base_{s}", box(X0 - 70, X0 + 10, s * 350 - 40, s * 350 + 40, FLOOR, FLOOR + 60, 3), "steel_dark")


def panel(add):
    """操作面板 + PLC 柜（围栏外，前面左侧）"""
    x, y = -1450.0, 900.0
    add("panel", "cabinet", rbox(x - 200, x + 200, y - 300, y + 300, FLOOR, FLOOR + 1500, rv=10, r=4), "shell")
    add("panel", "plinth", box(x - 200, x + 200, y - 300, y + 300, FLOOR, FLOOR + 100), "shell_dark")
    add("panel", "desk", rbox(x + 200, x + 380, y - 260, y + 260, FLOOR + 900, FLOOR + 1060, rv=6, r=4), "shell_dark")
    add("panel", "hmi", box(x + 382, x + 385, y - 160, y + 160, FLOOR + 1150, FLOOR + 1400), "screen")
    add("panel", "hmi_bezel", box(x + 200, x + 382, y - 180, y + 180, FLOOR + 1130, FLOOR + 1420, 3), "cap")
    for i, m in enumerate(("green", "red", "accent")):
        add("panel", f"btn_{m}", cyl("x", (y - 150 + 100 * i, FLOOR + 1000), 22, x + 380, x + 395), m)
    add("panel", "estop", cyl("x", (y + 200, FLOOR + 1000), 30, x + 380, x + 400), "red")
    add("panel", "estop_ring", cyl("x", (y + 200, FLOOR + 1000), 42, x + 380, x + 386), "warn")


def model() -> dict:
    g: dict[str, list] = {}

    def add(grp, name, shp, mat):
        g.setdefault(grp, []).append((name, shp, mat))
    robot(add)
    g.pop("smr", None)                   # no tracker ball here: the gripper is on the flange
    gripper(add)
    pedestal(add)
    lathe(add, "lathe1", 1)
    lathe(add, "lathe2", -1)
    conveyor(add, "conv_in", STATIONS["IN"][1])
    conveyor(add, "conv_out", STATIONS["OUT"][1])
    fence(add)
    panel(add)
    return g


def export(path: str, tol: float = 0.3, ang: float = 0.3) -> str:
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
    print(export(sys.argv[1] if len(sys.argv) > 1 else "wqcell.glb"))
