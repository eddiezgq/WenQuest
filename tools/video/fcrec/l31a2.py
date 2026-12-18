"""第 31 课 ①（第三段，问渠 CAM）：程序批准以后换一把刀——铣型腔改用 Ø6 立铣刀 T17（每齿进给、转速按刀具样本改），
确认工序 → 计算并检查（新刀带出 3 条未知，逐条勾选确认）→ 〔推送质量服务器…〕：确认框列出“工序 30 要开首件：换刀 …”。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2
import l31common as K


def tab(d, panel, name):
    tabs = panel.tabs
    i = [tabs.tabText(k) for k in range(tabs.count())].index(name)
    tb = tabs.tabBar()
    pt = tb.mapToGlobal(tb.tabRect(i).center())
    yield d.move(pt, 700)
    d.click(pt)
    yield 900


def script(d):
    yield d.skip(True)
    K.cam_workbench()
    K.server()
    doc = K.open_doc()
    yield 1500
    K.view(doc)
    yield 800
    j, pocket = K.job(doc), K.op(doc, "pocket")
    yield d.skip(False)
    yield d.say(L("质量批准了程序。现在车间要把铣型腔换成 Ø6 的立铣刀：双击“铣型腔”",
                  "Quality approved the program. Now the shop switches the pocket to a Ø6 end mill: double-click Pocket milling"))
    yield from K.open_panel(d, pocket.Label)
    op = K.panel()
    yield from tab(d, op, L("刀具", "Tool"))
    i = op.tool.findData("EM6")
    c = d.center(op.tool)
    yield d.move(c, 700)
    d.click(c)
    yield 900
    view = op.tool.view()
    if view.isVisible():
        r = view.visualRect(op.tool.model().index(i, 0))
        p = view.viewport().mapToGlobal(r.center())
        yield d.move(p, 700)
        d.click(p)
        yield 600
    if op.tool.currentIndex() != i:
        op.tool.setCurrentIndex(i)
        view.hide()
    yield 800
    yield d.say(L("刀号 T17；切削参数按这把刀的样本改：每齿进给 0.03，转速 vc 120",
                  "Tool number T17; cutting data from this tool's catalogue: feed per tooth 0.03, vc 120"))
    yield from v2.type_into(d, op.tno, "17")
    yield from tab(d, op, L("切削参数", "Cutting data"))
    yield from v2.type_into(d, op.vc, "120")
    yield from v2.type_into(d, op.feed, "0.03")
    yield 1200
    yield from v2.task_ok(d)
    yield 1500
    v2.check_eq("pocket tool", (pocket.ToolId, int(pocket.ToolNumber), pocket.Status), ("EM6", 17, L("已确认", "已确认")))
    yield d.say(L("双击作业，〔计算并检查〕", "Double-click the job: Calculate and check"))
    yield from K.open_panel(d, j.Label)
    jp = K.panel()
    yield from K.click(d, jp.calc)
    yield d.skip(True)
    yield from d.until(lambda: jp.result is not None, 120000)
    yield 800
    yield d.skip(False)
    box = [jp.checks.item(i) for i in range(jp.checks.count()) if jp.checks.item(i).data(Qt.UserRole)]
    log("unknowns", [b.text() for b in box])
    yield d.say(L("新刀带出 %d 条未知（新刀没填刀长、切宽超过样本……）：逐条看过，勾选，〔确认勾选的未知项并重算〕" % len(box),
                  "The new tool brings %d unknowns (no tool length, width of cut beyond the catalogue…): read each, tick it, "
                  "Confirm ticked unknowns and recalculate" % len(box)))
    for b in box:
        r = jp.checks.visualItemRect(b)
        p = jp.checks.viewport().mapToGlobal(QtCore.QPoint(r.left() + 10, r.center().y()))
        yield d.move(p, 500)
        d.click(p)
        yield 300
        if b.checkState() != Qt.Checked:
            b.setCheckState(Qt.Checked)
    yield 800
    jp.result = None
    yield from K.click(d, jp.ack)
    yield d.skip(True)
    yield from d.until(lambda: jp.result is not None, 120000)
    yield 800
    yield d.skip(False)
    log("calc", jp.status.text())
    yield d.say(L("〔推送质量服务器…〕", "Send to quality server…"))
    yield from K.click(d, jp.push)
    yield from K.question(d, True, 8000)
    log("push box", d._msg)
    yield 1500
    log("push status", jp.status.text())
    yield d.say(L("换了刀，程序也跟着变了：工序 30 开了首件。质量放行首件之前，这道工序报不了合格品",
                  "The tool changed, and with it the program: operation 30 now has a first piece open. Until quality "
                  "releases it, no good parts can be reported for this operation"))
    yield 6000
    K.save(doc)


def main():
    d = Director()
    d.run(script(d))


if __name__ == "__main__":
    boot(main)
