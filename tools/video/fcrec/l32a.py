"""第 32 课（第三版）：阶梯轴车削一条龙——建作业、填螺纹和夹具、规则起草、确认、计算并检查。示例机床和刀具是虚构的。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, L, Qt, QtCore, QtWidgets
import steps, v2, v3


def script(d):
    yield d.skip(True)
    import Import
    doc = App.newDocument("Turning")
    Import.insert(os.path.join(v3.REC, "wqcad-l32-shaft.step"), doc.Name)
    doc.recompute()
    v2.iso_fit()
    v3.widen(620)
    part = next(o for o in doc.Objects if getattr(o, "Shape", None) and o.Shape.Solids)
    part.Label = L("阶梯轴", "Stepped shaft")
    yield 1500
    yield d.skip(False)
    yield d.say(L("这根阶梯轴要上数控车床。机床和刀具用示例的，是虚构的", "This stepped shaft goes on a CNC lathe. The machine and tools here are fictional examples"))
    yield 2500
    yield from v2.tree_click(d, part.Label)
    yield d.say(L("选中零件，加工页，“新建车削作业”", "Select the part, open the Machining tab, click New Turning Job"))
    yield from d.rb("FAP_CamNewTurnJob")
    yield from v3.maybe_msg(d)
    from freecad_addon.fc import cam_objects as CO
    from freecad_addon.gui import cam_tree_panels as CP
    yield from d.until(lambda: any(CO.is_job(o) for o in doc.Objects))
    job = next(o for o in doc.Objects if CO.is_job(o))
    v3.widen(620)
    v2.iso_fit()
    Gui.Selection.clearSelection()
    yield 1500
    yield d.say(L("软件认出外圆、槽和内孔，分好右端、左端两次装夹", "The software found the diameters, the groove and the bore, and set up two chuckings, right end and left end"))
    yield 3500
    yield d.say(L("模型上没画螺纹，要自己填：从右端面起 26 毫米，M24，螺距 1.5", "The thread is not modelled, so type it in: 26 mm from the right face, M24, pitch 1.5"))
    yield from v3.fill(d, "螺纹|Thread", "0, -26, 24, 1.5")
    yield d.say(L("夹具填卡爪夹多长、外径多大，材料选 C45E", "Enter the jaw grip length and diameter, and choose C45E for the material"))
    yield from v3.fill(d, "夹具|Fixture", "15, 80")
    w = v3.row("工件材料|Workpiece material")
    k = [i for i in range(w.count()) if "C45E" in w.itemText(i)]
    log("mat", [w.itemText(i) for i in range(w.count())][:8])
    yield from steps.combo_pick(d, w, k[0])
    yield d.say(L("点“规则起草”", "Click Rule draft"))
    yield from v3.push(d, "规则起草|Rule")
    yield from d.until(lambda: sum(len(CO.ops(s)) for s in CO.setups(job)) >= 8, 60000)
    yield 1200
    n = sum(len(CO.ops(s)) for s in CO.setups(job))
    log("ops", [(s.Label, [o.Label for o in CO.ops(s)]) for s in CO.setups(job)])
    v2.check_eq("ops", n, 8)
    yield d.say(L("一共 8 道：右端粗车、精车、切槽、车螺纹、钻孔、镗孔，左端粗车、精车", "Eight operations: rough, finish, groove, thread, drill and bore on the right end; rough and finish on the left"))
    yield 5500
    yield d.say(L("软件只起草，要人确认。双击能看每一道的刀和参数；都看过，就选作业，点“确认工序”", "The software only drafts; a person confirms. Double-click an operation to see its tool and data. When all are checked, select the job and click Confirm"))
    yield 2500
    Gui.Control.closeDialog()
    yield 700
    yield from v2.tree_click(d, job.Label)
    yield from d.rb("FAP_CamOpConfirm")
    yield from v3.maybe_msg(d)
    yield 800
    yield d.say(L("回到作业面板，点“计算并检查”", "Go back to the job panel and click Calculate and check"))
    yield from d.rb("FAP_CamJob")
    yield 900
    v3.widen(620)
    yield 500
    yield from v3.push(d, "计算并检查|Calculate")
    yield d.skip(True)
    yield from d.until(lambda: "2.8" in CP._LAST.summary.text(), 120000)
    yield 1500
    yield d.skip(False)
    log("summary", CP._LAST.summary.text(), "|", CP._LAST.status.text())
    v2.check_eq("2.8 min", "2.8" in CP._LAST.summary.text(), True)
    ch = CP._LAST.checks
    log("checks", [ch.item(i).text() for i in range(ch.count())])
    steps.show(CP._LAST.summary)
    v3.left(CP._LAST.summary)
    v2.iso_fit()
    yield d.say(L("两个程序，一共 2.8 分钟。刀路画在零件上", "Two programs, 2.8 minutes in all. The toolpaths are drawn on the part"))
    yield 4500
    steps.show(ch)
    yield d.say(L("检查单要认真看：夹持偏短，调头以后还夹在螺纹上，会压伤牙。这两条是真要改的", "Read the check list carefully: the grip is short, and after turning round the jaws sit on the thread and would damage it. Both really need fixing"))
    v3.left(ch)
    yield from v3.scroll(ch, 0.12, 3000)
    yield 3000
    yield d.say(L("机床文件里没写的，软件不猜，列成“未知”让人逐条确认，确认过才出正式程序", "What the machine file does not say is listed as unknown, not guessed. Confirm each one before the final program is released"))
    yield from v3.scroll(ch, 1.0, 4500)
    yield 3000
    yield d.say(L("程序没在你的机床上验过：第一件一定要空运行、单段试切", "The program has not been proven on your machine: dry-run it and cut the first part in single-block mode"))
    yield 3000


def main():
    d = Director()
    d.run(script(d))


boot(main)
