"""第 10 课 新功能（第二版）：拖动改尺寸（Instant3D）——20 × 10 深 10 的凸台，打开 Instant3D、选凸台，
顶面箭头往外拖约 10 mm → 深 20（按 0.5 吸附），体积 = 200 × 深度。真鼠标拖。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2


def drag(d, a, b, ms=1600):
    from PySide6.QtTest import QTest
    vp = d.vp()
    yield d.move(a, 700)
    yield 300
    QTest.mousePress(vp, Qt.LeftButton, Qt.NoModifier, vp.mapFromGlobal(a))   # QTest 会记下“左键按着”（Instant3D 看这个）
    d.ring(a)
    yield 200
    yield d.move(b, ms, buttons=Qt.LeftButton)
    yield 150
    QTest.mouseRelease(vp, Qt.LeftButton, Qt.NoModifier, vp.mapFromGlobal(b))
    yield 900


def script(d):
    from wenquest import instant3d
    yield d.skip(True)
    doc, body, pad = v2.box_body(20, 10, 10)
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("参数化不一定要敲数：打开〔特征 → Instant3D〕", "Parametric doesn't always mean typing: turn on Features → Instant3D"))
    yield from d.rb("WQ_Instant3D")
    yield 800
    yield d.say(L("点一下凸台：顶面上出现一个箭头", "Click the pad: an arrow appears on its top face"))
    yield from v2.tree_click(d, pad.Label)
    yield from d.until(lambda: instant3d.STATE.get("handle") is not None, 4000)
    h = instant3d.STATE.get("handle")
    log("handle", h is not None and h.prop)
    yield 1200
    cam0 = Gui.ActiveDocument.ActiveView.getCamera()
    a = h.p + h.n * 8
    b = h.p + h.n * 18
    yield d.say(L("按住箭头往外拖约 10 mm：深度跟着变，按 0.5 mm 一档吸附，视图不跟着转", "Drag the arrow out about 10 mm: the depth follows in 0.5 mm steps, and the view stays put"))
    yield from drag(d, d.model_pt(a.x, a.y, a.z), d.model_pt(b.x, b.y, b.z))
    L_ = float(pad.Length)
    log("length", L_)
    v2.check("depth ≈ 20", L_, 20, 0.5 / 20)
    v2.check("volume = 200 × depth", pad.Shape.Volume, 200 * L_, 1e-6)
    v2.check_eq("snapped 0.5", abs(L_ / 0.5 - round(L_ / 0.5)) < 1e-9, True)
    v2.check_eq("camera kept", Gui.ActiveDocument.ActiveView.getCamera().split("position")[1][:40] == cam0.split("position")[1][:40], True)
    yield 1500
    yield d.say(L("改的就是凸台的“长度”参数，后面依赖它的特征照样跟着变", "What changed is the pad's Length parameter, so everything depending on it follows"))
    p = d.tree_item(pad.Label)
    yield d.move(p, 700); d.ring(p)
    yield 2500
    yield from d.rb("WQ_Instant3D")
    yield 1500


def main():
    d = Director()
    d.run(script(d))


boot(main)
