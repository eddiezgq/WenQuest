"""第 3 课 新功能（第二版）：草图文字——草图里写 WQ、字高 10，拉伸 2（体积 = 2 × 字形面积）；撑满宽度 50；改成 WQ1。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import steps, v2


def script(d):
    yield d.skip(True)
    doc, body = v2.new_part()
    sk = body.newObject("Sketcher::SketchObject", "Sketch")
    sk.AttachmentSupport = [(v2._plane(body, "XY_Plane"), "")]
    sk.MapMode = "FlatFace"
    doc.recompute()
    Gui.ActiveDocument.setEdit(sk)
    yield 1500
    Gui.SendMsgToActiveView("ViewFit")
    yield d.skip(False)
    yield d.say(L("在 XY 面上编辑草图，点〔草图 → 文字〕", "Editing a sketch on XY: click Sketch → Text"))
    yield from d.rb("WQ_SketchText")
    yield from v2.wait_dialog(d)
    dlg = v2.modal()
    t = dlg.findChild(QtWidgets.QLineEdit)
    yield d.say(L("字：WQ，字高 10，确定", "Text: WQ, height 10, OK"))
    yield from v2.type_into(d, t, "WQ")
    yield from v2.fill(d, [10, 0], dlg)
    yield from v2.press(d, dlg)
    yield 800
    yield from d.rb("Sketcher_LeaveSketch")
    yield from d.until(lambda: Gui.ActiveDocument.getInEdit() is None)
    v2.iso_fit()
    Gui.runCommand("Std_ViewTop"); Gui.SendMsgToActiveView("ViewFit")
    yield 900
    txt = [o for o in body.Group if getattr(o, "WQType", "") == "WQSketchText"][0]
    faces = txt.Shape.Faces
    v2.check_eq("outlines", (len(faces), sorted(len(f.Wires) for f in faces)), (2, [1, 2]))
    yield d.say(L("两个轮廓：W 和 Q，Q 里还带一个孔——是真的草图轮廓", "Two outlines, W and Q — the Q even has a hole: real sketch outlines"))
    yield 2500
    yield d.say(L("选中文字，拉伸凸台 2", "Select the text and pad it by 2"))
    yield from v2.tree_click(d, txt.Label)
    yield from v2.feature_live(d, "PartDesign_Pad", 2)
    v2.iso_fit()
    yield 900
    pad = [o for o in body.Group if o.TypeId == "PartDesign::Pad"][-1]
    area = sum(f.Area for f in txt.Shape.Faces)
    v2.check("pad = 2 × area", pad.Shape.Volume, 2 * area, 1e-6)
    yield d.say(L("体积 = 2 × 字形的面积", "Volume = 2 × the letters' area"))
    yield 2500
    yield d.say(L("属性里把“撑满宽度”改成 50：整个字正好宽 50", "Set “Fit to width” to 50 in the properties: the text is exactly 50 wide"))
    yield from v2.tree_click(d, txt.Label)
    yield from v2.prop_set(d, 50, ("文字", "Text"), ("撑满宽度", "Fit Width"))
    if abs(txt.FitWidth.Value - 50) > 1e-6:
        log("prop fallback FitWidth", txt.FitWidth)
        txt.FitWidth = 50
    doc.recompute()
    yield 1500
    v2.check("width", txt.Shape.BoundBox.XLength, 50, 1e-3)
    yield d.say(L("把字改成 WQ1：轮廓变成 3 个，凸台跟着变", "Change the text to WQ1: three outlines now, and the pad follows"))
    yield from v2.prop_set(d, "WQ1", ("文字", "Text"), ("文字", "String"))
    if txt.String != "WQ1":
        log("prop fallback String", txt.String)
        txt.String = "WQ1"
    doc.recompute()
    Gui.SendMsgToActiveView("ViewFit")
    yield 1800
    v2.check_eq("outlines WQ1", len(txt.Shape.Faces), 3)
    v2.check("pad follows", pad.Shape.Volume, 2 * sum(f.Area for f in txt.Shape.Faces), 1e-6)
    yield 2000


def main():
    d = Director()
    d.run(script(d))


boot(main)
