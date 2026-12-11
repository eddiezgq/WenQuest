"""第 28 课 模具（第二版）①：比例缩放——100 × 60 × 20 的方块，〔模具 → 比例缩放〕收缩率 0.5 %：
120000 × 1.005³ = 121809.015，长 100.5；x 改 1 %、z 改 2 %：120000 × 1.01 × 1.005 × 1.02。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2


def script(d):
    yield d.skip(True)
    doc = App.newDocument(L("收缩", "Shrink"))
    b = doc.addObject("Part::Feature", L("塑件", "Molding"))
    b.Shape = Part.makeBox(100, 60, 20)
    doc.recompute()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("塑件 100 × 60 × 20。塑料冷下来会缩，模腔要按收缩率放大", "A 100 × 60 × 20 molding. Plastic shrinks as it cools, so the cavity is scaled up by the shrinkage"))
    yield 3500
    yield d.say(L("选中它，〔模具 → 比例缩放〕，收缩率 0.5 %", "Select it, Mold → Scale, shrinkage 0.5 %"))
    yield from v2.tree_click(d, b.Label)
    yield from d.rb("WQ_MoldScale")
    yield from v2.wait_dialog(d)
    yield 600
    yield from v2.fill(d, [0.5])
    yield from v2.press(d)
    yield 1500
    s = [o for o in doc.Objects if getattr(o, "WQType", "") == "WQMoldScale"][0]
    v2.check("hand", 120000 * 1.005 ** 3, 121809.015, 5e-4)
    v2.check("volume", s.Shape.Volume, 120000 * 1.005 ** 3, 1e-6)
    v2.check("x", s.Shape.BoundBox.XLength, 100.5, 1e-9)
    b.ViewObject.Visibility = False
    yield d.say(L("体积 120000 × 1.005³ = %.3f，长变 100.5；原零件不动" % s.Shape.Volume,
                  "Volume 120000 × 1.005³ = %.3f, length 100.5; the original part is unchanged" % s.Shape.Volume))
    yield 4000
    yield d.say(L("各方向可以不一样：属性里 x 改 1 %、z 改 2 %", "Each direction can differ: set x to 1 % and z to 2 % in the properties"))
    yield from v2.tree_click(d, s.Label)
    for prop, val in (("ShrinkX", 1.0), ("ShrinkZ", 2.0)):
        disp = "Shrink " + prop[-1]
        g = v2.prop_group(disp)
        yield from v2.prop_set(d, "%g" % val, g, disp)
        yield 600
        if abs(getattr(s, prop) - val) > 1e-9:
            log("prop fallback", prop, getattr(s, prop))
            setattr(s, prop, val)
    doc.recompute()
    yield 1000
    want = 120000 * 1.01 * 1.005 * 1.02
    v2.check("aniso", s.Shape.Volume, want, 1e-6)
    bb = s.Shape.BoundBox
    v2.check_eq("box", (round(bb.XLength, 9), round(bb.YLength, 9), round(bb.ZLength, 9)), (101.0, 60.3, 20.4))
    yield d.say(L("101 × 60.3 × 20.4，体积 120000 × 1.01 × 1.005 × 1.02 = %.3f" % s.Shape.Volume,
                  "101 × 60.3 × 20.4, volume 120000 × 1.01 × 1.005 × 1.02 = %.3f" % s.Shape.Volume))
    yield 4000


def main():
    d = Director()
    d.run(script(d))


boot(main)
