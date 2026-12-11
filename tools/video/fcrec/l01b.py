"""第 1 课 片段 B（第二版）：鼠标与视图——SolidWorks 的鼠标习惯（中键转、Ctrl + 中键移、滚轮缩放）、适应全部、
Ctrl+1 / 5 / 4 / 7 标准视图、空格“视图方向”、S 键快捷栏、点选零件。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, QtGui, L, model_dir


def drag(d, a, b, button, mods=Qt.NoModifier, ms=1400):
    yield d.move(a, 500)
    d._send(QtCore.QEvent.MouseButtonPress, a, button, button, mods)
    yield 150
    yield d.move(b, ms, buttons=button, mods=mods)
    yield 100
    d._send(QtCore.QEvent.MouseButtonRelease, b, button, Qt.NoButton, mods)
    yield 500


def script(d):
    yield d.skip(True)                        # 读文件那几秒剪掉
    App.openDocument(os.path.join(model_dir(), "WQ-LS.FCStd"))
    Gui.runCommand("Std_ViewIsometric"); Gui.SendMsgToActiveView("ViewFit")
    yield 2700
    Gui.ActiveDocument.ActiveView.fitAll()   # 窗口刚最大化完：再适应一次
    yield 900
    yield d.skip(False)
    sb = d.mw.statusBar()
    p = sb.mapToGlobal(QtCore.QPoint(sb.width() - 330, sb.height() // 2))
    yield d.say(L("状态栏右下角写着“SolidWorks”：问渠 CAD 默认用 SolidWorks 的鼠标习惯", "The status bar reads “SolidWorks”: WenQuest CAD uses the SolidWorks mouse habits by default"))
    yield d.move(p, 900); d.ring(p); yield 2500
    vp = d.vp()
    c = d.center(vp)
    yield d.say(L("按住中键拖 = 旋转", "Middle-drag = rotate"))
    yield from drag(d, c, c + QtCore.QPoint(110, 25), Qt.MiddleButton, ms=1800)
    yield d.say(L("按住 Ctrl，再按住中键拖 = 平移", "Hold Ctrl and middle-drag = pan"))
    yield from drag(d, c, c + QtCore.QPoint(-200, 40), Qt.MiddleButton, Qt.ControlModifier)
    yield d.say(L("滚轮 = 缩放，以鼠标所在点为中心", "Wheel = zoom, around the mouse position"))
    yield d.move(c + QtCore.QPoint(-120, 20), 600)
    for _ in range(4):
        d.wheel(1); yield 250
    yield 600
    for _ in range(3):
        d.wheel(-1); yield 250
    yield 800
    yield d.say(L("转乱了：点“适应全部”，整机回到画面中间", "Lost it? Click “Fit all” and the machine comes back to the middle"))
    yield d.tool("Std_ViewFitAll")
    yield 1500
    yield d.say(L("标准视图：Ctrl+1 前视、Ctrl+5 上视、Ctrl+4 右视、Ctrl+7 等轴测", "Standard views: Ctrl+1 front, Ctrl+5 top, Ctrl+4 right, Ctrl+7 isometric"))
    for k in (Qt.Key_1, Qt.Key_5, Qt.Key_4, Qt.Key_7):
        d.key(k, w=d.vp(), mods=Qt.ControlModifier)
        yield 1600
    Gui.SendMsgToActiveView("ViewFit")
    yield d.say(L("空格：在鼠标处弹出“视图方向”，点一个视向", "Space: “View Orientation” pops up at the mouse; click a view"))
    yield d.move(c + QtCore.QPoint(150, -80), 600)
    d.key(Qt.Key_Space, w=d.vp())
    yield 1000
    m = next((w for w in QtWidgets.QApplication.topLevelWidgets() if w.objectName() == "WQ_ViewOrientationMenu" and w.isVisible()), None)
    log("orient menu", m is not None)
    if m is not None:
        acts = m.actions()
        for a in acts[:1] + acts[6:7]:
            q = m.mapToGlobal(m.actionGeometry(a).center())
            yield d.move(q, 600)
            yield 700
        d.ring(q)
        m.close()
        QtCore.QTimer.singleShot(0, acts[6].trigger)
        yield 1500
    Gui.SendMsgToActiveView("ViewFit")
    yield 800
    yield d.say(L("左键点一个零件：选中、高亮，左下属性里显示它的数据；点空白处取消", "Left-click a part: it is selected and highlighted, its data appear in the properties; click empty space to clear"))
    hw = App.ActiveDocument.getObject("handwheel")
    bb = hw.Shape.BoundBox
    p = d.model_pt(bb.Center.x, bb.Center.y, bb.Center.z)
    yield d.move(p, 900)
    d.click(p)
    yield 2200
    sel = [o.Name for o in Gui.Selection.getSelection()]
    log("check", "selected", sel)
    yield d.say(L("在三维视图里按 S：鼠标处弹出一排常用命令（S 键快捷栏）", "Press S in the 3D view: a bar of common commands appears at the mouse (the S key bar)"))
    q = c + QtCore.QPoint(-250, 120)
    yield d.move(q, 700)
    d.click(q)                 # 先点空白处取消选择
    yield 600
    d.key(Qt.Key_S, w=d.vp())
    yield 2600
    d.key(Qt.Key_Escape, w=d.vp())
    yield 800
    yield d.say(L("FreeCAD 原来的“CAD”导航方式也能换回来：首选项 → 显示 → 导航", "FreeCAD's original “CAD” navigation is still available: Preferences → Display → Navigation"))
    yield 2500


def main():
    d = Director()
    d.run(script(d))


boot(main)
