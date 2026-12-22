"""第 24 课 贴图和环境图（第 203 轮）：底座正面〔渲染 → 贴图〕贴透明底标志，属性里改宽度；〔渲染 → 渲染〕选“环境：工厂车间”渲一张。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps

V = App.Vector
LOGO = os.path.join(os.environ["WQ_REC"], "pics", "wenquest-logo.png")


def run(d, dlg, secs):
    p = d.center(dlg.b_start)
    yield d.move(p, 700)
    d.ring(p)
    yield 400
    # 点“开始”以后先准备场景（把整机 95 个零件转成网格），这台两核的录屏机上要一两分钟、界面不动：这段剪掉
    yield d.skip(True)
    QtCore.QTimer.singleShot(0, lambda: d.click(p, ring=False))
    yield 1500
    yield from d.until(lambda: getattr(dlg, "last", {}).get("pass", 0) >= 1, 600000, 500)
    yield d.skip(False)
    t = 0
    while t < secs * 1000:
        yield 1000
        t += 1000
    p = d.center(dlg.b_stop)
    yield d.move(p, 600)
    d.click(p)
    yield 1200


def script(d):
    from wenquest import render, decal, hdri
    yield d.skip(True)
    for k, *_r in hdri.HDRIS:
        hdri.fetch(k)
    log("hdri", hdri.available())
    doc = App.newDocument(L("减速器端盖", "Cover"))
    s = Part.makeBox(120, 30, 70)
    s = s.makeFillet(6, [e for e in s.Edges if e.BoundBox.YLength > 29])
    s = s.fuse(Part.makeCylinder(20, 14, V(60, 30, 35), V(0, 1, 0)))
    s = s.cut(Part.makeCylinder(11, 60, V(60, -5, 35), V(0, 1, 0)).fuse(Part.makeCylinder(3.3, 40, V(12, -5, 12), V(0, 1, 0))).fuse(
        Part.makeCylinder(3.3, 40, V(108, -5, 12), V(0, 1, 0))).fuse(Part.makeCylinder(3.3, 40, V(12, -5, 58), V(0, 1, 0))).fuse(Part.makeCylinder(3.3, 40, V(108, -5, 58), V(0, 1, 0))))
    o = doc.addObject("Part::Feature", L("端盖", "Cover"))
    o.Shape = s.removeSplitter()
    doc.recompute()
    render.set_appearance(o, "aluminium")
    view = Gui.ActiveDocument.ActiveView
    view.setCameraType("Perspective")
    view.setCameraOrientation(App.Rotation(V(0, 0, 1), 28).multiply(App.Rotation(V(1, 0, 0), 84)).Q)   # 平视，略偏右：渲染时看得到四周环境
    yield 800
    view.fitAll()
    yield 1500
    yield d.skip(False)
    front = [i for i, f in enumerate(o.Shape.Faces, 1) if abs(f.BoundBox.YMin) < 1e-6 and abs(f.BoundBox.YMax) < 1e-6][0]
    vol = o.Shape.Volume
    yield d.say(L("一个铝端盖，外观已经贴好。点正面这个平面，〔渲染 → 贴图〕", "An aluminium cover with its appearance set. Click the front face, then Render → Decal"))
    yield from v2.pick(d, o, "Face%d" % front, at=V(60, 0, 12))
    yield from d.rb("WQ_Decal")
    yield d.say(L("选图片：透明底的 PNG 标志", "Choose the picture: a logo as a PNG with a transparent background"))
    yield from v2.file_dialog(d, LOGO)
    yield from v2.wait_dialog(d)
    yield 800
    yield d.say(L("宽度 60，高度按图片比例；转 −90° 摆正，再往下移", "Width 60, height follows the picture; rotate −90° to set it upright, then move it down"))
    yield from v2.fill(d, [60, -23, 0, -90])
    yield 600
    yield from v2.press(d)
    yield 1500
    dc = decal.decals_of(doc)[0]
    log("decal", dc.Width.Value, dc.OffsetU.Value, dc.OffsetV.Value, [tuple(round(c, 1) for c in p) for p in decal.mesh(dc)[0]])
    v2.check("volume unchanged", o.Shape.Volume, vol, 1e-12)
    Gui.Selection.clearSelection()
    yield d.say(L("标志贴在面上，透明的地方露出零件本来的颜色。形状、体积、重量都不变", "The logo sits on the face and the part's colour shows through the transparent areas. Shape, volume and weight stay the same"))
    yield 4000
    yield d.say(L("〔渲染 → 渲染〕：场景下拉里多了 6 张实拍的环境，选“环境：工厂车间”", "Render → Render: the scene list has six photographed environments; choose HDRI: Workshop"))
    try:
        log("cmd active", Gui.isCommandActive("WQ_Render"), render.available(), len(render.scene_list()))
    except Exception as e:
        log("probe", repr(e))
    yield from d.rb("WQ_Render")
    if render._DIALOG.get("d") is None:
        yield 3000
    if render._DIALOG.get("d") is None:
        import traceback
        try:
            render.RenderDialog()
        except Exception:
            log("dialog err", traceback.format_exc())
    yield 1500
    yield from d.until(lambda: render._DIALOG.get("d") is not None, 15000)
    yield 800
    dlg = render._DIALOG["d"]
    yield from steps.combo_pick(d, dlg.scene, L("环境：工厂车间", "HDRI: Workshop"))
    yield 800
    dlg.last = {}
    yield from run(d, dlg, 14)
    v2.check_eq("passes", dlg.last.get("pass", 0) > 0, True)
    yield d.say(L("背景和反光都是实拍的车间，标志也渲出来了。“环境旋转”改反光方向，“环境亮度”改明暗", "The background and reflections come from the photographed workshop, and the logo is rendered too. Env. rotation turns the reflections; Env. brightness sets how bright they are"))
    yield 6000
    dlg.dlg.close()
    yield 500
    v2.save_answer(doc, "wqcad-l24c-cover")


def main():
    d = Director()
    d.run(script(d))


boot(main)
