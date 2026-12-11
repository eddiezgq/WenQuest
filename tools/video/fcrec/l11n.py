"""第 11 课 新功能（第二版）：直接编辑——40 × 20 × 10 的块，选顶面、移动面 +5 → 12000；再 −8（合计 −3）→ 5600。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2


def move_face(d, body, dist):
    tip = body.Tip
    top = v2.face_name(tip.Shape, 2, tip.Shape.BoundBox.ZMax)
    yield from v2.pick(d, tip, top)
    yield from d.rb("WQ_MoveFace")
    yield from v2.wait_dialog(d)
    yield from v2.fill(d, [dist])
    yield from v2.press(d)
    yield 1500


def script(d):
    yield d.skip(True)
    doc, body, pad = v2.box_body(40, 20, 10)
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("没有草图、别人给的 STEP 也能改：直接挪一个面", "No sketch needed — works on someone else's STEP too: move a face directly"))
    yield 2200
    yield d.say(L("选顶面，〔特征 → 直接编辑 → 移动面〕，距离 5（正往外）", "Select the top face, Features → Direct Editing → Move Face, distance 5 (positive = outwards)"))
    yield from move_face(d, body, 5)
    v2.iso_fit()
    v2.check("+5 → 12000", body.Shape.Volume, 12000, 1e-6)
    yield d.say(L("40 × 20 × 15 = 12000", "40 × 20 × 15 = 12000"))
    yield 2500
    yield d.say(L("再选顶面，距离 −8（负往里）：高 7，体积 5600", "Top face again, distance −8 (negative = inwards): 7 high, volume 5600"))
    yield from move_face(d, body, -8)
    v2.iso_fit()
    v2.check("−8 → 5600", body.Shape.Volume, 5600, 1e-6)
    yield 3000


def main():
    d = Director()
    d.run(script(d))


boot(main)
