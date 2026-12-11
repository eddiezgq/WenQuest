"""第 23 课 焊件（第二版）①：结构构件——1000 × 600 矩形中心线，〔焊件 → 结构构件〕选 RHS60x40x4、拐角斜接：
四根杆外边 1060 / 660，两端 45°，体积 736 × 3200 = 2 355 200；属性里拐角改“对接 1”：1060 / 540，体积不变。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps

V = App.Vector
RHS = "RHS60x40x4"


def script(d):
    from wenquest import weldment
    yield d.skip(True)
    doc = App.newDocument(L("焊接框", "WeldFrame"))
    sk = doc.addObject("Sketcher::SketchObject", L("框中心线", "FrameSketch"))
    pts = [V(0, 0, 0), V(1000, 0, 0), V(1000, 600, 0), V(0, 600, 0)]
    for i in range(4):
        sk.addGeometry(Part.LineSegment(pts[i], pts[(i + 1) % 4]))
    doc.recompute()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("草图：1000 × 600 的矩形，是四根杆的中心线", "A sketch: a 1000 × 600 rectangle, the centrelines of four members"))
    yield 2800
    yield d.say(L("选中草图，〔焊件 → 结构构件〕：类型、标准、规格一级一级选到 RHS60x40x4，拐角“斜接”",
                  "Select it, Weldments → Structural Member: pick type, standard, size down to RHS60x40x4, corner Miter"))
    yield from v2.tree_click(d, sk.Label)
    yield from d.rb("WQ_StructuralMember")
    yield from v2.wait_dialog(d)
    yield 800
    dlg = weldment.ask_member.dialog
    kind, cat, size, corner, pierce = dlg.findChildren(QtWidgets.QComboBox)[:5]
    yield from steps.combo_pick(d, kind, kind.findData("RH"))
    yield from steps.combo_pick(d, cat, "RHS")
    yield 400
    yield from steps.combo_pick(d, size, size.findText(RHS))
    yield from steps.combo_pick(d, corner, corner.findData("Miter"))
    yield from v2.press(d, dlg)
    yield 2000
    m = [o for o in doc.Objects if getattr(o, "WQType", "") == "WQStructuralMember"][0]
    v2.check_eq("profile", m.Profile, RHS)
    v2.check("volume", m.Shape.Volume, 736 * 3200, 1e-5)
    log("lengths", list(m.MemberLengths), list(m.MemberAngles))
    v2.check_eq("lengths", [round(x, 6) for x in m.MemberLengths], [1060, 660, 1060, 660])
    v2.iso_fit()
    yield d.say(L("四根杆：外边 1060、660，两端 45° 斜接，斜面正好贴合、不重叠",
                  "Four members: outer lengths 1060 and 660, 45° mitres at both ends that meet without overlap"))
    yield 3500
    yield d.say(L("体积 = 截面积 736 × 中心线总长 3200 = %.0f mm³" % m.Shape.Volume,
                  "Volume = section area 736 × total centreline 3200 = %.0f mm³" % m.Shape.Volume))
    yield 3500
    yield d.say(L("拐角是参数：属性里改成“对接 1”", "The corner is a parameter: set it to Butt 1 in the properties"))
    yield from v2.tree_click(d, m.Label)
    g = v2.prop_group("Corner")
    yield from v2.prop_combo(d, "Butt1", g, "Corner")
    yield 1200
    if m.Corner != "Butt1":
        log("prop fallback Corner", m.Corner)
        m.Corner = "Butt1"
        doc.recompute()
    v2.check_eq("butt1", [round(x, 6) for x in m.MemberLengths], [1060, 540, 1060, 540])
    v2.check("volume butt1", m.Shape.Volume, 736 * 3200, 1e-5)
    yield d.say(L("长边 1060 到头、短边 540 夹在中间；体积还是 2 355 200", "Long sides run through at 1060, short sides 540 between them; volume still 2 355 200"))
    yield 4000


def main():
    d = Director()
    d.run(script(d))


boot(main)
