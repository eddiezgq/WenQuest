"""第 14 课 新功能（第二版）：包覆——R20 圆柱，弧向 30 × 轴向 20 的框绕到圆柱面上凸起 2 → +1260（不是 1200：外圈更宽）。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2

V = App.Vector


def script(d):
    yield d.skip(True)
    doc, body = v2.new_part()
    cyl = body.newObject("PartDesign::AdditiveCylinder", L("圆柱", "Cylinder"))
    cyl.Radius, cyl.Height = 20, 30
    sk = body.newObject("Sketcher::SketchObject", L("包覆草图", "WrapSketch"))
    sk.MapMode = "Deactivated"
    sk.Placement = App.Placement(V(0, 25, 0), App.Rotation(V(1, 0, 0), 90))
    pts = [V(-15, 5, 0), V(15, 5, 0), V(15, 25, 0), V(-15, 25, 0)]
    for i in range(4):
        sk.addGeometry(Part.LineSegment(pts[i], pts[(i + 1) % 4]))
    doc.recompute()
    v0 = cyl.Shape.Volume
    Gui.runCommand("Std_ViewIsometric"); Gui.ActiveDocument.ActiveView.fitAll()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("R20 的圆柱，旁边一个平行于轴的草图：弧向 30 × 轴向 20 的框", "An R20 cylinder and, beside it, a sketch parallel to the axis: a 30 × 20 frame"))
    yield 2800
    yield d.say(L("选圆柱面，再按住 Ctrl 在设计树里点草图", "Select the cylinder face, then Ctrl-click the sketch in the tree"))
    fi = [i + 1 for i, f in enumerate(cyl.Shape.Faces) if isinstance(f.Surface, Part.Cylinder)][0]
    yield from v2.pick(d, cyl, "Face%d" % fi, at=V(14.1421, -14.1421, 15))
    p = d.tree_item(sk.Label)
    yield d.move(p, 700); d.click(p, mods=Qt.ControlModifier); yield 700
    yield d.say(L("〔特征 → 变形 → 包覆〕：方式 0（凸起），厚度 2", "Features → Deform → Wrap: mode 0 (emboss), thickness 2"))
    yield from d.rb("WQ_Wrap")
    yield from v2.wait_dialog(d)
    yield from v2.fill(d, [0, 2])
    yield from v2.press(d)
    yield 2000
    wr = [o for o in body.Group if getattr(o, "WQType", "") == "WQWrap"][-1]
    sk.Visibility = False
    v2.check("emboss +1260", wr.Shape.Volume - v0, 1260, 1e-6)
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.say(L("体积多了 1260，不是 2 × 30 × 20 = 1200：凸起的外圈比贴着的那圈宽", "Volume +1260, not 2 × 30 × 20 = 1200: an emboss is wider on the outside"))
    yield 3000
    yield d.say(L("手算：转角 30/20 = 1.5 弧度，½ × 1.5 × (22² − 20²) × 20 = 1260", "By hand: angle 30/20 = 1.5 rad, ½ × 1.5 × (22² − 20²) × 20 = 1260"))
    yield 3500


def main():
    d = Director()
    d.run(script(d))


boot(main)
