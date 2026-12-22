"""第 6 课 国标沉孔和管螺纹（第 203 轮）：板上一个 M8 孔，沉孔类型依次选 152.3、152.4、152.2，看自动填的直径和深度；
再换 BSP（GB/T 7307 的 G 螺纹）G1/2。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps


def cb(name):
    return steps.named(QtWidgets.QComboBox, name)


def items(name):
    c = cb(name)
    return [c.itemText(k) for k in range(c.count())] if c is not None else []


def hole():
    return [o for o in App.ActiveDocument.Objects if o.TypeId == "PartDesign::Hole"][-1]


def script(d):
    from wenquest import holes
    yield d.skip(True)
    doc, b, tip = v2.box_body(60, 60, 25, L("板", "Plate"))
    top = v2.face_name(tip.Shape, 2, 25.0)
    sk = v2.circle_sketch(b, 30, 30, 3, attach=[(tip, top)], name=L("孔位", "HolePos"))
    doc.recompute()
    log('hole at', sk.Shape.BoundBox.Center)
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("板上端面画了一个圆定孔位。选中这个草图，〔特征 → 异型孔向导〕", "A circle on the top face locates the hole. Select its sketch, Features → Hole Wizard"))
    yield from v2.tree_click(d, sk.Label)
    yield from d.rb("PartDesign_Hole")
    yield from d.until(lambda: cb("ThreadType") is not None)
    yield 1200
    log("types", items("ThreadType"))
    yield d.say(L("螺纹类型选 ISO 米制普通螺纹，规格 M8", "Thread type: ISO metric regular; size M8"))
    yield from steps.combo_pick(d, cb("ThreadType"), L("ISO 米制普通", "ISO metric regular"))
    yield 600
    sz = items("ThreadSize")
    log("sizes", sz[:20])
    yield from steps.combo_pick(d, cb("ThreadSize"), next(i for i, s in enumerate(sz) if s.startswith("M8x1.25")))
    yield 800
    cuts = items("HoleCutType")
    log("cuts", cuts)
    for name, zh, en, dia, dep in (
            (holes.TABLES[0][1], "GB/T 152.3，配内六角圆柱头螺钉：沉孔 Φ15、深 9 自动填好", "GB/T 152.3 for socket head screws: Φ15, 9 deep, filled in for you", 15.0, 9.0),
            (holes.NAME_152_4, "GB/T 152.4，配六角头螺栓：Φ18。标准不规定深度，自己填", "GB/T 152.4 for hex bolts: Φ18. The standard gives no depth; enter your own", 18.0, None),
            (holes.NAME_152_2, "GB/T 152.2，配沉头螺钉：Φ17.3，90°", "GB/T 152.2 for countersunk screws: Φ17.3, 90°", 17.3, None)):
        yield d.say(L(zh, en))
        i = next(k for k, c in enumerate(cuts) if name in c)
        yield from steps.combo_pick(d, cb("HoleCutType"), i)
        yield 2800
        h = hole()
        log("cut", name, h.HoleCutDiameter.Value, h.HoleCutDepth.Value)
        v2.check(name + " d", h.HoleCutDiameter.Value, dia, 1e-9)
        if dep:
            v2.check(name + " t", h.HoleCutDepth.Value, dep, 1e-9)
    yield d.say(L("管螺纹：螺纹类型选 BSP，就是 GB/T 7307 的 G 螺纹；规格选 1/2", "Pipe threads: thread type BSP is the G thread of GB/T 7307; choose size 1/2"))
    tt = items("ThreadType")
    yield from steps.combo_pick(d, cb("ThreadType"), next(i for i, s in enumerate(tt) if "BSP" in s))
    yield 700
    sz = items("ThreadSize")
    log("bsp", sz)
    yield from steps.combo_pick(d, cb("ThreadSize"), next(i for i, s in enumerate(sz) if s.strip().split()[0].lstrip("G") == "1/2"))
    yield 1500
    h = hole()
    log("G1/2", h.ThreadType, h.ThreadSize, h.ThreadDiameter.Value)
    v2.check("G1/2 major", h.ThreadDiameter.Value, 20.955, 1e-4)
    yield d.say(L("G1/2：大径 20.955，和国标一致", "G1/2: major diameter 20.955, as in the standard"))
    yield 3000
    yield from steps.task_ok(d)
    v2.iso_fit()
    yield 2500


def main():
    d = Director()
    d.run(script(d))


boot(main)
