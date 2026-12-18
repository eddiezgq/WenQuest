"""第 31 课（问渠 CAM 推送质量服务器）几段剧本共用：打开例子 08 的作业、问渠 CAM 工作台、质量服务器设置、面板里的按钮。

例子 08“测头在机检测”（freecad-ai-parts examples/wenquest-cam/08-probe-inspect）：第一段从例子拷一份到
$WQ_REC/answers/wqcad-l31-probe-block[-en].FCStd，以后各段都打开这一份（作业里记着上次推送的状态，换刀才比得出来）。
环境：WQO_URL（本机质量平台，演示公司，虚构）、WQO_DEMO_TOKEN（ops_l31.py reset 建的令牌，范围 cam:send）、FAP_REPO。"""
import os
import shutil
import sys

import FreeCAD as App
import FreeCADGui as Gui
from director import L, Qt, QtCore, QtWidgets, log  # noqa: F401

import v2

FAP = os.environ.get("FAP_REPO", "/home/claude/freecad-ai-parts")
if FAP not in sys.path:
    sys.path.insert(0, FAP)
EN = L("zh", "en") == "en"
REC = os.environ.get("WQ_REC", "/tmp")
ANS = os.path.join(REC, "answers")
DOCF = os.path.join(ANS, "wqcad-l31-probe-block" + ("-en" if EN else "") + ".FCStd")
EXAMPLE = os.path.join(FAP, "examples", "wenquest-cam", "08-probe-inspect", "probe-block.FCStd")
PRINTOUT = os.path.join(ANS, "wqcad-l31-printout" + ("-en" if EN else "") + ".txt")
# 英文界面：例子是中文建的，树里的名字换成英文界面里同样的叫法（只改标签，不改作业）
EN_LABELS = {"铣型腔": "Pocket milling", "螺旋铣孔 Ø20": "Helical hole milling Ø20", "测头测量": "Probing", "装夹 1": "Setup 1"}


def cam_workbench():
    """问渠 CAM 界面层：注册工作台并切过去（安装包里问渠 CAM 装好后就有）"""
    from freecad_addon.gui import cam_brand
    cam_brand._start_here = lambda: None
    if cam_brand.WORKBENCH not in Gui.listWorkbenches():
        cam_brand.register()
    Gui.activateWorkbench(cam_brand.WORKBENCH)


def server():
    """质量服务器的地址和令牌（第 30 课那个设置，问渠 CAD 和问渠 CAM 共用；令牌要带 cam:send）"""
    from freecad_addon.core import quality_client as C
    p = App.ParamGet(C.PARAM_PATH)
    p.SetString("QualityServer", os.environ.get("WQO_URL", "http://localhost:8100"))
    p.SetString("QualityToken", os.environ.get("WQO_DEMO_TOKEN", ""))


def open_doc(fresh=False):
    os.makedirs(ANS, exist_ok=True)
    if fresh or not os.path.exists(DOCF):
        shutil.copy(EXAMPLE, DOCF)
    doc = App.openDocument(DOCF)
    for o in doc.Objects:
        if o.TypeId == "Part::Feature" and o.ViewObject is not None:     # 零件也显示出来（半透明），刀路看得出在哪
            o.ViewObject.Visibility = True
            o.ViewObject.Transparency = 70
    if EN:
        for o in doc.Objects:
            if o.Label in EN_LABELS:
                o.Label = EN_LABELS[o.Label]
            elif o.Label.startswith("问渠CAM 作业："):
                o.Label = "WenQuest CAM job: " + o.Label.split("：", 1)[1]
    return doc


def job(doc):
    return next(o for o in doc.Objects if type(getattr(o, "Proxy", None)).__name__ == "JobProxy")


def op(doc, kind):
    from freecad_addon.fc import cam_objects as CO
    j = job(doc)
    return next(o for s in CO.setups(j) for o in CO.ops(s) if o.OpKind == kind)


def view(doc):
    """等轴测、看全；作业的刀路显示着"""
    Gui.activeDocument().activeView().viewIsometric()
    Gui.SendMsgToActiveView("ViewFit")


def panel():
    from freecad_addon.gui import cam_tree_panels as P
    return P._LAST


def open_panel(d, label):
    """双击模型树里的作业 / 工序，打开它的面板"""
    p = d.tree_item(label)
    yield d.move(p, 800)
    d.click(p, double=True)
    yield 1800


def disp(name):
    """属性栏里显示的名字：QualityOps → Quality Ops"""
    import re
    return re.sub(r"(?<=[a-z])(?=[A-Z])", " ", name)


def prop_row(name):
    """属性栏里名字是 name 的那一行所在的组（问渠 CAM 的属性组；中英界面里组名写法不同，按子行找）"""
    pe = [w for w in QtWidgets.QApplication.allWidgets() if w.isVisible()
          and w.metaObject().className() == "Gui::PropertyEditor::PropertyEditor"][0]
    m = pe.model()
    for r in range(m.rowCount()):
        g = m.index(r, 0)
        for k in range(m.rowCount(g)):
            if m.data(m.index(k, 0, g)) in (name, disp(name)):
                return m.data(g)
    raise LookupError(name)


def set_list_prop(d, obj, name, lines):
    """列表属性（PropertyStringList）：点值那一格，点它右边的“…”，在弹出的窗口里一行一条地打，确定"""
    import steps
    pe, p = steps.prop_pt(d, prop_row(name), (name, disp(name)))
    yield d.move(p, 800)
    d.click(p)
    yield 500
    d.click(p, ring=False)
    yield 700
    bs = [b for b in pe.findChildren(QtWidgets.QAbstractButton) if b.isVisible()]
    log("list prop buttons", [b.text() for b in bs])
    if bs:
        yield from v2.click_later(d, bs[-1])
        yield from d.until(lambda: v2.modal() is not None, 5000)
        dlg = v2.modal()
        eds = [w for w in (dlg.findChildren(QtWidgets.QPlainTextEdit) + dlg.findChildren(QtWidgets.QTextEdit)) if w.isVisible()] if dlg else []
        log("list prop dialog", dlg and dlg.metaObject().className(), len(eds))
        if eds:
            c = d.center(eds[0])
            yield d.move(c, 600)
            d.click(c)
            eds[0].selectAll()
            d.keys("\n".join(lines), w=eds[0])
            yield 900
            yield from v2.press(d, dlg)
            yield 900
    if list(getattr(obj, name)) != list(lines):
        log("prop fallback", name, repr(getattr(obj, name)))
        setattr(obj, name, list(lines))
        obj.Document.recompute()
        yield 400


def set_prop(d, obj, name, value, typed=None):
    """真改属性栏里的一格；编辑框没出来（或列表属性）就照样改，记一笔"""
    yield from v2.prop_set(d, typed if typed is not None else value, prop_row(name), (name, disp(name)))
    got = getattr(obj, name)
    want = value
    if got != want:
        log("prop fallback", name, repr(got))
        setattr(obj, name, value)
        obj.Document.recompute()
        yield 400


def click(d, w, ms=700):
    yield from v2.click_later(d, w, ms)


def question(d, yes=True, ms=4500):
    """等确认框（QMessageBox.question），停一会儿让人看清，点“是”。返回框里的字。"""
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QMessageBox), 15000)
    m = v2.modal()
    text = m.text() if isinstance(m, QtWidgets.QMessageBox) else ""
    log("question", text.replace("\n", " | "))
    d._msg = text
    yield ms
    if isinstance(m, QtWidgets.QMessageBox):
        b = m.button(QtWidgets.QMessageBox.Yes if yes else QtWidgets.QMessageBox.No) or m.defaultButton()
        p = d.center(b)
        yield d.move(p, 600)
        d.ring(p)
        QtCore.QTimer.singleShot(0, lambda: d.click(p, ring=False))
        yield 1200


def save(doc):
    doc.save()
    log("saved", doc.FileName)
