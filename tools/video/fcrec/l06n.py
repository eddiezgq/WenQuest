"""第 6 课 新功能（第二版）：薄壁特征——20 × 10 的草图，深 5、壁厚 1、向内 → 280；再做成“两侧” → 300。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L, menu_path
import steps, v2


def thin(d, sk_label, side_text):
    yield from v2.tree_click(d, sk_label)
    yield from d.rb("WQ_ThinPad")
    yield from v2.wait_dialog(d)
    yield from v2.fill(d, [5, 1])
    yield from v2.press(d)
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QInputDialog))
    yield 600
    dlg = v2.modal()
    combo = dlg.findChild(QtWidgets.QComboBox)
    yield from steps.combo_pick(d, combo, side_text)
    yield from v2.press(d, dlg)
    yield 1200


def script(d):
    yield d.skip(True)
    doc, body = v2.new_part()
    sk = v2.rect_sketch(body, 0, 0, 20, 10)
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("一个 20 × 10 的草图。只拉出一圈壁，用〔特征 → 薄壁特征〕", "A 20 × 10 sketch. To pad only a wall around it: Features → Thin Feature"))
    yield 2500
    yield d.say(L("选草图，点薄壁特征：深度 5、壁厚 1，方向选“向内”", "Select the sketch, Thin Feature: depth 5, wall 1, side “Inside”"))
    yield from thin(d, sk.Label, L("向内", "Inside"))
    v2.iso_fit()
    t1 = [o for o in doc.Objects if "Thin" in o.Name or getattr(o, "Thickness", None) is not None][-1]
    log("thin obj", t1.Name, t1.TypeId)
    v2.check("inside 280", t1.Shape.Volume, 280, 1e-6)
    yield d.say(L("体积 (20 × 10 − 18 × 8) × 5 = 280", "Volume (20 × 10 − 18 × 8) × 5 = 280"))
    yield 3000
    yield d.say(L("删掉它（设计树里选中，编辑 → 删除），同一个草图再做一次，方向选“两侧对称”", "Delete it (select in the tree, Edit → Delete) and do it again with “Both sides”"))
    t1n = t1.Name
    yield from v2.tree_click(d, t1.Label)
    yield from menu_path(d, L("编辑", "Edit"), L("删除", "Delete"))
    yield 1200
    if doc.getObject(t1n) is not None:
        log("delete fallback")
        doc.removeObject(t1n); doc.recompute()
    sk.Visibility = True
    yield from thin(d, sk.Label, L("两侧对称", "Both sides"))
    v2.iso_fit()
    t2 = [o for o in doc.Objects if getattr(o, "Thickness", None) is not None][-1]
    v2.check("both 300", t2.Shape.Volume, 300, 1e-6)
    yield d.say(L("壁的中心在草图线上：(21 × 11 − 19 × 9) × 5 = 300", "The wall is centred on the sketch line: (21 × 11 − 19 × 9) × 5 = 300"))
    yield 3500


def main():
    d = Director()
    d.run(script(d))


boot(main)
