"""第 5 课 草图图片（第 203 轮）：草图里插入一张连杆扫描图，沿已知 60 的中心距画线，〔图片定比例〕输 60，照着描两个圆。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps
from steps import sp

V = App.Vector
PIC = os.path.join(os.environ["WQ_REC"], "pics", "rod-scan.png")
W_PX, H_PX = 1200.0, 700.0


def script(d):
    from wenquest import sketch_image as si
    yield d.skip(True)
    doc, body = v2.new_part(L("连杆", "Rod"))
    sk = body.newObject("Sketcher::SketchObject", "Sketch")
    sk.AttachmentSupport = [(v2._plane(body, "XY_Plane"), "")]
    sk.MapMode = "FlatFace"
    doc.recompute()
    yield 500
    Gui.ActiveDocument.setEdit(sk.Name)
    yield 2500
    yield from d.zoom_to(20, 60)
    yield 800
    doc = App.ActiveDocument
    sk = steps.sketch()
    yield d.skip(False)
    yield d.say(L("草图已经打开。〔草图 → 草图图片〕，选一张连杆的扫描图", "A sketch is open. Sketch → Sketch Picture, and choose a scan of a connecting rod"))
    yield from d.rb("WQ_SketchPicture")
    yield from v2.file_dialog(d, PIC)
    yield from d.until(lambda: bool(si.images_of(sk)), 8000)
    yield 1000
    img = si.images_of(sk)[0]
    log("img", img.XSize.Value, img.YSize.Value)
    k = img.XSize.Value / W_PX
    px = lambda x, y: img.WQ_Local.multVec(V((x - W_PX / 2) * k, (H_PX / 2 - y) * k, 0))
    yield from d.zoom_to(img.XSize.Value * 0.5, 560)
    yield 900
    yield d.say(L("图片半透明，铺在草图平面上。图上标着：两孔中心距 60", "It is half transparent, on the sketch plane. The scan says the hole centres are 60 apart"))
    yield 3200
    a, b = px(320, 350), px(920, 350)
    yield d.say(L("从大孔中心到小孔中心画一条直线", "Draw a line from the centre of the big hole to the centre of the small one"))
    yield from d.rb("Sketcher_CreateLine")
    yield 500
    n0 = len(sk.Geometry)
    yield d.move(d.model_pt(a.x, a.y), 900); d.click(); yield 500
    yield d.move(d.model_pt(b.x, b.y), 1000); d.click(); yield 600
    d.key(Qt.Key_Escape); yield 700
    log('edit after esc', Gui.ActiveDocument.getInEdit() is not None)
    if len(sk.Geometry) == n0:
        log("line fallback"); sk.addGeometry(Part.LineSegment(a, b)); doc.recompute()
    log("line", n0, len(sk.Geometry), sk.Geometry[n0].length(), "edit", Gui.ActiveDocument.getInEdit() is not None)
    yield d.say(L("选中这条线，〔草图 → 草图图片 → 图片定比例〕", "Select the line, Sketch → Sketch Picture → Scale Picture"))
    m = (a + b) * 0.5 + (b - a) * 0.15
    Gui.Selection.clearSelection()
    yield d.move(d.model_pt(m.x, m.y), 800); d.click(); yield 700
    if not any("Edge" in n for s in Gui.Selection.getSelectionEx() for n in s.SubElementNames):
        log("sel fallback"); Gui.Selection.addSelection(doc.Name, sk.Name, "Edge%d" % (n0 + 1)); yield 300
    yield from d.rb("WQ_ScalePicture")
    yield from v2.wait_dialog(d)
    yield 900
    yield d.say(L("现在量得的长度不对，填实际长度 60", "The current length is wrong; enter the real length, 60"))
    yield from v2.fill(d, [60])
    yield 500
    yield from v2.press(d)
    yield 1200
    L2 = sk.Geometry[n0].length()
    log("after", L2, img.XSize.Value)
    v2.check("line = 60", L2, 60, 1e-3)
    k = img.XSize.Value / W_PX
    a, b = px(320, 350), px(920, 350)
    v2.check("picture 60", (b - a).Length, 60, 1e-3)
    yield from d.zoom_to(img.XSize.Value * 0.5, 560)
    yield d.say(L("图片和线一起缩放，图上的中心距就是 60 了。接着照着描：大头、小头两个外圆", "The picture and the line scale together, and the centres are now 60 apart. Now trace: the outer circles of the two ends"))
    yield 1500
    yield from d.rb("Sketcher_CreateCircle")
    yield 400
    for c, r in ((a, 150 * k), (b, 90 * k)):
        yield d.move(d.model_pt(c.x, c.y), 800); d.click(); yield 400
        yield d.move(d.model_pt(c.x, c.y + r), 800); d.click(); yield 600
    d.key(Qt.Key_Escape); yield 400
    rs = [g.Radius for g in sk.Geometry if hasattr(g, "Radius")]
    log("circles", rs)
    yield d.say(L("描出来的只是近似尺寸，关键尺寸要用卡尺量了再标。最后把定比例的线删掉或改成构造线", "Traced sizes are approximate: measure the important ones with a caliper and dimension them. Finally delete the scaling line or make it construction geometry"))
    yield 5000


def main():
    d = Director()
    d.run(script(d))


boot(main)
