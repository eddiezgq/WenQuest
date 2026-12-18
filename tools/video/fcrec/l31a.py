"""第 31 课 ①（第一段，问渠 CAM）：打开例子 08“测头在机检测”的作业 → 作业属性填零件号 WQ-PB-1、工序号 30、
特性对应“1: bore20”→ 螺旋铣孔的特征写 bore20 → 测头工序“气泡号”写 1 → 计算并检查 → 〔推送质量服务器…〕：
确认框列出程序号、哈希、工序表“特性对上 1 / 1”→ 是。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2
import l31common as K


def script(d):
    yield d.skip(True)
    K.cam_workbench()
    K.server()
    doc = K.open_doc(fresh=True)
    yield 1500
    K.view(doc)
    yield 800
    j, helix, probe = K.job(doc), K.op(doc, "helix"), K.op(doc, "probe")
    yield d.skip(False)
    yield d.say(L("问渠 CAM 的例子 08“测头在机检测”：铣型腔、螺旋铣 Ø20 孔，再用测头量这个孔",
                  "WenQuest CAM example 08, probing: mill a pocket, helical-mill a Ø20 bore, then probe the bore"))
    yield 4500
    yield d.say(L("推送前先由人写清三件事：零件号、工厂的工序号、哪个图纸特性是哪一刀加工的——问渠不猜",
                  "Before sending, a person states three things: the item, the shop operation number, and which drawing "
                  "characteristic each cut makes. WenQuest does not guess"))
    yield from v2.tree_click(d, j.Label)
    yield 800
    yield d.say(L("作业属性：Item（零件号）填 WQ-PB-1", "Job properties: Item = WQ-PB-1"))
    yield from K.set_prop(d, j, "Item", "WQ-PB-1")
    yield d.say(L("Quality Ops（质量：工序号）填 30", "Quality Ops (shop operation) = 30"))
    yield from K.set_prop(d, j, "QualityOps", "30")
    yield d.say(L("Quality Chars（质量：特性对应）写“1: bore20”：图纸 1 号特性 Ø20 孔径，由叫 bore20 的特征做出来",
                  "Quality Chars = “1: bore20”: drawing characteristic 1, the Ø20 bore, is made by the feature named bore20"))
    yield from K.set_list_prop(d, j, "QualityChars", ["1: bore20"])
    yield 1500
    yield d.say(L("螺旋铣孔这道工序的 Quality Features（特征）写 bore20", "On the helical milling operation, Quality Features = bore20"))
    yield from v2.tree_click(d, helix.Label)
    yield 600
    yield from K.set_prop(d, helix, "QualityFeatures", "bore20")
    yield 1000
    yield d.say(L("测头工序：双击打开，“测量”页，气泡号（只测量时）写 1——测出来的孔径就记到 1 号特性上",
                  "The probing operation: double-click, Measure tab, Balloons (measure only) = 1, so the measured "
                  "diameter is recorded against characteristic 1"))
    yield from K.open_panel(d, probe.Label)
    pp = K.panel()
    tabs = pp.tabs
    i = [tabs.tabText(k) for k in range(tabs.count())].index(L("测量", "Measure"))
    tb = tabs.tabBar()
    pt = tb.mapToGlobal(tb.tabRect(i).center())
    yield d.move(pt, 700)
    d.click(pt)
    yield 900
    yield from v2.type_into(d, pp.pr_chars, "1")
    yield 1500
    yield from v2.task_ok(d)
    v2.check_eq("probe chars", probe.ProbeChars, "1")
    yield 800
    yield d.say(L("双击作业，〔计算并检查〕", "Double-click the job: Calculate and check"))
    yield from K.open_panel(d, j.Label)
    jp = K.panel()
    yield from K.click(d, jp.calc)
    yield d.skip(True)
    yield from d.until(lambda: jp.result is not None, 120000)
    yield 800
    yield d.skip(False)
    log("calc", jp.status.text())
    yield d.say(L("算完：程序 O6001。测头工序在程序里写成雷尼绍宏 G65 P9814 …… W2.，前一行注释 (CHAR 1)",
                  "Done: program O6001. The probing cycle is Renishaw G65 P9814 … W2., with (CHAR 1) on the line before"))
    yield 4500
    yield d.say(L("〔推送质量服务器…〕", "Send to quality server…"))
    yield from K.click(d, jp.push)
    yield from K.question(d, True, 7000)
    log("push box", d._msg)
    yield 1500
    log("push status", jp.status.text())
    yield d.say(L("发出去了：程序等质量人员批准才算受控版本；工序表告诉质量平台 1 号特性在工序 30 由 T1 做",
                  "Sent: the program becomes the controlled version only when quality approves it; the operations "
                  "table tells the platform characteristic 1 is made in operation 30 by T1"))
    yield 5500
    K.save(doc)


def main():
    d = Director()
    d.run(script(d))


if __name__ == "__main__":
    boot(main)
