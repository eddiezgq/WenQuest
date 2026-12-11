"""第 24 课 渲染（第二版）①：外观——WQ-LS 整机，没贴过外观的零件按材料自动配；选机头，〔渲染 → 外观〕选“车漆”；
选手轮，选“哑光塑料”。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L, model_dir
import v2, steps


def pick_obj(d, o):
    """在三维视图里点这个零件（点它最大的一个面的中间；点不到就照样选上，记一笔）"""
    yield from v2.tree_click(d, o.Label)   # 在设计树里选：整个零件（三维里点到的是一个面，外观只贴那个面）


def appearance(d, name):
    yield from d.rb("WQ_Appearance")
    yield from v2.wait_dialog(d)
    yield 700
    dlg = v2.modal()
    box = dlg.findChild(QtWidgets.QComboBox)
    yield from steps.combo_pick(d, box, name)
    yield 600
    yield from v2.press(d, dlg)
    yield 1500


def script(d):
    from wenquest import render
    yield d.skip(True)
    doc = App.openDocument(os.path.join(model_dir(), "WQ-LS.FCStd"))
    Gui.runCommand("Std_ViewIsometric"); Gui.SendMsgToActiveView("ViewFit")
    yield 2500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield 800
    yield d.skip(False)
    head = doc.getObject("head")
    wheel = doc.getObject("handwheel")
    log("auto", render.appearance_of(head), render.appearance_of(wheel))
    yield d.say(L("渲染前先给零件贴外观。没贴过的：设了材料的按材料自动配（钢、铝、铜……），没设的按现在的颜色当塑料",
                  "Before rendering, give parts appearances. Parts without one get it from their material (steel, aluminium, copper…), or are treated as plastic in their current colour"))
    yield 3500
    yield d.say(L("在设计树里选机头（整个零件），〔渲染 → 外观〕，选“车漆”", "Select the head in the tree (the whole part), Render → Appearance, choose Car paint"))
    yield from pick_obj(d, head)
    yield from appearance(d, L("车漆", "Car paint"))
    v2.check_eq("head", head.WQAppearance, "car_paint")
    yield d.say(L("选手轮，选“哑光塑料”", "Select the handwheel, choose Matte plastic"))
    yield from pick_obj(d, wheel)
    yield from appearance(d, L("哑光塑料", "Matte plastic"))
    v2.check_eq("wheel", wheel.WQAppearance, "plastic_matte")
    Gui.Selection.clearSelection()
    yield d.say(L("在三维视图里点一个面再贴，就只贴那个面；颜色按钮可以换颜色。外观存在零件里，渲染时用",
                  "Pick a face in the 3D view first and only that face gets it; the colour button changes the colour. Appearances are saved with the part and used by the renderer"))
    yield 4000


def main():
    d = Director()
    d.run(script(d))


boot(main)
