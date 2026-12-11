"""第 7 课 新功能（第二版）：变半径圆角（20 × 10 × 10，起点 1、终点 3，两端截面量出 1.000、3.000）；
完整圆角（100 × 40 × 10 的板端头 → R5 半圆，体积少 429.204）。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2


def script(d):
    yield d.skip(True)
    doc, body, p = v2.box_body(20, 10, 10)
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("变半径圆角：选方块上后面那条长边", "Variable size fillet: pick the top back edge of the block"))
    e = v2.edge_name(p.Shape, (0, 10, 10), (20, 10, 10))
    yield from v2.pick(d, p, e)
    yield d.say(L("〔特征 → 圆角 → 变半径圆角〕：起点半径 1、终点半径 3", "Features → Fillet → Variable Size Fillet: start radius 1, end radius 3"))
    yield from d.rb("WQ_VariableFillet")
    yield from v2.wait_dialog(d)
    yield from v2.fill(d, [1, 3])
    yield from v2.press(d)
    yield 1500
    f = body.Tip
    ends = sorted([v2.end_radius(f.Shape, 0.0) or 0, v2.end_radius(f.Shape, 20.0) or 0])
    v2.check("end r 1", ends[0], 1.0, 1e-3)
    v2.check("end r 3", ends[1], 3.0, 1e-3)
    Gui.runCommand("Std_ViewRight"); Gui.ActiveDocument.ActiveView.fitAll()
    yield 1200
    yield d.say(L("从侧面看两端：一头 R1、一头 R3，中间渐变", "From the side: R1 at one end, R3 at the other, blending in between"))
    yield 3000
    v2.iso_fit()
    yield d.skip(True)
    doc2, body2, p2 = v2.box_body(100, 40, 10, L("板", "Plate"))
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("完整圆角：按顺序选上面、端面、下面——端面整个变成半圆柱", "Full round fillet: pick the top, the end face, then the bottom — the end face becomes a half cylinder"))
    t = p2.Shape
    fa, fb, fc = v2.face_name(t, 2, 10.0), v2.face_name(t, 0, 100.0), v2.face_name(t, 2, 0.0)
    yield from v2.pick(d, p2, fa)
    yield from v2.pick(d, p2, fb, add=True)
    yield from v2.pick(d, p2, fc, add=True)
    yield from d.rb("WQ_FullRoundFillet")
    yield 1500
    f2 = body2.Tip
    v2.check("full round removed 429.204", 40000 - f2.Shape.Volume, 2 * (1 - math.pi / 4) * 25 * 40, 1e-6)
    Gui.runCommand("Std_ViewFront"); Gui.ActiveDocument.ActiveView.fitAll()
    yield 1200
    yield d.say(L("半径自己算出来：板厚的一半 R5；体积少 2 × (1 − π/4) × 5² × 40 = 429.204", "The radius is half the thickness, R5; volume less by 2 × (1 − π/4) × 5² × 40 = 429.204"))
    yield 3500


def main():
    d = Director()
    d.run(script(d))


boot(main)
