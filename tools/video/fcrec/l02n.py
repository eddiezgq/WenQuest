"""第 2 课 新功能（第二版）：自定义属性——40 × 20 × 10 的块，填零件号、名称、设计，材料选 Steel-C15，重量自己算出 0.0624 kg。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2


def script(d):
    yield d.skip(True)
    doc, body, p = v2.box_body(40, 20, 10)
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("一块 40 × 20 × 10 的块。零件号、名称、材料、重量这些“文件属性”记在零件里", "A 40 × 20 × 10 block. File properties such as part number, name, material and weight live in the part"))
    yield 2500
    yield d.say(L("点〔特征 → 自定义属性〕", "Click Features → Custom Properties"))
    yield from d.rb("WQ_CustomProperties")
    yield from v2.wait_dialog(d)
    dlg = v2.modal()
    edits = [e for e in dlg.findChildren(QtWidgets.QLineEdit) if e.isVisible() and e.parent() is dlg]
    vals = [L("WQLS-02-001", "WQLS-02-001"), L("练习块", "Practice block"), L("张三", "J. Smith")]
    yield d.say(L("填零件号、名称、设计", "Fill in part number, name and designer"))
    for e, v in zip(edits, vals):
        yield from v2.type_into(d, e, v)
    yield d.say(L("材料选 Steel-C15（密度 7.8 g/cm³）", "Material: Steel-C15 (density 7.8 g/cm³)"))
    combo = dlg.findChild(QtWidgets.QComboBox)
    yield from v2.type_into(d, combo, "Steel-C15")
    yield 600
    yield from v2.press(d, dlg)
    yield 800
    yield d.say(L("再打开看：重量自己算出来了——8000 mm³ × 7.8 g/cm³ = 0.0624 kg", "Open it again: the weight is computed — 8000 mm³ × 7.8 g/cm³ = 0.0624 kg"))
    yield from d.rb("WQ_CustomProperties")
    yield from v2.wait_dialog(d)
    dlg = v2.modal()
    lab = [l for l in dlg.findChildren(QtWidgets.QLabel) if "kg" in l.text()]
    if lab:
        p = d.center(lab[0]); yield d.move(p, 800); d.ring(p)
    yield 3200
    from wenquest import custprops
    g = custprops.get(body)
    log("props", g)
    v2.check("weight kg", g.get("Weight"), 0.0624, 1e-3)
    v2.check_eq("part number", g.get("PartNumber"), "WQLS-02-001")
    yield from v2.press(d, dlg, "cancel")
    yield d.say(L("工程图的标题栏、装配体的明细表都从这里取；没选材料，重量写“未知”，不当 0", "Drawing title blocks and assembly BOMs take these values; with no material the weight is “unknown”, never 0"))
    yield 3000


def main():
    d = Director()
    d.run(script(d))


boot(main)
