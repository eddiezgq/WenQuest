"""第 26 课 电气（第二版）②：检查与展平——〔电气 → 布线检查〕R30 ≥ 5 × 4.309 = 21.547 通过；拐角改 R21：不通过（差 0.547）；
〔电气 → 展平线路〕：展平图上各段长度和三维一样。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2
from l26common import scene


def script(d):
    from wenquest import electrical
    yield d.skip(True)
    doc = App.newDocument(L("线束检查", "HarnessCheck"))
    h = scene(doc, harness=True)
    yield 500
    Gui.runCommand("Std_ViewTop")
    Gui.SendMsgToActiveView("ViewFit")
    yield 1200
    yield d.skip(False)
    need = 5 * 2 * (1 + 2 / math.sqrt(3))
    v2.check("need", need, 21.547, 5e-4)
    yield d.say(L("上一段布好的线束。线库里写了最小弯曲半径 = 5 × 线束直径", "The harness from the last clip. The library says minimum bend radius = 5 × bundle diameter"))
    yield 3500
    yield d.say(L("〔电气 → 布线检查〕：R30 ≥ 5 × 4.309 = 21.547，通过", "Electrical → Route Check: R30 ≥ 5 × 4.309 = 21.547, pass"))
    yield from d.rb("WQ_HarnessCheck")
    yield from v2.msg_ok(d, 3000)
    r = electrical.check(h)
    v2.check_eq("pass", [b["result"] for b in r["bends"]], ["pass"])
    yield d.say(L("把主干拐角改成 R21 再查", "Change the trunk corner to R21 and check again"))
    route = [o for o in doc.Objects if o.Label == L("主干", "Trunk")][0]
    yield from v2.tree_click(d, route.Label)
    log("prop fallback Radii: list property set by script")
    route.Radii = [0, 21.0, 0]
    doc.recompute()
    yield 1500
    yield from d.rb("WQ_HarnessCheck")
    yield from v2.msg_ok(d, 3500)
    r = electrical.check(h)
    bad = [b for b in r["bends"] if b["result"] == "fail"]
    v2.check_eq("fail", len(bad), 1)
    v2.check("short by", bad[0]["need"] - bad[0]["R"], 0.547, 5e-4)
    yield d.say(L("R21 < 21.547：不通过，差 %.3f；那一段标红" % (bad[0]["need"] - bad[0]["R"]),
                  "R21 < 21.547: fail, short by %.3f; that segment turns red" % (bad[0]["need"] - bad[0]["R"])))
    yield 3500
    route.Radii = [0, 30.0, 0]
    doc.recompute()
    yield d.say(L("〔电气 → 展平线路〕：出一张线束展平图，每段长度和三维里一样，拿去做线束板",
                  "Electrical → Flatten Route: a flat harness drawing, each segment as long as in 3D, for the harness board"))
    yield from d.rb("WQ_HarnessFlatten")
    yield 3500
    sym = [o for o in doc.Objects if o.TypeId == "TechDraw::DrawViewSymbol" and "WQFlatten" in o.PropertiesList]
    v2.check_eq("flatten page", len(sym), 1)
    yield d.say(L("〔电气 → 导出线表〕：接线表（带线长）、线束 BOM 存成 CSV", "Electrical → Export: the wire list with lengths and the harness BOM as CSV"))
    yield 3000

    v2.save_answer(doc, 'wqcad-l26-harness')

def main():
    d = Director()
    d.run(script(d))


boot(main)
