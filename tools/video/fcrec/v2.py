"""第二版录屏（问渠命令区）公用的几步：准备零件、点面 / 边、填对话框、核数。

核数：check(名字, 实际, 应该, 允差) 写进 director.log（"CHECK ok/FAIL …"）；rec 之后 grep FAIL，有就不交。
"""
import os

import FreeCAD as App
import FreeCADGui as Gui
import Part
import Sketcher
from director import QtCore, QtWidgets, Qt, log, L

V = App.Vector


# ------------------------------------------------------------ 核数
def check(name, got, want, tol=1e-3):
    ok = got is not None and abs(got - want) <= tol * max(1.0, abs(want))
    log("CHECK", "ok" if ok else "FAIL", name, "got", got, "want", want)
    return ok


def check_eq(name, got, want):
    ok = got == want
    log("CHECK", "ok" if ok else "FAIL", name, "got", got, "want", want)
    return ok


# ------------------------------------------------------------ 准备（录像里剪掉，或在字幕里说“先准备好”）
def new_part(name=None):
    doc = App.newDocument(name or L("零件1", "Part1"))
    body = doc.addObject("PartDesign::Body", "Body")
    Gui.ActiveDocument.ActiveView.setActiveObject("pdbody", body)
    return doc, body


def rect_sketch(body, x0, y0, w, h, plane="XY_Plane", name="Sketch", attach=None):
    doc = body.Document
    sk = body.newObject("Sketcher::SketchObject", name)
    if attach is None:
        sk.AttachmentSupport = [(_plane(body, plane), "")]
        sk.MapMode = "FlatFace"
    else:
        sk.AttachmentSupport = attach
        sk.MapMode = "FlatFace"
    pts = [V(x0, y0, 0), V(x0 + w, y0, 0), V(x0 + w, y0 + h, 0), V(x0, y0 + h, 0)]
    for i in range(4):
        sk.addGeometry(Part.LineSegment(pts[i], pts[(i + 1) % 4]))
    for i in range(4):
        sk.addConstraint(Sketcher.Constraint("Coincident", i, 2, (i + 1) % 4, 1))
    sk.addConstraint(Sketcher.Constraint("Horizontal", 0))
    sk.addConstraint(Sketcher.Constraint("Horizontal", 2))
    sk.addConstraint(Sketcher.Constraint("Vertical", 1))
    sk.addConstraint(Sketcher.Constraint("Vertical", 3))
    doc.recompute()
    return sk


def circle_sketch(body, cx, cy, r, plane="XY_Plane", name="Sketch", attach=None):
    sk = body.newObject("Sketcher::SketchObject", name)
    sk.AttachmentSupport = attach or [(_plane(body, plane), "")]
    sk.MapMode = "FlatFace"
    sk.addGeometry(Part.Circle(V(cx, cy, 0), V(0, 0, 1), r))
    body.Document.recompute()
    return sk


def _plane(body, role):
    for o in body.Origin.OriginFeatures:
        if o.Role == role:
            return o
    raise KeyError(role)


def pad(body, sk, length, name="Pad"):
    p = body.newObject("PartDesign::Pad", name)
    p.Profile = sk
    p.Length = length
    sk.Visibility = False
    body.Document.recompute()
    return p


def box_body(lx, ly, lz, name=None):
    doc, body = new_part(name)
    sk = rect_sketch(body, 0, 0, lx, ly)
    p = pad(body, sk, lz)
    return doc, body, p


def iso_fit():
    Gui.runCommand("Std_ViewIsometric")
    Gui.ActiveDocument.ActiveView.fitAll()


# ------------------------------------------------------------ 点面、点边（真鼠标；点不中就照样选上并记一笔）
def _face_point(shape, fi):
    f = shape.Faces[fi - 1]
    u0, u1, v0, v1 = f.ParameterRange
    return f.valueAt((u0 + u1) / 2, (v0 + v1) / 2)


def _edge_point(shape, ei):
    e = shape.Edges[ei - 1]
    return e.valueAt((e.FirstParameter + e.LastParameter) / 2)


def pick(d, obj, sub, add=False, at=None):
    """yield from pick(d, pad, "Face6")：鼠标移到那个面 / 边上点一下（add：按住 Ctrl 加选）。"""
    shape = obj.Shape
    kind, idx = ("Face", int(sub[4:])) if sub.startswith("Face") else ("Edge", int(sub[4:]))
    pt = at or (_face_point(shape, idx) if kind == "Face" else _edge_point(shape, idx))
    p = d.model_pt(pt.x, pt.y, pt.z)
    yield d.move(p, 800)
    if not add:
        Gui.Selection.clearSelection()
    before = [(s.Object, n) for s in Gui.Selection.getSelectionEx() for n in s.SubElementNames]
    d.click(p, mods=Qt.ControlModifier if add else Qt.NoModifier)
    yield 500
    got = [n for s in Gui.Selection.getSelectionEx() for n in s.SubElementNames]
    if not any(n.split(".")[-1] == sub for n in got):
        log("pick fallback", obj.Name, sub, got)     # 点到了别的面（比如背面看不见）：恢复原来的选择，再照样选上
        Gui.Selection.clearSelection()
        for o, n in before:
            Gui.Selection.addSelection(o.Document.Name, o.Name, n)
        Gui.Selection.addSelection(obj.Document.Name, obj.Name, sub, pt.x, pt.y, pt.z)
        yield 300


# ------------------------------------------------------------ 对话框
def modal():
    w = QtWidgets.QApplication.activeModalWidget()
    if w is not None:
        return w
    ws = [x for x in QtWidgets.QApplication.topLevelWidgets() if isinstance(x, QtWidgets.QDialog) and x.isVisible()]
    return ws[-1] if ws else None


def wait_dialog(d, timeout=8000):
    yield from d.until(lambda: modal() is not None, timeout)


def type_into(d, w, text, ms=600):
    """点进输入框，全选，打字（真键盘）"""
    p = d.center(w)
    yield d.move(p, ms)
    d.click(p)
    yield 200
    if isinstance(w, QtWidgets.QAbstractSpinBox):
        w.selectAll()
    elif isinstance(w, QtWidgets.QLineEdit):
        w.selectAll()
    elif isinstance(w, QtWidgets.QComboBox) and w.isEditable():
        w.lineEdit().selectAll()
        w = w.lineEdit()
    d.keys(str(text), w=w)
    yield 350


def fill(d, values, dlg=None):
    """依次填对话框里的数字框（QDoubleSpinBox / QSpinBox），values 里 None 表示不改"""
    dlg = dlg or modal()
    boxes = [b for b in dlg.findChildren(QtWidgets.QAbstractSpinBox) if b.isVisible()]
    boxes.sort(key=lambda b: (b.mapTo(dlg, QtCore.QPoint(0, 0)).y(), b.mapTo(dlg, QtCore.QPoint(0, 0)).x()))
    for b, v in zip(boxes, values):
        if v is not None:
            yield from type_into(d, b, v)


def press(d, dlg=None, which="ok", ms=700):
    """点对话框的确定 / 取消（或按钮上写的字）"""
    dlg = dlg or modal()
    bb = dlg.findChild(QtWidgets.QDialogButtonBox)
    if which in ("ok", "cancel") and bb is not None:
        b = bb.button(QtWidgets.QDialogButtonBox.Ok if which == "ok" else QtWidgets.QDialogButtonBox.Cancel)
    else:
        b = next(x for x in dlg.findChildren(QtWidgets.QPushButton) if x.isVisible() and x.text().replace("&", "") == which)
    p = d.center(b)
    yield d.move(p, ms)
    d.ring(p)
    QtCore.QTimer.singleShot(0, lambda: d.click(p, ring=False))   # 下一轮再点：按钮若再开模态对话框，不卡剧本
    yield 800


def task_ok(d):
    """点任务面板的“确定”"""
    for b in QtWidgets.QApplication.allWidgets():
        if isinstance(b, QtWidgets.QPushButton) and b.isVisible() and b.text().replace("&", "") in ("OK", "确定") \
                and b.window() is d.mw:
            p = d.center(b)
            yield d.move(p, 700)
            d.click(p)
            yield 1200
            return
    log("task_ok: no button")
    Gui.Control.closeDialog()
    yield 800


def show_text(d, text, ms=2600):
    yield d.say(text)
    yield ms


def spin(name):
    ws = [w for w in QtWidgets.QApplication.allWidgets() if w.isVisible() and isinstance(w, QtWidgets.QAbstractSpinBox) and w.objectName() == name]
    return ws[0] if ws else None


def feature_live(d, cmd, length=None, field="lengthEdit"):
    """点命令区的凸台 / 凹槽这类，在任务面板里键入长度，确定"""
    import steps
    yield from d.rb(cmd)
    if length is not None:
        yield from d.until(lambda: spin(field) is not None)
        yield 800
        yield from steps.type_into(d, spin(field), f"{length} mm")
    yield from steps.task_ok(d)


def tree_click(d, label):
    p = d.tree_item(label)
    yield d.move(p, 800)
    d.click(p)
    yield 600


def prop_set(d, value, *path):
    """真改属性：点值那一格（单击选中、再单击进编辑），找到属性栏里冒出来的编辑框，全选、键入、回车。
    编辑框没出来返回 False（调用的人照样改，记一笔）。"""
    import steps
    pe, p = steps.prop_pt(d, *path)
    yield d.move(p, 800)
    d.click(p)
    yield 500
    ed = lambda: [w for w in pe.findChildren(QtWidgets.QWidget) if w.isVisible()
                  and isinstance(w, (QtWidgets.QLineEdit, QtWidgets.QAbstractSpinBox))]
    if not ed():
        d.click(p, ring=False, double=True)
        yield 600
    if not ed():
        pe.edit(pe.indexAt(pe.viewport().mapFromGlobal(p)))
        yield 500
    ws = ed()
    log("prop editor", path, [w.metaObject().className() for w in ws])
    if not ws:
        d._prop_ok = False
        return
    w = ws[0]
    if isinstance(w, QtWidgets.QAbstractSpinBox):
        w.selectAll()
        tgt = w
    else:
        w.selectAll()
        tgt = w
    d.keys(str(value), w=tgt)
    yield 500
    d.key(Qt.Key_Return, tgt)
    yield 900
    d._prop_ok = True


def click_later(d, w, ms=700):
    """点一个按钮（下一轮事件里点，按钮开模态对话框也不卡剧本）"""
    p = d.center(w)
    yield d.move(p, ms)
    d.ring(p)
    QtCore.QTimer.singleShot(0, lambda: d.click(p, ring=False))
    yield 700


def cell_edit(d, table, row, col, text):
    """双击表格的格子，全选，键入，回车"""
    table.scrollToItem(table.item(row, col))
    rect = table.visualItemRect(table.item(row, col))
    p = table.viewport().mapToGlobal(rect.center())
    yield d.move(p, 700)
    d.click(p, double=True)
    yield 500
    ed = [w for w in table.findChildren(QtWidgets.QLineEdit) if w.isVisible()]
    if not ed:
        table.editItem(table.item(row, col))
        yield 300
        ed = [w for w in table.findChildren(QtWidgets.QLineEdit) if w.isVisible()]
    log("cell editor", bool(ed))
    w = ed[0]
    w.selectAll()
    d.keys(str(text), w=w)
    yield 400
    d.key(Qt.Key_Return, w)
    yield 1000


def edge_name(shape, p0, p1):
    a, b = V(*p0), V(*p1)
    for i, e in enumerate(shape.Edges, 1):
        v = [x.Point for x in e.Vertexes]
        if len(v) == 2 and ((v[0] - a).Length < 1e-6 and (v[1] - b).Length < 1e-6 or (v[0] - b).Length < 1e-6 and (v[1] - a).Length < 1e-6):
            return "Edge%d" % i
    raise LookupError((p0, p1))


def face_name(shape, axis, value):
    for i, f in enumerate(shape.Faces, 1):
        bb = f.BoundBox
        lo, hi = [(bb.XMin, bb.XMax), (bb.YMin, bb.YMax), (bb.ZMin, bb.ZMax)][axis]
        if abs(lo - value) < 1e-6 and abs(hi - value) < 1e-6:
            return "Face%d" % i
    raise LookupError((axis, value))


def end_radius(shape, x):
    out = []
    for f in shape.Faces:
        bb = f.BoundBox
        if abs(bb.XMin - x) < 1e-6 and abs(bb.XMax - x) < 1e-6:
            for e in f.Edges:
                if e.Curve.__class__.__name__ != "Line":
                    t = 0.5 * (e.FirstParameter + e.LastParameter)
                    out.append(1.0 / e.curvatureAt(t))
    return out[0] if len(out) == 1 else None


def prop_group(name):
    """属性栏里含 name 这一行的组名（组名随语言、对象类型变）"""
    pe = [w for w in QtWidgets.QApplication.allWidgets() if w.isVisible() and w.metaObject().className() == "Gui::PropertyEditor::PropertyEditor"][0]
    m = pe.model()
    for r in range(m.rowCount()):
        g = m.index(r, 0)
        if name in [m.data(m.index(k, 0, g)) for k in range(m.rowCount(g))]:
            return m.data(g)
    log("prop_group: none", name)
    return None


def panel_combo(d, name, text):
    """任务面板里名叫 name 的下拉框，真点开、点 text 那一项"""
    import steps
    cb = [w for w in QtWidgets.QApplication.allWidgets() if w.isVisible() and isinstance(w, QtWidgets.QComboBox) and w.objectName() == name]
    if not cb:
        log("panel_combo: none", name)
        return
    log("combo items", name, [cb[0].itemText(k) for k in range(cb[0].count())])
    yield from steps.combo_pick(d, cb[0], text)


def prop_combo(d, value, *path):
    """真改枚举属性：点值那一格，属性栏里冒出下拉框，弹开、点 value 那一项。下拉框没出来设 d._prop_ok = False。"""
    import shiboken6
    import steps
    pe, p = steps.prop_pt(d, *path)
    yield d.move(p, 800)
    d.click(p)
    yield 600
    cb = [w for w in pe.findChildren(QtWidgets.QComboBox) if w.isVisible()]
    if not cb:
        d.click(p, ring=False)
        yield 600
        cb = [w for w in pe.findChildren(QtWidgets.QComboBox) if w.isVisible()]
    d._prop_ok = False
    if not cb:
        log("prop_combo: no combo", path)
        return
    c = cb[0]
    items = [c.itemText(k) for k in range(c.count())]
    log("prop_combo items", path, items)
    if value not in items:
        return
    i = items.index(value)
    c.showPopup()
    yield 700
    if not shiboken6.isValid(c):
        return
    view = c.view()
    ip = view.viewport().mapToGlobal(view.visualRect(c.model().index(i, 0)).center())
    yield d.move(ip, 600)
    if not shiboken6.isValid(c):
        return
    d.ring(ip)
    c.setCurrentIndex(i)
    c.activated.emit(i)
    c.hidePopup()
    d.key(Qt.Key_Return, pe)
    d._prop_ok = True
    yield 900


def file_dialog(d, path, timeout=8000):
    """Qt 自己的文件对话框（Linux 上不是系统的）：等它出来，在文件名框里打完整路径，点“打开 / 保存 / 选择”（回车）。"""
    yield from d.until(lambda: isinstance(modal(), QtWidgets.QFileDialog), timeout)
    yield 700
    dlg = modal()
    if not isinstance(dlg, QtWidgets.QFileDialog):
        log("file_dialog: none")
        return
    ed = [w for w in dlg.findChildren(QtWidgets.QLineEdit) if w.isVisible()]
    ed = [w for w in ed if w.objectName() == "fileNameEdit"] or ed
    log("file_dialog", dlg.windowTitle(), [w.objectName() for w in ed])
    yield from type_into(d, ed[0], path)
    yield 500
    bb = dlg.findChild(QtWidgets.QDialogButtonBox)
    b = bb.buttons()[0] if bb else None
    for x in (bb.buttons() if bb else []):
        if bb.buttonRole(x) == QtWidgets.QDialogButtonBox.AcceptRole:
            b = x
    p = d.center(b)
    yield d.move(p, 600)
    d.ring(p)
    QtCore.QTimer.singleShot(0, lambda: d.click(p, ring=False))
    yield 1000


def msg_ok(d, ms=2500):
    """等提示框（QMessageBox）出来，停一会儿让人看清，点确定。返回框里的字。"""
    yield from d.until(lambda: isinstance(modal(), QtWidgets.QMessageBox), 8000)
    m = modal()
    text = m.text() if isinstance(m, QtWidgets.QMessageBox) else ""
    log("msg", text.replace("\n", " | "))
    d._msg = text
    yield ms
    if isinstance(m, QtWidgets.QMessageBox):
        b = m.defaultButton() or m.buttons()[0]
        p = d.center(b)
        yield d.move(p, 600)
        d.ring(p)
        QtCore.QTimer.singleShot(0, lambda: d.click(p, ring=False))
        yield 900


def save_answer(doc, name):
    """第 22–29 课：剧本建好的模型就是答案模型（只在中文那遍存，英文界面另存 -en）"""
    import os
    d = os.path.join(os.environ.get("WQ_REC", "/tmp"), "answers")
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, name + ("-en" if L("zh", "en") == "en" else "") + ".FCStd")
    try:
        doc.saveCopy(p)          # 存副本：不改文档名（saveAs 会把标签页名换掉，录在片尾里）
        log("answer saved", p)
    except Exception as e:
        log("answer save failed", p, e)


def mdi_tab_3d(d):
    """真点窗口底下的标签，切回三维视图（例如切割清单打开了电子表格窗口以后）"""
    mdi = Gui.getMainWindow().findChild(QtWidgets.QMdiArea)
    tb = mdi.findChild(QtWidgets.QTabBar)
    subs = mdi.subWindowList()
    for i in range(tb.count() if tb else 0):
        if i < len(subs) and subs[i].widget().metaObject().className() == "Gui::View3DInventor":
            p = tb.mapToGlobal(tb.tabRect(i).center())
            yield d.move(p, 700)
            d.click(p)
            yield 900
            return
    log("mdi_tab_3d: no tab")
    for sw in subs:
        if sw.widget().metaObject().className() == "Gui::View3DInventor":
            mdi.setActiveSubWindow(sw)
    yield 600
