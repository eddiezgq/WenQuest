"""第 27 课 管路（第二版）②：管段图与弯管——硬管 T60 出〔管路 → 管段图〕（轴测 + 切管表 923.8 / 523.8）；
另一条空间路径做〔管路 → 弯管〕T12（R24）：中心线长 (300−24)+(200−48)+(150−24)+2·24·π/2 = 629.398，两道弯 C = 90°；
〔管路 → 管路检查〕通过。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps
from l27common import LIB


def script(d):
    from wenquest import pipinggui as G
    yield d.skip(True)
    doc = App.newDocument(L("管段图", "Spool"))
    G.library_obj(doc, create=True).Text = LIB
    r = G.make_route(doc, [(0, 0, 0), (1000, 0, 0), (1000, 600, 0)])
    o = G.make_piping(doc, [r], "T60", "Hard")
    rt = G.make_route(doc, [(0, 0, 300), (300, 0, 300), (300, 200, 300), (300, 200, 450)])
    doc.recompute()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("上一段的硬管，和上面另一条空间路径", "The pipe from the last clip, and another route in space above it"))
    yield 3000
    yield d.say(L("选硬管，〔管路 → 管段图〕：轴测视图 + 切管表、管件表", "Select the pipe, Piping → Spool Drawing: an isometric view plus cut list and fittings"))
    yield from v2.tree_click(d, o.Label)
    yield from d.rb("WQ_PipeDrawing")
    yield 4000
    sym = [x for x in doc.Objects if x.TypeId == "TechDraw::DrawViewSymbol"]
    v2.check_eq("spool table", bool(sym) and "923.8" in sym[-1].Symbol and "523.8" in sym[-1].Symbol, True)
    yield d.say(L("切管表：923.8、523.8；管件：弯头 T60 90° × 1", "Cut list: 923.8 and 523.8; fittings: elbow T60 90° × 1"))
    yield 3500
    mdi = Gui.getMainWindow().findChild(QtWidgets.QMdiArea)
    for sw in mdi.subWindowList():
        if sw.widget().metaObject().className() == "Gui::View3DInventor":
            mdi.setActiveSubWindow(sw)
    yield 1200
    v2.iso_fit()
    yield d.say(L("选上面那条路径，〔管路 → 弯管〕选 T12（最小弯曲半径 24）", "Select the upper route, Piping → Tube, spec T12 (minimum bend radius 24)"))
    yield from v2.tree_click(d, rt.Label)
    yield from d.rb("WQ_PipeTube")
    yield from v2.wait_dialog(d)
    yield 1500
    yield from v2.press(d, v2.modal())
    yield 2500
    t = [p for p in G.pipings_of(doc) if p.Mode == "Tube"][0]
    res = G.result(t)
    R = 24.0
    cl = (300 - R) + (200 - 2 * R) + (150 - R) + 2 * R * math.pi / 2
    v2.check("centerline hand", cl, 629.398, 5e-4)
    v2.check("centerline", res["centerline"], cl, 1e-9)
    log("ybc", res["ybc"])
    v2.check_eq("C", [round(c, 9) for _y, _b, c in res["ybc"]], [90.0, 90.0])
    v2.iso_fit()
    yield d.say(L("一根管弯两道：中心线长 %.3f；YBC 表（送料 Y、转管 B、弯角 C）两道弯 C 都是 90°" % res["centerline"],
                  "One tube, two bends: centreline %.3f; the YBC table (feed Y, rotate B, bend C) has C = 90° for both" % res["centerline"]))
    yield 4500
    yield d.say(L("〔管路 → 管路检查〕：弯曲半径、两弯之间的直段够不够夹持", "Piping → Check: bend radius, and whether the straight between bends is long enough to clamp"))
    yield from d.rb("WQ_PipeCheck")
    yield from v2.msg_ok(d, 3500)
    out = G.check(t)
    v2.check_eq("tube checks", {c[4] for c in out["checks"]}, {"pass"})
    yield 500

    v2.save_answer(doc, 'wqcad-l27-piping')

def main():
    d = Director()
    d.run(script(d))


boot(main)
