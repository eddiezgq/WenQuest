"""第 5 课 新功能（第二版）：方程式——50 × 50 × 20 的板，孔径 = D、深 = 2 × D（全局变量 D = 10）：48429.204；
在方程式窗口里把 D 改成 8：49195.752；深度公式改成 D：50000 − π·16·8。真操作（改表格里的格子）。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part, Sketcher
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2

V = App.Vector


def script(d):
    from wenquest import equations as EQ
    yield d.skip(True)
    doc, body, plate = v2.box_body(50, 50, 20)
    top = [i + 1 for i, f in enumerate(plate.Shape.Faces) if abs(f.CenterOfMass.z - 20) < 1e-6][0]
    sk = body.newObject("Sketcher::SketchObject", "HoleSketch")
    sk.AttachmentSupport = [(plate, "Face%d" % top)]
    sk.MapMode = "FlatFace"
    doc.recompute()
    c = sk.addGeometry(Part.Circle(V(25, 25, 0), V(0, 0, 1), 5))
    sk.addConstraint(Sketcher.Constraint("DistanceX", -1, 1, c, 3, 25))
    sk.addConstraint(Sketcher.Constraint("DistanceY", -1, 1, c, 3, 25))
    k = sk.addConstraint(Sketcher.Constraint("Diameter", c, 10))
    sk.renameConstraint(k, "dia")
    hole = body.newObject("PartDesign::Pocket", "Hole")
    hole.Profile = sk
    hole.Length = 20
    sk.Visibility = False
    EQ.set_variable(doc, "D", 10)
    sk.setExpression(".Constraints.dia", "GlobalVariables.D")
    hole.setExpression("Length", "2 * GlobalVariables.D")
    doc.recompute()
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    sol = lambda: body.Shape.Volume
    v2.check("D=10", sol(), 50000 - math.pi * 25 * 20, 1e-6)
    yield d.say(L("50 × 50 × 20 的板，孔径写 D、深度写 2 × D，全局变量 D = 10：体积 48429.204", "A 50 × 50 × 20 plate; hole diameter = D, depth = 2 × D, global variable D = 10: volume 48429.204"))
    yield 3000
    yield d.say(L("〔特征 → 方程式〕：全局变量和所有公式都在这一个窗口里", "Features → Equations: all global variables and formulas in one window"))
    yield from d.rb("WQ_Equations")
    yield from d.until(lambda: EQ.LAST is not None and EQ.LAST.dlg.isVisible())
    yield 1500
    dlg = EQ.LAST
    yield d.say(L("把 D 改成 8：孔变 Φ8、深 16，体积 50000 − π·4²·16 = 49195.752", "Change D to 8: the hole becomes Φ8, 16 deep, volume 50000 − π·4²·16 = 49195.752"))
    yield from v2.cell_edit(d, dlg.vars, dlg.var_names.index("D"), 1, "8")
    yield 1500
    doc.recompute()
    v2.check("D=8", sol(), 50000 - math.pi * 16 * 16, 1e-6)
    yield 2000
    yield d.say(L("深度的公式改成 D：深 8，体积 50000 − π·16·8", "Change the depth formula to D: 8 deep, volume 50000 − π·16·8"))
    row = [i for i, (o, p_, e, v) in enumerate(dlg.eq_rows) if o.Name == "Hole" and p_ == "Length"][0]
    yield from v2.cell_edit(d, dlg.eqs, row, 1, "GlobalVariables.D")
    yield 1500
    doc.recompute()
    v2.check("depth=D", sol(), 50000 - math.pi * 16 * 8, 1e-6)
    yield 2500
    yield from v2.click_later(d, dlg.b_close)
    yield d.say(L("改一个数，所有用到它的尺寸一起变——这就是参数化", "Change one number and every dimension that uses it follows — that is parametric design"))
    yield 3000


def main():
    d = Director()
    d.run(script(d))


boot(main)
