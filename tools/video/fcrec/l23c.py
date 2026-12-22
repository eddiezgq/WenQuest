"""第 23 课 国标型钢（第 203 轮）：1 m 长的中心线，〔焊件 → 结构构件〕选 GB/T 706-2026 工字钢 20a；材料设钢 7.85，
切割清单 27.91 kg（标准 27.9）。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps

V = App.Vector


def script(d):
    from wenquest import weldment, profiles
    yield d.skip(True)
    doc = App.newDocument(L("工字钢", "IBeam"))
    sk = doc.addObject("Sketcher::SketchObject", L("中心线", "Centreline"))
    sk.addGeometry(Part.LineSegment(V(0, 0, 0), V(1000, 0, 0)))
    doc.recompute()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("草图里一条 1000 mm 的直线，是工字钢的中心线", "A sketch with one 1000 mm line, the centreline of the beam"))
    yield 2600
    yield d.say(L("选中草图，〔焊件 → 结构构件〕。类型选工字钢，标准选 GB/T 706-2026", "Select it, Weldments → Structural Member. Type: I-beam; standard: GB/T 706-2026"))
    yield from v2.tree_click(d, sk.Label)
    yield from d.rb("WQ_StructuralMember")
    yield from v2.wait_dialog(d)
    yield 800
    dlg = weldment.ask_member.dialog
    kind, cat, size, corner, pierce = dlg.findChildren(QtWidgets.QComboBox)[:5]
    yield from steps.combo_pick(d, kind, kind.findData("H"))
    names = [cat.itemText(i) for i in range(cat.count())]
    log("standards", names)
    yield from steps.combo_pick(d, cat, next(i for i, n in enumerate(names) if "706" in n))
    yield 700
    sizes = [size.itemText(i) for i in range(size.count())]
    log("sizes", len(sizes), sizes[:14])
    yield d.say(L("规格选 20a。工字钢、槽钢、角钢一共 339 个国标规格", "Size 20a. There are 339 GB sizes of I-beams, channels and angles"))
    yield from steps.combo_pick(d, size, next(i for i, n in enumerate(sizes) if n.replace(" ", "").lower().endswith("20a")))
    yield 1500
    yield from v2.press(d, dlg)
    yield 2500
    m = [o for o in doc.Objects if getattr(o, "WQType", "") == "WQStructuralMember"][0]
    area = m.Shape.Volume / 1000.0
    kg = m.Shape.Volume * 7.85e-6
    log("beam", m.Profile, area, kg)
    v2.check("kg per metre", kg, 27.91, 5e-4)
    f = [i for i, f in enumerate(m.Shape.Faces, 1) if abs(f.BoundBox.XMin - 1000) < 1e-6 and abs(f.BoundBox.XMax - 1000) < 1e-6][0]
    Gui.runCommand("Std_ViewRight"); Gui.ActiveDocument.ActiveView.fitAll()
    yield 900
    Gui.Selection.clearSelection()
    Gui.ActiveDocument.ActiveView.getCameraNode().height.setValue(260.0)      # 截面高 200：放大到看得清斜翼缘和圆角
    yield 700
    yield d.say(L("端面：翼缘是斜的，根部和边缘带圆角，照标准的截面画", "The end face: sloping flanges with rounded roots and edges, as in the standard"))
    yield 4500
    v2.iso_fit()
    yield d.say(L("截面积 %.2f cm²。1 米长，钢按 7.85 g/cm³ 算，重 %.2f kg；标准写的是 27.9" % (area / 100, kg),
                  "Section area %.2f cm². One metre at 7.85 g/cm³ weighs %.2f kg; the standard says 27.9" % (area / 100, kg)))
    yield 5000
    v2.save_answer(doc, "wqcad-l23c-beam")


def main():
    d = Director()
    d.run(script(d))


boot(main)
