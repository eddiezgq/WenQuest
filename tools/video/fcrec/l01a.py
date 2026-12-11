"""第 1 课 片段 A（第二版，问渠命令区）：认识界面——打开 WQ-LS 整机，逐块看：菜单、命令区的页、按钮、搜索框、设计树、属性、
三维视图、导航立方体、报告视图、状态栏。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L, model_dir


def show(d, w, text, ms=2600, rect=None):
    yield d.say(text)
    p = d.center(w, rect)
    yield d.move(p, 800)
    d.ring(p)
    yield ms


def script(d):
    from wenquest import ribbon as R
    r = R.ribbon()
    yield d.skip(True)                        # 读文件那几秒剪掉
    App.openDocument(os.path.join(model_dir(), "WQ-LS.FCStd"))
    Gui.runCommand("Std_ViewIsometric"); Gui.SendMsgToActiveView("ViewFit")
    yield 1500
    yield 1200
    Gui.ActiveDocument.ActiveView.fitAll()   # 窗口刚最大化完：再适应一次
    yield 800
    yield d.skip(False)
    yield d.say(L("打开的是 WQ-LS 平缝机整机：95 个零件，按七个部件分组", "This is the complete WQ-LS lockstitch machine: 95 parts in seven groups"))
    yield 2500
    mw = d.mw
    yield from show(d, mw.menuBar(), L("最上面是菜单：FreeCAD 原来的菜单都在，另加一个“问渠”菜单", "At the top, the menus: all of FreeCAD's are still here, plus a “WenQuest” menu"),
                    rect=QtCore.QRect(0, 0, 520, 22))
    yield from show(d, r.tabs, L("下面是问渠命令区。上面一排是页：打开的是装配体，就是装配体的页", "Below it, the WenQuest ribbon. The top row holds the tabs; an assembly is open, so these are the assembly tabs"))
    yield from show(d, r.scroll, L("下面是这一页的按钮，名字和排法照 SolidWorks 的习惯", "Below them, the buttons of this tab, named and arranged the SolidWorks way"))
    s = r.search
    if s is not None:
        yield from show(d, s, L("右上角是搜索框（Ctrl+F）：打命令的名字，回车就执行", "Top right, the search box (Ctrl+F): type a command name and press Enter to run it"))
    t = d.tree()
    for it in t.findItems("WQ-LS", Qt.MatchExactly | Qt.MatchRecursive):
        it.setExpanded(True)
        for k in range(it.childCount()):
            it.child(k).setExpanded(True)
    yield 400
    yield from show(d, t, L("左边是设计树：文件里的每个对象，按建模先后排", "On the left, the design tree: every object in the file, in modelling order"))
    pv = [w for w in QtWidgets.QApplication.allWidgets() if w.isVisible() and w.metaObject().className() == "Gui::PropertyEditor::PropertyEditor"]
    if pv:
        yield from show(d, pv[0], L("左下是属性：选中一个对象，它的位置、颜色、尺寸都在这里", "Bottom left, the properties: select an object to see its placement, colour and sizes"))
    yield from show(d, d.vp(), L("中间最大的是三维视图：中键拖旋转，Ctrl + 中键拖平移，滚轮缩放", "The big area is the 3D view: middle-drag rotates, Ctrl + middle-drag pans, the wheel zooms"))
    vp = d.vp()
    yield from show(d, vp, L("右上角是导航立方体：点它的面，就转到那个方向看", "Top right, the navigation cube: click a face to look from that side"),
                    rect=QtCore.QRect(vp.width() - 170, 0, 170, 170))
    yield d.say(L("报告视图：提示、警告、出错都写在这里（视图 → 面板 → 报告视图）", "The report view: messages, warnings and errors (View → Panels → Report view)"))
    docks = {w.objectName(): w for w in d.mw.findChildren(QtWidgets.QDockWidget)}
    rep = docks.get("Report view")
    rep and rep.setVisible(True)
    yield 1200
    if rep:
        p = d.center(rep); yield d.move(p, 800); d.ring(p)
    yield 2800
    sb = mw.statusBar()
    yield from show(d, sb, L("最下面是状态栏：右下角写着导航方式——SolidWorks", "At the bottom, the status bar: the navigation style at the right reads SolidWorks"),
                    rect=QtCore.QRect(sb.width() - 420, 0, 420, sb.height()))
    rep and rep.setVisible(False)
    yield 600
    yield d.say(L("用过 SolidWorks 的人会觉得眼熟；FreeCAD 的菜单、工具栏、工作台也都还在", "SolidWorks users will feel at home; FreeCAD's menus, toolbars and workbenches are all still there"))
    log("check", "kind", r.kind, "tabs", r.tabs.count())
    assert r.kind == "assembly"
    yield 3000


def main():
    d = Director()
    d.run(script(d))


boot(main)
