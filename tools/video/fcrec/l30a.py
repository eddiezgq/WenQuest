"""第 30 课 检验特性 ①：定位销图（prep_l30）〔注解 → 检验特性 → 检验气泡〕编 1–8（理论正确尺寸 10 不编）；
删掉 40 ±0.1、加 ⌀3 +0.1/0，再编：旧号不动、新的是 9、1 不再用；〔导出特性清单〕出 JSON、QIF、PDF。真操作。"""
import os, sys, shutil, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L, menu_path
import v2
import prep_l30 as P

OUT = "/tmp/WQ-PIN-8" + ("-en" if L("zh", "en") == "en" else "")


def pump(t):
    end = time.time() + t
    while time.time() < end:
        QtWidgets.QApplication.processEvents()
        time.sleep(0.02)


def page_view():
    ws = [w for w in QtWidgets.QApplication.allWidgets() if isinstance(w, QtWidgets.QGraphicsView) and w.isVisible()
          and w.metaObject().className() == "TechDrawGui::QGVPage"]
    return ws[0] if ws else None


def fit():
    """图纸上 x 80–390、y 100–255 毫米这一块（两个视图和全部标注）撑满窗口"""
    gv = page_view()
    if gv is not None:
        gv.fitInView(QtCore.QRectF(800, -2550, 3100, 1550), Qt.KeepAspectRatio)


def nos_of(page):
    from wenquest import charballoons as CB
    return {s: b.Text for s, b in CB._balloons(page).items()}


def script(d):
    yield d.skip(True)
    doc = App.newDocument(L("定位销", "LocatingPin"))
    page, o, views, extra = P.build(doc, L("主视图", "Front"), L("右视图", "Right"), wait=pump)
    page.ViewObject.doubleClicked()
    yield 1500
    fit()
    yield 800
    yield d.skip(False)
    yield d.say(L("定位销 WQ-PIN-8，A 版：图上 8 个带公差的标注，还有一个框起来的理论正确尺寸 10",
                  "Locating pin WQ-PIN-8, revision A: 8 toleranced annotations, plus a boxed basic dimension 10"))
    yield 4500
    yield d.say(L("〔注解 → 检验特性 → 检验气泡〕", "Annotation → Inspection → Inspection Balloons"))
    yield from d.rb("WQ_InspectionBalloons")
    yield from v2.msg_ok(d, 2500)
    nos = nos_of(page)
    v2.check_eq("first", sorted(nos.values(), key=int), [str(i) for i in range(1, 9)])
    v2.check_eq("basic not numbered", "Basic" in nos, False)
    v2.check_eq("order", [nos[s] for s in ("Length", "Head", "Chamfer", "Finish")], ["1", "2", "3", "4"])
    yield d.say(L("8 个检验气泡：主视图从上到下 1–6，右视图 7、8。理论正确尺寸 10 不检验，不编号",
                  "8 inspection balloons: 1–6 in the front view top to bottom, 7 and 8 in the side view. "
                  "The basic dimension 10 is not inspected and gets no number"))
    yield 6000
    yield d.say(L("改图：删掉 40 ±0.1", "Change the drawing: delete 40 ±0.1"))
    yield from v2.tree_click(d, o["Length"].Label)
    yield 600
    yield from menu_path(d, L("编辑", "Edit"), L("删除", "Delete"))
    yield 1500
    m = v2.modal()
    if isinstance(m, QtWidgets.QMessageBox):
        yield from v2.press(d, m, "yes")
    yield 800
    fit()
    v2.check_eq("deleted", doc.getObject("Length") is None, True)
    yield d.skip(True)
    hole = P.add_hole_dim(doc, page, views["front"], extra["hole"])
    doc.recompute()
    yield 800
    yield d.skip(False)
    yield d.say(L("再加一个横孔直径 ⌀3 +0.1/0（标尺寸见第 17 课）", "and add the cross-hole diameter ⌀3 +0.1/0 (dimensioning: lesson 17)"))
    yield 3500
    yield d.say(L("再点一次〔检验气泡〕", "Inspection Balloons again"))
    yield from d.rb("WQ_InspectionBalloons")
    yield from v2.msg_ok(d, 2000)
    after = nos_of(page)
    v2.check_eq("new is 9", after.get(hole.Name), "9")
    v2.check_eq("old kept", all(after[s] == nos[s] for s in nos if s != "Length"), True)
    v2.check_eq("1 not reused", "1" in after.values(), False)
    yield d.say(L("旧号一个没动，新尺寸是 9；1 号空着，以后也不再用", "No old number moved; the new one is 9; number 1 stays unused"))
    yield 5000
    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(OUT, exist_ok=True)
    yield d.say(L("〔导出特性清单〕：选一个文件夹", "Export Characteristics: pick a folder"))
    yield from d.rb("WQ_ExportCharacteristics")
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QFileDialog), 8000)
    yield 800
    dlg = v2.modal()
    dlg.setDirectory(OUT)                     # 对话框里走到这个文件夹（看得见），再点“选择”
    yield 1500
    bb = dlg.findChild(QtWidgets.QDialogButtonBox)
    ok = [b for b in bb.buttons() if bb.buttonRole(b) == QtWidgets.QDialogButtonBox.AcceptRole][0]
    p = d.center(ok)
    yield d.move(p, 600)
    d.click(p)
    yield 1000
    yield from v2.msg_ok(d, 3500)
    files = sorted(os.listdir(OUT))
    log("exported", files)
    v2.check_eq("three files", files, ["WQ-PIN-8.characteristics.json", "WQ-PIN-8.pdf", "WQ-PIN-8.qif"])
    yield d.say(L("三份文件：特性清单 JSON（质量服务器直接读）、QIF 3.0（给三坐标）、带气泡的 PDF（给检验员）",
                  "Three files: the JSON list (read by the quality server), QIF 3.0 (for the CMM), and the PDF with balloons (for the inspector)"))
    yield 5500
    v2.save_answer(doc, "wqcad-l30-pin")


def main():
    d = Director()
    d.run(script(d))


if __name__ == "__main__":
    boot(main)
