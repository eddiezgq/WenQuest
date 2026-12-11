"""第 1 课 片段 R（第二版）：问渠命令区——新建零件；翻页；带 ▾ 的下拉；Ctrl+F 搜命令；选择过滤器；打开整机，页换成装配体的。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L, model_dir


def group_menu(d, page, first_cmd, hover):
    """点组按钮的小箭头，弹出菜单，鼠标在几项上停一停，再关掉"""
    a = page.actions_by_cmd[first_cmd]
    b = next(x for x in page.findChildren(QtWidgets.QToolButton) if a in getattr(x, "_wq_acts", []))
    rc = b.rect()
    p = b.mapToGlobal(QtCore.QPoint(rc.right() - 6, rc.center().y()))
    yield d.move(p, 800)
    d.ring(p)
    QtCore.QTimer.singleShot(0, b.showMenu)
    yield 900
    m = b._wq_menu
    for c in hover:
        q = m.mapToGlobal(m.actionGeometry(page.actions_by_cmd[c]).center())
        yield d.move(q, 600)
        yield 900
    m.close()
    yield 600


def script(d):
    from wenquest import ribbon as R
    r = R.ribbon()
    yield d.say(L("新建一个零件：Ctrl+N，选“零件”，确定", "New part: Ctrl+N, choose “Part”, OK"))
    d.key(Qt.Key_N, w=d.mw, mods=Qt.ControlModifier)
    yield 1200
    dlg = d.mw.findChild(QtWidgets.QDialog, "WQ_NewDialog")
    if dlg is None:
        dlg = next(w for w in QtWidgets.QApplication.topLevelWidgets() if w.objectName() == "WQ_NewDialog" and w.isVisible())
    b = dlg.findChild(QtWidgets.QToolButton, "new_part")
    p = d.center(b); yield d.move(p, 800); d.click(p); yield 700
    ok = dlg.findChild(QtWidgets.QDialogButtonBox).button(QtWidgets.QDialogButtonBox.Ok)
    p = d.center(ok); yield d.move(p, 700); d.click(p); yield 1500
    yield from d.until(lambda: r.kind == "part")
    yield d.say(L("命令区上面一排是页。零件有特征、草图、钣金、焊件、曲面、评估……", "The top row of the ribbon holds the tabs. A part has Features, Sketch, Sheet Metal, Weldments, Surfaces, Evaluate…"))
    yield 600
    for key in ("sketch", "sheetmetal", "surface", "evaluate", "features"):
        yield from d.rb_tab(key)
        yield 900
    yield d.say(L("大按钮是常用的；带 ▾ 的是一组：点按钮本身执行第一个，点小箭头弹出这一组", "Big buttons are the common ones; a button with ▾ is a group: the button runs the first command, the arrow opens the group"))
    page = r.pages["features"]
    yield from group_menu(d, page, "PartDesign_Fillet", ["PartDesign_Fillet", "WQ_VariableFillet", "WQ_FaceFillet", "WQ_FullRoundFillet"])
    yield d.say(L("记不住在哪一页：Ctrl+F，打名字——中文、英文、SolidWorks 叫法、FreeCAD 叫法都认", "Can't remember the tab? Ctrl+F and type the name — English, Chinese, the SolidWorks or the FreeCAD name"))
    s = r.search
    p = d.center(s); yield d.move(p, 800); d.click(p); yield 500
    d.keys(L("拉伸", "extruded"), w=s)
    yield 2600
    log("search", s.text(), s.popup.isVisible(), s.model.rowCount())
    yield d.say(L("回车就执行第一个；这次按 Esc 不执行", "Enter runs the first hit; this time press Esc"))
    yield 1500
    d.key(Qt.Key_Escape, w=s)
    s.clear()
    yield 1200
    yield d.say(L("每一页最后一个按钮是选择过滤器：只选面、只选边……", "The last button on every tab is the selection filter: faces only, edges only…"))
    yield from group_menu(d, page, "WQ_FilterFaces", ["WQ_FilterFaces", "WQ_FilterEdges", "WQ_FilterOff"])
    yield d.say(L("页跟着文档换：打开整机装配，页换成装配体的", "The tabs follow the document: open the machine assembly and they become the assembly tabs"))
    yield 1500
    yield d.skip(True)
    App.openDocument(os.path.join(model_dir(), "WQ-LS.FCStd"))
    Gui.runCommand("Std_ViewIsometric")
    yield from d.until(lambda: r.kind == "assembly")
    yield 2500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield 600
    yield d.skip(False)
    yield 900
    p = d.center(r.tabs); yield d.move(p, 800); d.ring(p)
    yield 2500
    log("check", "kind", r.kind)
    assert r.kind == "assembly"
    yield d.say(L("按钮上的字照 SolidWorks 中文版；鼠标停在按钮上，提示里还写着 FreeCAD 原来的命令名", "Button names follow SolidWorks; hover a button and the tooltip also shows FreeCAD's original name"))
    yield 2500


def main():
    d = Director()
    d.run(script(d))


boot(main)
