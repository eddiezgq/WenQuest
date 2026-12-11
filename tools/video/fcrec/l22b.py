"""第 22 课 钣金（第二版）②：斜接法兰——板 100 × 60 × 2（R 2），轮廓草图往上 22、再往外 12；
选轮廓 + 前边 + 右边，〔钣金 → 斜接法兰〕缝隙 0.2：法兰体积 A(160 + 2d_c − √2·g) = 11302.118；缝改 0.5 → 11273.757；
能展开：4 道 90° 折弯。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps

V = App.Vector
T = R = 2.0


def script(d):
    import SheetMetalBaseCmd
    yield d.skip(True)
    doc = App.newDocument(L("斜接法兰练习", "MiterFlangeDemo"))  # 和特征名不同
    sk = doc.addObject("Sketcher::SketchObject", L("板草图", "PlateSketch"))
    pts = [(0, 0), (100, 0), (100, 60), (0, 60)]
    for i in range(4):
        sk.addGeometry(Part.LineSegment(V(*pts[i], 0), V(*pts[(i + 1) % 4], 0)))
    doc.recompute()
    b = doc.addObject("Part::FeaturePython", L("板", "Plate"))
    SheetMetalBaseCmd.SMBaseBend(b, sk)
    SheetMetalBaseCmd.SMBaseViewProvider(b.ViewObject)
    b.Thickness, b.Radius = T, R
    sk.ViewObject.Visibility = False
    prof = doc.addObject("Sketcher::SketchObject", L("法兰轮廓", "FlangeProfile"))
    prof.Placement = App.Placement(V(0, 0, T), App.Rotation(V(0, -1, 0), V(0, 0, 1), V(-1, 0, 0), "ZXY"))
    prof.addGeometry(Part.LineSegment(V(0, 0, 0), V(0, 22, 0)))
    prof.addGeometry(Part.LineSegment(V(0, 22, 0), V(12, 22, 0)))
    doc.recompute()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)

    def top_edge(x=None, y=None):
        for i, e in enumerate(b.Shape.Edges, 1):
            bb = e.BoundBox
            if abs(bb.ZMin - T) > 1e-6 or bb.ZLength > 1e-9:
                continue
            if x is not None and abs(bb.XMin - x) < 1e-6 and bb.XLength < 1e-9:
                return "Edge%d" % i
            if y is not None and abs(bb.YMin - y) < 1e-6 and bb.YLength < 1e-9:
                return "Edge%d" % i

    yield d.say(L("板 100 × 60 × 2，前边左端立着一个法兰轮廓：往上 22、再往外 12",
                  "A 100 × 60 × 2 plate; at the front-left corner a flange profile: up 22, then out 12"))
    yield 3500
    yield d.say(L("选轮廓，再按住 Ctrl 点板上面的前边、右边", "Select the profile, then Ctrl-click the front and right top edges"))
    yield from v2.tree_click(d, prof.Label)
    yield from v2.pick(d, b, top_edge(y=0), add=True)
    yield from v2.pick(d, b, top_edge(x=100), add=True)
    yield 600
    yield d.say(L("〔钣金 → 斜接法兰〕，缝隙 0.2", "Sheet Metal → Miter Flange, gap 0.2"))
    yield from d.rb("WQ_SheetMetalMiterFlange")
    yield from v2.wait_dialog(d)
    yield 600
    yield from v2.fill(d, [0.2])
    yield from v2.press(d)
    yield 1500
    mf = [o for o in doc.Objects if getattr(o, "WQType", "") == "WQMiterFlange"][0]
    A = 48 + 6 * math.pi
    dc = (56 / 3 + 96 + (18 * math.pi - 56 / 3) + 160) / A
    hand = A * (160 + 2 * dc - math.sqrt(2) * 0.2)
    v2.check("hand", hand, 11302.118, 1e-3)
    v2.check("flange", mf.Shape.Volume - 12000, hand, 1e-3)
    v2.iso_fit()
    yield d.say(L("法兰沿两条边扫出来，拐角斜接、留 0.2 的缝：法兰体积 %.3f mm³（截面积 × 形心走的路程，手算一样）" % (mf.Shape.Volume - 12000),
                  "The flange runs along both edges, mitred at the corner with a 0.2 gap: flange volume %.3f mm³ (section area × centroid path, same by hand)" % (mf.Shape.Volume - 12000)))
    yield 5000
    yield d.say(L("缝隙是参数：在属性里改成 0.5", "The gap is a parameter: change it to 0.5 in the properties"))
    yield from v2.tree_click(d, mf.Label)
    g = v2.prop_group("Gap")
    yield from v2.prop_set(d, "0.5 mm", g, "Gap")
    yield 1200
    if abs(mf.Gap.Value - 0.5) > 1e-9:
        log("prop fallback Gap", mf.Gap)
        mf.Gap = 0.5
        doc.recompute()
    hand5 = A * (160 + 2 * dc - math.sqrt(2) * 0.5)
    v2.check("gap 0.5", mf.Shape.Volume - 12000, hand5, 1e-3)
    v2.check("hand 0.5", hand5, 11273.757, 1e-3)
    from wqsheetmetal import flat
    bot = ["Face%d" % (i + 1) for i, f in enumerate(mf.Shape.Faces) if abs(f.CenterOfMass.z) < 1e-9 and f.Area > 5000][0]
    _solid, th, bends = flat.unfold(mf, bot, 0.5)
    v2.check_eq("bends", (len(bends), sorted(round(x["angle"], 6) for x in bends)), (4, [90.0] * 4))
    yield d.say(L("%.3f mm³；它能展开成一张平板：4 道 90° 折弯" % (mf.Shape.Volume - 12000),
                  "%.3f mm³; it unfolds to a flat blank with 4 bends of 90°" % (mf.Shape.Volume - 12000)))
    yield 4000

    v2.save_answer(doc, 'wqcad-l22-miter')

def main():
    d = Director()
    d.run(script(d))


boot(main)
