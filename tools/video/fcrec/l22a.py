"""第 22 课 钣金（第二版）①：L 形件——草图折线外边 50、30，〔钣金 → 基体法兰/薄片〕厚 2、内半径 2、宽 20、折弯在里侧
（外形正好 50 × 30 × 20）；选里侧大面，〔钣金 → 平板型式〕K 0.5：展开长 (50−4)+(30−4)+π/2·3 = 76.712，一道折弯“向上 90° R2”；
〔钣金 → 平板型式工程图〕。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps

V = App.Vector
T = R = 2.0


def script(d):
    yield d.skip(True)
    doc = App.newDocument(L("L形件", "LBracket"))
    sk = doc.addObject("Sketcher::SketchObject", L("折线", "Profile"))
    pts = [(0, 30), (0, 0), (50, 0)]
    for i in range(2):
        sk.addGeometry(Part.LineSegment(V(*pts[i], 0), V(*pts[i + 1], 0)))
    doc.recompute()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("一条 L 形折线：外边 50、30", "An L-shaped polyline: outer sides 50 and 30"))
    yield 2600
    yield d.say(L("选中它，〔钣金 → 基体法兰/薄片〕：厚 2、内半径 2、宽 20，折弯放在里侧",
                  "Select it, Sheet Metal → Base Flange: thickness 2, inner radius 2, width 20, bend inside"))
    yield from v2.tree_click(d, sk.Label)
    yield from d.rb("SheetMetal_AddBase")
    yield from d.until(lambda: v2.spin("spinThickness") is not None)
    yield 800
    for name, val in (("spinThickness", 2), ("spinRadius", 2), ("spinLength", 20)):
        yield from steps.type_into(d, v2.spin(name), "%g mm" % val)
    yield from v2.panel_combo(d, "comboBendPlane", 1)  # 外部 / 内部 / 居中：第 2 项是“里侧”
    yield from steps.task_ok(d)
    yield 800
    b = [o for o in doc.Objects if o.TypeId == "Part::FeaturePython" and hasattr(o, "BendSide")][0]
    if b.BendSide != "Inside":
        log("prop fallback BendSide", b.BendSide)
        b.BendSide = "Inside"
        doc.recompute()
    bb = b.Shape.BoundBox
    v2.check_eq("size", (round(bb.XLength, 6), round(bb.YLength, 6), round(bb.ZLength, 6)), (50.0, 30.0, 20.0))
    v2.check_eq("TR", (b.Thickness.Value, b.Radius.Value), (T, R))
    v2.iso_fit()
    yield d.say(L("外形正好是草图的 50 × 30，厚 2", "The outside is exactly the sketch, 50 × 30, thickness 2"))
    yield 2800
    face = [("Face%d" % i) for i, f in enumerate(b.Shape.Faces, 1) if f.Surface.__class__.__name__ == "Plane"
            and abs(f.BoundBox.YMin - T) < 1e-6 and f.BoundBox.YLength < 1e-9][0]
    yield d.say(L("选里侧的大面，〔钣金 → 平板型式〕，K 因子 0.5", "Pick the inner face, Sheet Metal → Flat Pattern, K-factor 0.5"))
    yield from v2.pick(d, b, face)
    yield from d.rb("WQ_SheetMetalFlatPattern")
    yield from v2.wait_dialog(d)
    yield 600
    yield from v2.fill(d, [0.5])
    yield from v2.press(d)
    yield 1500
    from wqsheetmetal import flat
    fp = [o for o in doc.Objects if getattr(o, "WQType", "") == flat.FlatPattern.TYPE][0]
    fbb = fp.Shape.BoundBox
    flen = max(fbb.XLength, fbb.YLength)
    hand = (50 - T - R) + (30 - T - R) + math.pi / 2 * (R + 0.5 * T)
    v2.check("hand", hand, 76.712, 5e-4)
    v2.check("flat length", flen, hand, 1e-6)
    v2.check("flat thick", fbb.ZLength, T, 1e-9)
    log("notes", list(fp.BendNotes))
    v2.check_eq("notes", list(fp.BendNotes), [L("向上 90° R2", "UP 90° R2")])
    v2.iso_fit()
    yield d.say(L("展开长 = 46 + 26 + π/2 × (2 + 0.5 × 2) = %.3f；一道折弯：%s" % (flen, fp.BendNotes[0]),
                  "Flat length = 46 + 26 + π/2 × (2 + 0.5 × 2) = %.3f; one bend: %s" % (flen, fp.BendNotes[0])))
    yield 4500
    yield d.say(L("选中平板型式，〔钣金 → 平板型式工程图〕：折弯线和注释自动画上", "Select the flat pattern, Sheet Metal → Flat Pattern Drawing: bend line and note are drawn"))
    yield from v2.tree_click(d, fp.Label)
    yield from d.rb("WQ_SheetMetalFlatDrawing")
    yield 3000
    views = [o for o in doc.Objects if o.TypeId == "TechDraw::DrawViewPart"]
    notes = [o for o in doc.Objects if o.TypeId == "TechDraw::DrawViewAnnotation"]
    v2.check_eq("drawing", (len(views), len(notes)), (1, 1))
    yield d.say(L("〔钣金 → 导出 DXF〕：外轮廓在 OUTLINE 层、折弯线在 BEND 层，拿去激光切割",
                  "Sheet Metal → Export DXF: outline on layer OUTLINE, bend lines on BEND, ready for the laser cutter"))
    yield 3500

    v2.save_answer(doc, 'wqcad-l22-bracket')

def main():
    d = Director()
    d.run(script(d))


boot(main)
