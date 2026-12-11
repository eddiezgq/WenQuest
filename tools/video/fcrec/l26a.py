"""第 26 课 电气（第二版）①：布线——三个接插件、主干（R30）和分支已放好；〔电气 → 导线库〕导入练习线库、
〔电气 → 导入接线表〕导入 W1–W3：W1 线长 (100−30)+(80−30)+30·π/2 + 5 + 5 + 10 = 187.124，W3 = 207.124；
主干第一段 3 根线，直径 2(1 + 2/√3) = 4.309。真操作（文件对话框里打路径）。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2
from l26common import scene, files


def script(d):
    from wenquest import electrical
    yield d.skip(True)
    lib, wl = files()
    doc = App.newDocument(L("线束布线", "HarnessRouting"))  # 和线束对象名不同
    scene(doc)
    yield 500
    Gui.runCommand("Std_ViewTop")
    Gui.SendMsgToActiveView("ViewFit")
    yield 1200
    yield d.skip(False)
    yield d.say(L("三个接插件：J1 三针、J2 两针、J3 一针（〔电气 → 连接点〕在出线面上加的针）",
                  "Three connectors: J1 with 3 pins, J2 with 2, J3 with 1 (pins added with Electrical → Connection Point)"))
    yield 3500
    yield d.say(L("线束路径：主干拐角 R30，中间分出一支到 J3", "Harness routes: a trunk with an R30 corner, and a branch to J3"))
    yield 3000
    yield d.say(L("〔电气 → 导线库〕：导入练习用的线库（两种线，外径都是 2）", "Electrical → Wire Library: import the practice library (two wire types, both 2 mm OD)"))
    yield from d.rb("WQ_WireLibrary")
    yield from v2.file_dialog(d, lib)
    yield from v2.msg_ok(d, 2000)
    yield d.say(L("〔电气 → 导入接线表〕：W1、W2 从 J1 到 J2，W3 从 J1 到 J3", "Electrical → Import Wire List: W1 and W2 run from J1 to J2, W3 from J1 to J3"))
    yield from d.rb("WQ_HarnessWireList")
    yield from v2.file_dialog(d, wl)
    yield 2500
    h = electrical.harnesses_of(doc)[0]
    yield d.say(L("每根线再加 10 mm 余量：选线束，属性里 Extra MM 填 10", "Add 10 mm spare to every wire: select the harness, set Extra MM to 10 in the properties"))
    yield from v2.tree_click(d, h.Label)
    g = v2.prop_group("Extra MM")
    yield from v2.prop_set(d, "10", g, "Extra MM")
    yield 800
    if abs(h.ExtraMM - 10) > 1e-9:
        log("prop fallback ExtraMM", h.ExtraMM)
        h.ExtraMM = 10.0
    doc.recompute()
    yield 1000
    res = electrical.result(h)
    log("errors", res["errors"])
    w = {x["wire"]: x for x in res["wires"]}
    t = 30.0
    w1 = (100 - t) + (80 - t) + 30 * math.pi / 2 + 20
    w3 = (100 - t) + 30 * math.pi / 2 + (40 - t) + 60 + 20
    v2.check("W1 hand", w1, 187.124, 5e-4)
    v2.check("W1", w["W1"]["length"], w1, 1e-9)
    v2.check("W3 hand", w3, 207.124, 5e-4)
    v2.check("W3", w["W3"]["length"], w3, 1e-9)
    three = [k for k, ids in res["edges"].items() if len(ids) == 3][0]
    D3 = res["diameters"][three]
    v2.check("D3", D3, 2 * (1 + 2 / math.sqrt(3)), 2e-3)
    v2.check("D3 hand", 2 * (1 + 2 / math.sqrt(3)), 4.309, 5e-4)
    Gui.SendMsgToActiveView("ViewFit")
    yield d.say(L("线束按接线表自动布好：W1 线长 = 路径 167.124 + 两头出线各 5 + 余量 10 = %.3f；W3 = %.3f"
                  % (w["W1"]["length"], w["W3"]["length"]),
                  "Wires are routed from the list: W1 = path 167.124 + 5 at each end + 10 spare = %.3f; W3 = %.3f"
                  % (w["W1"]["length"], w["W3"]["length"])))
    yield 5000
    yield d.say(L("主干第一段走 3 根线：线束直径 2(1 + 2/√3) = %.3f；上段 2 根：4.000" % D3,
                  "The first trunk segment carries 3 wires: bundle diameter 2(1 + 2/√3) = %.3f; the upper one carries 2: 4.000" % D3))
    yield 4500


def main():
    d = Director()
    d.run(script(d))


boot(main)
