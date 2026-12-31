"""第 18 课（第三版）：关节模组安装座 → 自动出图 → 自动标公差（公差表一次标上）。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, L, Qt, QtCore, QtWidgets
import steps, v2, v3


def script(d):
    yield d.skip(True)
    doc = v3.open_doc("wqcad-l18-seat.FCStd")
    yield 1500
    yield d.skip(False)
    yield d.say(L("这是关节模组的安装座：直径 156 的圆盘，带一圈定位凸台", "This is the mounting seat of the joint module: a Ø156 disc with a locating ring"))
    yield 2500
    body = next(o for o in doc.Objects if o.TypeId == "PartDesign::Body")
    yield from v2.tree_click(d, body.Label)
    yield d.say(L("选中它，点“自动生成工程图”", "Select it and click Auto-Generate Drawing"))
    yield 1500
    yield from d.rb("WQ_AutoDrawing")
    yield d.skip(True)
    yield from d.until(lambda: v3.dialog("WQ_AutoToleranceDialog") is not None, 120000)
    yield 800
    yield d.skip(False)
    dlg = v3.dialog("WQ_AutoToleranceDialog")
    t = dlg.findChild(QtWidgets.QTableWidget, "rows")
    rows = [[t.item(i, k).text() for k in range(3)] for i in range(t.rowCount())]
    log("rows", rows)
    v2.check_eq("h8", any("h8" in r[1] for r in rows), True)
    v2.check_eq("H13", any("H13" in r[1] for r in rows), True)
    yield d.say(L("图画好以后弹出这张公差表：标在哪、取多少、依据是什么", "Once the drawing is ready this table appears: where, what value, and on what basis"))
    yield 4500
    yield d.say(L("外圆 156 作基准，取 h8；通孔取 H13，后面写着国标号。螺纹孔的 6H 已经写在图上的孔标注里", "The Ø156 outside is a datum, h8. Clearance holes get H13, with the standard named. The 6H of the threaded holes is already in the hole callout"))
    yield from v3.scroll(t, 0.5, 3500)
    yield 2500
    yield d.say(L("位置度不是随便给的：M5 的孔，5.5 减 5 再除以 2，正好 0.25", "Position tolerances are calculated: for the M5 holes, 5.5 minus 5, divided by 2, gives 0.25"))
    yield from v3.scroll(t, 1.0, 3500)
    yield 2500
    yield d.say(L("取值可以直接改，不要的去掉勾。看过没问题，点“全部标上”", "You can edit any value or untick a row. When you are happy, click Place All"))
    yield 3000
    yield from v2.press(d, dlg, "ok")
    yield d.skip(True)
    yield from d.until(lambda: v3.dialog("WQ_AutoToleranceDialog") is None, 60000)
    yield from d.until(lambda: v3.dialog() is not None, 40000)      # 排开以后才出“还缺什么”的清单
    yield 1500
    yield d.skip(False)
    if v3.dialog():
        yield d.say(L("软件再查一遍，这张图只缺一样：技术要求里写明未注公差按哪个标准", "The software checks once more. Only one thing is missing: a note saying which standard covers untoleranced dimensions"))
        yield 3500
        yield from v3.close_checklist(d)
    v3.fit()
    yield 1000
    yield d.say(L("公差、基准、位置度、粗糙度一次全标上了，而且自动排开，不压线", "Tolerances, datums, position and roughness are all placed at once and arranged clear of each other"))
    yield 5000
    yield from v3.zoom(d, 0.32, 0.45, 5, 130)
    yield 5000
    v3.fit()
    yield d.say(L("标着“设计取值”的是软件的建议，发出去以前请设计的人看一眼", "Rows marked as design choices are suggestions; have the designer check them before release"))
    yield 3000


def main():
    d = Director()
    d.run(script(d))


boot(main)
