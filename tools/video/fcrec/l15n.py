"""第 15 课 新功能（第二版）：智能扣件——两块 60 × 60 × 10 的板叠着，各 4 个 Φ9 光孔：认出 4 处 M8（ISO 273 中等），
列清单；点“装上”：螺栓头贴上板、垫圈贴下板、螺母贴垫圈，轴线对孔。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2

V = App.Vector
HOLES = [(-20.0, -20.0), (20.0, -20.0), (20.0, 20.0), (-20.0, 20.0)]


def script(d):
    import AssemblyApp  # noqa: F401
    import JointObject
    from wenquest import mates
    yield d.skip(True)
    doc = App.newDocument(L("扣件", "Fasteners"))
    asm = doc.addObject("Assembly::AssemblyObject", "Assembly")
    plates = []
    for i, z in enumerate((0.0, 10.0)):
        s = Part.makeBox(60, 60, 10, V(-30, -30, z))
        for x, y in HOLES:
            s = s.cut(Part.makeCylinder(4.5, 10, V(x, y, z)))
        p = doc.addObject("Part::Feature", L("板", "Plate") + str(i + 1))
        p.Shape = s
        asm.addObject(p)
        plates.append(p)
    doc.recompute()
    for p in plates:
        g = mates.joint_group(asm).newObject("App::FeaturePython", "Ground")
        JointObject.GroundedJoint(g, p)
    doc.recompute()
    plates[1].ViewObject.ShapeColor = (0.55, 0.7, 0.9)
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("两块 10 mm 的板叠着，各打了 4 个 Φ9 的光孔", "Two 10 mm plates stacked, each with four Φ9 clearance holes"))
    yield 2600
    yield d.say(L("〔装配体 → 智能扣件〕：它认出每个孔该配什么螺栓，先列清单给你看", "Assembly → Smart Fasteners: it works out the bolt for each hole and lists them first"))
    yield from d.rb("WQ_SmartFasteners")
    yield from v2.wait_dialog(d)
    yield 3500
    dlg = v2.modal()
    tbl = dlg.findChild(QtWidgets.QTableWidget)
    if tbl is not None:
        p = d.center(tbl); yield d.move(p, 800); d.ring(p)
        log("rows", tbl.rowCount(), [tbl.item(0, c).text() for c in range(tbl.columnCount()) if tbl.item(0, c)])
    yield d.say(L("4 处 M8（ISO 273 中等），夹紧长度 20；螺栓长度取第一个不短于“20 + 垫圈 + 螺母 + 2 个螺距”的标准长度", "4 × M8 (ISO 273 normal), grip 20; bolt length is the first standard length ≥ 20 + washer + nut + 2 pitches"))
    yield 4500
    yield d.say(L("点“装上”", "Click “Add”"))
    yield from v2.press(d, dlg, L("装上", "Add"))
    yield 3000
    added = [o for o in asm.Group if getattr(o, "WQSmartFastener", False)]
    v2.check_eq("12 parts", len(added), 12)
    ok = 0
    for x, y in HOLES:
        here = [o for o in added if abs(o.Placement.Base.x - x) < 1e-6 and abs(o.Placement.Base.y - y) < 1e-6]
        bolt = [o for o in here if o.Type == "ISO4017"]
        washer = [o for o in here if o.Type == "ISO7089"]
        ok += bool(bolt and washer and abs(bolt[0].Placement.Base.z - 20) < 1e-6 and abs(washer[0].Placement.Base.z) < 1e-6)
    v2.check_eq("bolt head on top, washer under", ok, 4)
    Gui.runCommand("Std_ViewIsometric"); Gui.ActiveDocument.ActiveView.fitAll()
    yield d.say(L("4 套螺栓、垫圈、螺母装好：螺栓头贴上板、垫圈贴下板、螺母贴垫圈，轴线对孔；每件一个转动配合", "Four sets in place: head on the top plate, washer under the bottom plate, nut on the washer, axes on the holes"))
    yield 3000
    Gui.runCommand("Std_ViewFront"); Gui.ActiveDocument.ActiveView.fitAll()
    yield 3000


def main():
    d = Director()
    d.run(script(d))


boot(main)
