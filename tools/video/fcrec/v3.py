"""第三版录屏公用：打开附件里的模型、等命令做完、工程图缩放。"""
import os
import re

import FreeCAD as App
import FreeCADGui as Gui
from director import L, Qt, QtCore, QtWidgets, log
import v2

REC = os.environ["WQ_REC"]


def open_doc(name):
    doc = App.openDocument(os.path.join(REC, name))
    Gui.ActiveDocument.ActiveView.viewIsometric()
    Gui.ActiveDocument.ActiveView.fitAll()
    return doc


def dialog(name=None):
    """现在开着的对话框（按 objectName 找，或者任何一个）"""
    for w in QtWidgets.QApplication.topLevelWidgets():
        if isinstance(w, QtWidgets.QDialog) and w.isVisible() and (name is None or w.objectName() == name):
            return w
    return None


def button(root, *texts):
    root = root or Gui.getMainWindow()
    for b in root.findChildren(QtWidgets.QAbstractButton):
        if b.isVisible() and any(re.search(t, b.text().replace("&", "")) for t in texts):
            return b
    log("button miss", texts)
    return None


def page_view():
    """当前工程图窗口里的画面（QGraphicsView）"""
    ws = [w for w in Gui.getMainWindow().findChildren(QtWidgets.QGraphicsView) if w.isVisible() and w.width() > 400]
    return max(ws, key=lambda w: w.width() * w.height()) if ws else None


def zoom(d, x, y, steps, ms=60):
    """在图纸画面的 (x, y)（0–1）处滚轮缩放"""
    w = page_view()
    p = w.viewport().mapToGlobal(QtCore.QPoint(int(w.viewport().width() * x), int(w.viewport().height() * y)))
    yield d.move(p, 700)
    from PySide import QtGui
    for _ in range(abs(steps)):
        lp = w.viewport().mapFromGlobal(p)
        ev = QtGui.QWheelEvent(QtCore.QPointF(lp), QtCore.QPointF(p), QtCore.QPoint(0, 0), QtCore.QPoint(0, 120 if steps > 0 else -120), Qt.NoButton, Qt.NoModifier, Qt.NoScrollPhase, False)
        QtWidgets.QApplication.sendEvent(w.viewport(), ev)
        yield ms


def fit():
    Gui.SendMsgToActiveView("ViewFit") if not hasattr(Gui.ActiveDocument.ActiveView, "sendMessage") else Gui.ActiveDocument.ActiveView.sendMessage("ViewFit")


def dims(page):
    return sorted(round(float(v.getRawValue()), 2) for v in page.Views if v.isDerivedFrom("TechDraw::DrawViewDimension"))


def the_page(doc):
    return next(o for o in doc.Objects if o.TypeId == "TechDraw::DrawPage")


def row(label, root=None):
    """任务面板里“标签：输入框”那一行的输入框（按标签文字找）"""
    F = QtWidgets.QFormLayout
    for f in QtWidgets.QApplication.allWidgets():
        top = f.layout() if f.isVisible() else None
        for lay in ([top] if isinstance(top, F) else f.findChildren(F) if top else []):
            for i in range(lay.rowCount()):
                a, b = lay.itemAt(i, F.LabelRole), lay.itemAt(i, F.FieldRole)
                if a and b and a.widget() and b.widget() and b.widget().isVisible() and re.search(label, a.widget().text()):
                    return b.widget()
    log("FAIL row miss", label)
    return None


def push(d, text, ms=700):
    """滚到看得见，点任务面板 / 窗口里写着 text 的按钮"""
    import steps
    b = next(w for w in QtWidgets.QApplication.allWidgets() if isinstance(w, QtWidgets.QPushButton) and w.isVisible() and re.search(text, w.text()))
    steps.show(b)
    yield 300
    yield from v2.click_later(d, b, ms)


def fill(d, label, text):
    import steps
    w = row(label)
    steps.show(w)
    yield 300
    yield from v2.type_into(d, w, text)


def maybe_msg(d, timeout=2500, ms=1800):
    """有提示框就停一下、点确定；没有就往下走"""
    t = 0
    while t < timeout:
        m = v2.modal()
        if isinstance(m, QtWidgets.QMessageBox):
            log("msg", m.text().replace("\n", " | "))
            yield ms
            b = m.buttons()[0]
            yield from v2.click_later(d, b)
            return
        yield 200
        t += 200


def turn(deg, axis=(0, 0, 1), steps=60, ms=50):
    """三维视图绕过模型中心的轴慢慢转"""
    v = Gui.ActiveDocument.ActiveView
    r0 = v.getCameraOrientation()
    for k in range(1, steps + 1):
        v.setCameraOrientation(App.Rotation(App.Vector(*axis), deg * k / steps).multiply(r0))
        yield ms


def scroll(tb, frac, ms=4000):
    sb = tb.verticalScrollBar()
    a, b = sb.value(), int(sb.maximum() * frac)
    n = max(1, ms // 60)
    for k in range(n + 1):
        sb.setValue(int(a + (b - a) * k / n))
        yield 60


def close_checklist(d):
    """自动出图后“这张图还缺几样”的清单：点“知道了”"""
    yield from d.until(lambda: dialog() is not None and button(dialog(), "知道了", "^Close") is not None, 4000)
    if dialog():
        b = button(dialog(), "知道了", "^Close")
        yield from v2.click_later(d, b)
        yield 500


def frame_left(d, right_px):
    """等轴测、充满，再把相机往右挪 right_px 像素：模型落在“AI 设计零件”窗口左边看得见的地方（不用 pivy：改相机描述字符串）"""
    import re
    v = Gui.ActiveDocument.ActiveView
    v.viewIsometric()
    v.fitAll()
    cam = v.getCamera()
    m = re.search(r"height\s+([-\d.e+]+)", cam)
    h = float(m.group(1)) if m else 100.0
    vp = v.getSize()
    k = right_px * h / max(1, vp[1])
    r = v.getCameraOrientation().multVec(App.Vector(1, 0, 0))
    mp = re.search(r"position\s+([-\d.e+]+)\s+([-\d.e+]+)\s+([-\d.e+]+)", cam)
    x, y, z = (float(mp.group(i)) for i in (1, 2, 3))
    cam = cam[:mp.start()] + f"position {x + r.x * k} {y + r.y * k} {z + r.z * k}" + cam[mp.end():]
    v.setCamera(cam)


def widen(px):
    """把左边的“模型 / 任务”栏拉宽到 px，面板上的字不被裁"""
    mw = Gui.getMainWindow()
    ds = [w for w in mw.findChildren(QtWidgets.QDockWidget) if w.isVisible() and mw.dockWidgetArea(w) == Qt.LeftDockWidgetArea]
    if ds:
        mw.resizeDocks(ds, [px] * len(ds), Qt.Horizontal)
    log("widen", [(w.objectName(), w.width()) for w in ds])


def left(w):
    """面板太宽时 steps.show 会把它横着滚走：滚回最左边"""
    p = w.parentWidget()
    while p is not None:
        if isinstance(p, QtWidgets.QScrollArea):
            p.horizontalScrollBar().setValue(0)
        p = p.parentWidget()
    if isinstance(w, QtWidgets.QAbstractScrollArea):
        w.horizontalScrollBar().setValue(0)
