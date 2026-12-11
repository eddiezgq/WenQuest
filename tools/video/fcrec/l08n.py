"""第 8 课 新功能（第二版）：3D 草图——(0,0,0) → (100,0,0) → (100,80,0) → (100,80,60)，拐角 R10，路径长 231.416；
沿它扫 Φ10 的圆 → π × 25 × 231.416 = 18175.36。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import steps, v2

V = App.Vector


def script(d):
    yield d.skip(True)
    doc, body = v2.new_part()
    prof = v2.circle_sketch(body, 0, 0, 5, plane="YZ_Plane", name=L("截面", "Profile"))
    v2.iso_fit()
    yield 1500
    yield d.skip(False)
    yield d.say(L("油管、挑线簧的路径不在一个平面里：〔草图 → 3D 草图〕，直接在空间里给点", "Oil pipes and check springs don't lie in one plane: Sketch → 3D Sketch places points in space"))
    yield from d.rb("WQ_Sketch3D")
    yield from v2.wait_dialog(d)
    dlg = v2.modal()
    ed = dlg.findChild(QtWidgets.QPlainTextEdit)
    p = d.center(ed); yield d.move(p, 700); d.click(p); yield 300
    ed.selectAll()
    yield d.say(L("四个点：0 0 0、100 0 0、100 80 0、100 80 60；拐角倒圆 R10", "Four points: 0 0 0, 100 0 0, 100 80 0, 100 80 60; corner radius R10"))
    for i, line in enumerate(["0 0 0", "100 0 0", "100 80 0", "100 80 60"]):
        d.keys(line, w=ed)
        if i < 3:
            d.key(Qt.Key_Return, ed)
        yield 500
    r = dlg.findChild(QtWidgets.QDoubleSpinBox)
    yield from v2.type_into(d, r, 10)
    yield from v2.press(d, dlg)
    yield 1500
    s3 = [o for o in body.Group if getattr(o, "WQType", "") == "WQSketch3D"][-1]
    v2.iso_fit()
    v2.check("path 231.416", s3.Shape.Length, 240 - 2 * (20 - math.pi * 10 / 2), 1e-6)
    yield d.say(L("路径长 231.416：三段直线 240，两个拐角各少 2R − πR/2", "Path length 231.416: straight lines 240, each of the two corners less 2R − πR/2"))
    yield 3000
    yield d.say(L("选起点的 Φ10 圆，〔特征 → 扫描〕，路径点“对象”，再点 3D 草图", "Select the Φ10 circle at the start, Features → Swept Boss, click “Object” for the path, then the 3D sketch"))
    yield from v2.tree_click(d, prof.Label)
    yield from d.rb("PartDesign_AdditivePipe")
    yield from d.until(lambda: steps.named(QtWidgets.QAbstractButton, "buttonSpineBase") is not None)
    yield 800
    b = steps.named(QtWidgets.QAbstractButton, "buttonSpineBase")
    p = d.center(b); yield d.move(p, 700); d.click(p); yield 700
    q = d.model_pt(50, 0, 0)
    yield d.move(q, 800); d.click(q); yield 1200
    pipe = [o for o in body.Group if o.TypeId == "PartDesign::AdditivePipe"][-1]
    if pipe.Spine is None or pipe.Spine[0] is not s3:
        log("spine fallback", pipe.Spine)
        pipe.Spine = (s3, [])
        doc.recompute()
    yield 800
    yield from steps.task_ok(d)
    v2.iso_fit()
    v2.check("sweep 18175.36", pipe.Shape.Volume, math.pi * 25 * s3.Shape.Length, 1e-4)
    yield d.say(L("体积 π × 5² × 231.416 = 18175.36", "Volume π × 5² × 231.416 = 18175.36"))
    yield 3500


def main():
    d = Director()
    d.run(script(d))


boot(main)
