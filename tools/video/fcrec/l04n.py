"""第 4 课 新功能（第二版）：草图块——20 × 10 矩形 + 中心 Φ6 圆做成块，再插一处 (50, 0) 转 90°；拉伸 1 → 2 × (200 − 9π) = 343.451；
第二处把圆改 Φ8、保存块 → 两处都变，2 × (200 − 16π) = 299.469。真操作（选几何、点按钮、填对话框）。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part, Sketcher
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import steps, v2

V = App.Vector


def click_geo(d, sk, g, add):
    geo = sk.Geometry[g]
    pt = geo.Center + V(geo.Radius, 0, 0) if isinstance(geo, Part.Circle) else (geo.StartPoint + geo.EndPoint) * 0.5
    p = d.model_pt(pt.x, pt.y, 0)
    yield d.move(p, 600)
    d.click(p, mods=Qt.ControlModifier if add else Qt.NoModifier)
    yield 400
    want = "Edge%d" % (g + 1)
    got = [n for s in Gui.Selection.getSelectionEx() for n in s.SubElementNames]
    if want not in got:
        log("pick fallback", want, got)
        Gui.Selection.addSelection(sk.Document.Name, sk.Name, want)


def script(d):
    from wenquest import sketchblock
    yield d.skip(True)
    doc, body = v2.new_part()
    sk = body.newObject("Sketcher::SketchObject", "Sketch")
    sk.AttachmentSupport = [(v2._plane(body, "XY_Plane"), "")]
    sk.MapMode = "FlatFace"
    pts = [V(-10, -5, 0), V(10, -5, 0), V(10, 5, 0), V(-10, 5, 0)]
    ids = [sk.addGeometry(Part.LineSegment(pts[i], pts[(i + 1) % 4])) for i in range(4)]
    ids.append(sk.addGeometry(Part.Circle(V(0, 0, 0), V(0, 0, 1), 3)))
    doc.recompute()
    Gui.ActiveDocument.setEdit(sk)
    yield 1500
    d.vp()
    Gui.SendMsgToActiveView("ViewFit")
    yield 300
    yield from d.zoom_to(80, 900)
    yield d.skip(False)
    yield d.say(L("草图里一个 20 × 10 的矩形，中间一个 Φ6 的圆——同样的孔位要用好几次，做成块", "A 20 × 10 rectangle with a Φ6 circle in the middle — needed several times, so make it a block"))
    yield 2500
    yield d.say(L("选中这 5 个几何（按住 Ctrl 一个个点），点〔草图 → 块 → 制作块〕", "Select the 5 pieces (Ctrl-click each), then Sketch → Blocks → Make Block"))
    Gui.Selection.clearSelection()
    for k, g in enumerate(ids):
        yield from click_geo(d, sk, g, k > 0)
    yield 500
    from wenquest import sketchblock as SB
    log("dbg sel", SB._sketch_and_geos(), Gui.Command.get("WQ_MakeBlock").isActive())
    yield from d.rb("WQ_MakeBlock")
    log("dbg after", SB.blocks(doc), [n for s_ in Gui.Selection.getSelectionEx() for n in s_.SubElementNames])
    yield 800
    blk = sketchblock.blocks(doc)[0]
    v2.check_eq("block items", len(sketchblock.items_of(blk)), 5)
    yield d.say(L("〔草图 → 块 → 插入块〕：x 50、y 0、转角 90°", "Sketch → Blocks → Insert Block: x 50, y 0, angle 90°"))
    Gui.Selection.clearSelection()
    yield from d.rb("WQ_InsertBlock")
    yield from v2.wait_dialog(d)
    yield from v2.fill(d, [50, 0, 90])
    yield from v2.press(d)
    yield 1000
    recs = sketchblock.instances(sk, blk)
    v2.check_eq("instances", len(recs), 2)
    Gui.SendMsgToActiveView("ViewFit")
    yield 1500
    yield d.say(L("退出草图，拉伸 1：体积 2 × (200 − 9π) = 343.451", "Leave the sketch and pad 1: volume 2 × (200 − 9π) = 343.451"))
    yield from d.rb("Sketcher_LeaveSketch")
    yield from d.until(lambda: Gui.ActiveDocument.getInEdit() is None)
    yield 600
    yield from v2.tree_click(d, sk.Label)
    yield from v2.feature_live(d, "PartDesign_Pad", 1)
    v2.iso_fit()
    pad = [o for o in body.Group if o.TypeId == "PartDesign::Pad"][-1]
    v2.check("pad 343.451", pad.Shape.Volume, 2 * (200 - 9 * math.pi), 1e-6)
    yield 2000
    yield d.say(L("回到草图，把第二处的圆改成 Φ8，选上这个圆，〔草图 → 块 → 保存块〕", "Back in the sketch, change the second circle to Φ8, select it, Sketch → Blocks → Save Block"))
    Gui.ActiveDocument.setEdit(sk)
    yield 1500
    Gui.runCommand("Std_ViewTop"); Gui.SendMsgToActiveView("ViewFit")
    yield 900
    r2 = sketchblock.instances(sk, blk)[1]
    circ = [g for g in r2["geos"] if isinstance(sk.Geometry[g], Part.Circle)][0]
    ci = [i for i, c in enumerate(sk.Constraints) if c.Type in ("Radius", "Diameter") and c.First == circ]
    c = sk.Geometry[circ].Center
    p = d.model_pt(c.x, c.y, 0)
    yield d.move(p, 800); d.ring(p)
    if ci:
        sk.setDatum(ci[0], App.Units.Quantity("4 mm") if sk.Constraints[ci[0]].Type == "Radius" else App.Units.Quantity("8 mm"))
    else:
        g = sk.Geometry[circ]; g.Radius = 4; sk.Geometry = sk.Geometry[:circ] + [g] + sk.Geometry[circ + 1:]
    doc.recompute()
    log("circle edit", "constraint" if ci else "geometry")
    yield 1200
    Gui.Selection.clearSelection()
    yield from click_geo(d, sk, circ, False)
    yield from d.rb("WQ_SaveBlock")
    yield 1000
    yield from d.rb("Sketcher_LeaveSketch")
    yield from d.until(lambda: Gui.ActiveDocument.getInEdit() is None)
    doc.recompute()
    v2.iso_fit()
    yield 900
    rads = [sk.Geometry[g].Radius for r in sketchblock.instances(sk, blk) for g in r["geos"] if isinstance(sk.Geometry[g], Part.Circle)]
    v2.check_eq("both Φ8", [round(r, 6) for r in rads], [4.0, 4.0])
    v2.check("pad 299.469", pad.Shape.Volume, 2 * (200 - 16 * math.pi), 1e-6)
    yield d.say(L("两处都变成 Φ8：体积 2 × (200 − 16π) = 299.469", "Both are Φ8 now: volume 2 × (200 − 16π) = 299.469"))
    yield 3000


def main():
    d = Director()
    d.run(script(d))


boot(main)
