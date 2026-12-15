"""第 30 课 检验特性 ②（最后一段，问渠 CAD）：首件报告签字以后，〔取回检验结果〕给气泡上色：合格绿、不合格红。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2
from l30a import fit
from l30b import open_drawing, URL


def script(d):
    yield d.skip(True)
    from wenquest import charballoons as CB
    doc, page = open_drawing()
    CB.set_server(URL, os.environ.get("WQO_DEMO_TOKEN", ""))
    yield 2000
    fit()
    yield 800
    yield d.skip(False)
    yield d.say(L("回到问渠 CAD：〔注解 → 检验特性 → 取回检验结果〕", "Back in WenQuest CAD: Annotation → Inspection → Inspection Results"))
    yield 2500
    yield from d.rb("WQ_InspectionResults")
    yield from v2.msg_ok(d, 3500)
    log("results", getattr(d, "_msg", ""))
    mw = Gui.getMainWindow()                     # 鼠标挪到图纸右下角空白处，别停在气泡上（预选高亮会把气泡染成橙色）
    yield d.move(mw.mapToGlobal(QtCore.QPoint(mw.width() - 260, mw.height() - 120)))
    cols = {b.Text: tuple(round(x, 2) for x in b.ViewObject.Color[:3]) for b in CB._balloons(page).values()}
    log("colours", cols)
    v2.check_eq("fail red", cols.get("7"), (0.85, 0.1, 0.1))
    v2.check_eq("pass green", cols.get("2"), (0.13, 0.55, 0.13))
    yield d.say(L("7 号 ⌀8 h7 不合格，标红；其余 7 项合格，标绿", "Number 7, ⌀8 h7, failed: red; the other 7 passed: green"))
    yield 6000


def main():
    d = Director()
    d.run(script(d))


boot(main)
