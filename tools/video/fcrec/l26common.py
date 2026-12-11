"""第 26 课两段共用：三个接插件（J1 3 针、J2 2 针、J3 1 针）和两条线束路径（主干 R30、分支），练习用的线库和接线表。"""
import os
import FreeCAD as App, Part
from director import L

LIB = L("type,area_mm2,od_mm,color,min_bend_factor,note\nA,0.5,2.0,红,5,练习\nB,1.0,2.0,黑,5,练习\n",
        "type,area_mm2,od_mm,color,min_bend_factor,note\nA,0.5,2.0,red,5,practice\nB,1.0,2.0,black,5,practice\n")
WL = "wire,from,to,type\nW1,J1-1,J2-1,A\nW2,J1-2,J2-2,B\nW3,J1-3,J3-1,A\n"


def files():
    d = os.path.join(os.environ.get("WQ_REC", "/tmp"), "elec")
    os.makedirs(d, exist_ok=True)
    lib, wl = os.path.join(d, L("导线库.csv", "wires.csv")), os.path.join(d, L("接线表.csv", "wirelist.csv"))
    open(lib, "w", encoding="utf-8").write(LIB)
    open(wl, "w", encoding="utf-8").write(WL)
    return lib, wl


def scene(doc, harness=False):
    from wenquest import electrical

    def plug(name, base, pins, face_dir):
        o = doc.addObject("Part::Feature", name)
        o.Shape = Part.makeBox(10, 10, 10)
        o.Placement.Base = App.Vector(*base)
        doc.recompute()
        f = [f"Face{i + 1}" for i, fc in enumerate(o.Shape.Faces)
             if (fc.normalAt(0, 0) - App.Vector(*face_dir)).Length < 1e-9][0]
        for p in pins:
            electrical.add_connection_point(o, f, p, name)
        o.ViewObject.ShapeColor = (0.85, 0.75, 0.3)
        return o

    plug("J1", (-15, -5, -5), ["1", "2", "3"], (1, 0, 0))
    plug("J2", (95, 85, -5), ["1", "2"], (0, -1, 0))
    plug("J3", (165, 35, -5), ["1"], (-1, 0, 0))
    electrical.make_route(doc, [(0, 0, 0), (100, 0, 0), (100, 80, 0)], [0, 30, 0], L("主干", "Trunk"))
    electrical.make_route(doc, [(100, 40, 0), (160, 40, 0)], None, L("分支", "Branch"))
    doc.recompute()
    if harness:
        return electrical.make_harness(doc, WL, LIB, extra_mm=10.0)
