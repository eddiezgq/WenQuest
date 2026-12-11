"""第 9 课 新功能（第二版）：填充阵列——100 × 60 × 10 的板，(10, 10) 一个 Φ4 通孔；选孔和上表面，间距 10、10、边距 5：
9 × 5 = 45 个，压边的一个都没有，体积少 45 × π × 2² × 10。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2

V = App.Vector


def script(d):
    from wenquest import patterns
    yield d.skip(True)
    doc, body, box = v2.box_body(100, 60, 10)
    top = v2.face_name(box.Shape, 2, 10.0)
    sk = body.newObject("Sketcher::SketchObject", "HoleSketch")
    sk.AttachmentSupport = [(box, top)]
    sk.MapMode = "FlatFace"
    sk.addGeometry(Part.Circle(V(10, 10, 0), V(0, 0, 1), 2))
    hole = body.newObject("PartDesign::Pocket", L("孔", "Hole"))
    hole.Profile = sk
    hole.Type = "ThroughAll"
    sk.Visibility = False
    doc.recompute()
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("100 × 60 × 10 的板，角上一个 Φ4 通孔。要在整个面上按方格排满：〔特征 → 填充阵列〕", "A 100 × 60 × 10 plate with one Φ4 hole near a corner. To fill the face on a grid: Features → Fill Pattern"))
    yield 2500
    yield d.say(L("设计树里选孔，再按住 Ctrl 点上表面", "Select the hole in the tree, then Ctrl-click the top face"))
    yield from v2.tree_click(d, hole.Label)
    pt = V(60, 40, 10)
    p = d.model_pt(pt.x, pt.y, pt.z)
    yield d.move(p, 800)
    d.click(p, mods=Qt.ControlModifier)
    yield 700
    log("raw", [(x.ObjectName, x.SubElementNames) for x in Gui.Selection.getSelectionEx()], [(x.ObjectName, x.SubElementNames) for x in Gui.Selection.getSelectionEx("", 0)])
    f, _s, faces = patterns._pick()
    log("sel", [o.Name for o in f], faces)
    if not f or not faces:
        log("pick fallback")
        Gui.Selection.clearSelection()
        Gui.Selection.addSelection(doc.Name, hole.Name)
        Gui.Selection.addSelection(doc.Name, box.Name, top)
    yield from d.rb("WQ_FillPattern")
    yield from v2.wait_dialog(d)
    yield d.say(L("间距 10、10，边距 5", "Spacing 10 and 10, margin 5"))
    yield from v2.fill(d, [10, 10, 5])
    yield from v2.press(d)
    yield 2000
    pat = [o for o in body.Group if getattr(o, "InstanceCount", None) is not None][-1]
    v2.check_eq("instances 45", pat.InstanceCount, 45)
    v2.check("volume", body.Shape.Volume, 60000 - 45 * math.pi * 4 * 10, 1e-6)
    Gui.runCommand("Std_ViewTop"); Gui.ActiveDocument.ActiveView.fitAll()
    yield 1200
    yield d.say(L("数一数：x 方向 9 个 × y 方向 5 个 = 45 个；压在边上的一个都没有", "Count them: 9 along x × 5 along y = 45; none sit on the edge"))
    yield 3500


def main():
    d = Director()
    d.run(script(d))


boot(main)
