"""第 13 课 新功能（第二版）：曲面页——草图圆绕轴转一圈 → 圆环面（帕普斯：2π·30 × 2π·10 = 11843.525）；
〔曲面 → 曲率〕按高斯曲率上色（外圈 1/400、内圈 −1/200）；〔曲面 → 斑马纹〕。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import steps, v2

V = App.Vector


def ask_ok(d, value=None, item=None):
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QInputDialog))
    yield 600
    dlg = v2.modal()
    if item is not None:
        yield from steps.combo_pick(d, dlg.findChild(QtWidgets.QComboBox), item)
    if value is not None:
        yield from v2.fill(d, [value], dlg)
    yield from v2.press(d, dlg)
    yield 1500


def script(d):
    yield d.skip(True)
    doc = App.newDocument(L("曲面", "Surfaces"))
    sk = doc.addObject("Sketcher::SketchObject", L("圆", "Ring"))
    sk.Placement = App.Placement(V(0, 0, 0), App.Rotation(V(1, 0, 0), 90))
    g = Part.Circle(V(30, 0, 0), V(0, -1, 0), 10)
    g.transform(sk.Placement.inverse().toMatrix())
    sk.addGeometry(g)
    doc.recompute()
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("曲面命令都在〔曲面〕一页上。XZ 面上一个半径 10 的圆，圆心离 Z 轴 30", "Surface commands are all on the Surfaces tab. A radius 10 circle in XZ, centre 30 from the Z axis"))
    yield from d.rb_tab("surface")
    yield 1500
    yield d.say(L("选草图，〔曲面 → 旋转曲面〕，角度 360°", "Select the sketch, Surfaces → Revolved Surface, angle 360°"))
    yield from v2.tree_click(d, sk.Label)
    yield from d.rb("WQ_RevolvedSurface")
    yield from ask_ok(d, 360)
    t = [o for o in doc.Objects if o is not sk and hasattr(o, "Shape") and o.Shape.Faces][-1]
    v2.iso_fit()
    v2.check("torus area 11843.525", t.Shape.Area, 2 * math.pi * 30 * 2 * math.pi * 10, 1e-6)
    v2.check_eq("surface, no solid", len(t.Shape.Solids), 0)
    yield d.say(L("得到圆环面：面积 2π·30 × 2π·10 = 11843.525（帕普斯定理）", "A torus surface: area 2π·30 × 2π·10 = 11843.525 (Pappus)"))
    yield 3000
    yield d.say(L("选它，〔曲面 → 曲率〕选“高斯曲率”：外圈正、内圈负，色标写最大最小值", "Select it, Surfaces → Curvature, “Gaussian”: positive outside, negative inside, with min and max on the scale"))
    yield from v2.tree_click(d, t.Label)
    yield from d.rb("WQ_Curvature")
    yield from ask_ok(d, item=L("高斯", "Gaussian"))
    yield 3500
    from wenquest import surfeval
    f = t.Shape.Faces[0]
    for pt, want in ((V(40, 0, 0), 1 / 400), (V(20, 0, 0), -1 / 200)):
        g_ = surfeval.curvature(f, pt, "Gauss")
        v2.check("gauss at %g" % pt.x, abs(g_), abs(want), 1e-6)
    yield from d.rb("WQ_Curvature")
    yield 1000
    yield d.say(L("〔曲面 → 斑马纹〕：黑白条纹，转视图跟着走——接缝光不光顺，一眼看出来", "Surfaces → Zebra Stripes: stripes follow the view — continuity at a glance"))
    yield from v2.tree_click(d, t.Label)
    yield from d.rb("WQ_Zebra")
    yield from ask_ok(d)
    yield 3500


def main():
    d = Director()
    d.run(script(d))


boot(main)
