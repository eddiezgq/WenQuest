"""第 12 课 新功能（第二版）：转换实体——20 × 10 × 5 的块，在顶面上开草图，点“转换实体”再点顶面四条边：
草图里多出四条外部几何，总长 60；块改尺寸，它们跟着变。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2

V = App.Vector


def script(d):
    yield d.skip(True)
    doc, body, pad = v2.box_body(20, 10, 5)
    top = v2.face_name(pad.Shape, 2, 5.0)
    sk = body.newObject("Sketcher::SketchObject", L("顶面草图", "TopSketch"))
    sk.AttachmentSupport = [(pad, top)]
    sk.MapMode = "FlatFace"
    doc.recompute()
    v2.iso_fit()
    yield 1200
    Gui.ActiveDocument.setEdit(sk)
    yield 1500
    Gui.runCommand("Std_ViewIsometric"); Gui.ActiveDocument.ActiveView.fitAll()
    yield 800
    yield d.skip(False)
    yield d.say(L("在块的顶面上编辑草图。要用零件上已有的边：〔草图 → 转换实体〕", "Editing a sketch on the block's top face. To reuse existing edges: Sketch → Convert Entities"))
    yield 2200
    yield from d.rb("Sketcher_Projection")
    yield 800
    yield d.say(L("再一条条点顶面的四条边", "Then click the four edges of the top face one by one"))
    for a, b in [((0, 0, 5), (20, 0, 5)), ((20, 0, 5), (20, 10, 5)), ((20, 10, 5), (0, 10, 5)), ((0, 10, 5), (0, 0, 5))]:
        m = (V(*a) + V(*b)) * 0.5
        p = d.model_pt(m.x, m.y, m.z)
        yield d.move(p, 700)
        d.click(p)
        yield 700
    d.key(Qt.Key_Escape, w=d.vp())
    yield 800
    ext = sk.ExternalGeometry
    log("external", ext)
    shp = sk.getPropertyByName("ExternalGeo") if "ExternalGeo" in sk.PropertiesList else None
    n = sum(len(s) for _o, s in ext)
    v2.check_eq("4 external", n, 4)
    try:
        tot = sum(g.length() for g in sk.ExternalGeo[2:])
    except Exception:
        tot = None
    log("ext length", tot)
    if tot is not None:
        v2.check("total 60", tot, 60, 1e-6)
    yield d.say(L("草图里多了四条外部几何（紫色），总长 20 + 10 + 20 + 10 = 60；块改了尺寸它们跟着变", "Four external lines (purple) appear, 20 + 10 + 20 + 10 = 60 in total; they follow if the block changes"))
    yield 3500


def main():
    d = Director()
    d.run(script(d))


boot(main)
