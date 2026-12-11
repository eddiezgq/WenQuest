"""第 24 课 渲染（第二版）②：渲染——WQ-LS 整机（机头车漆、手轮哑光塑料），〔渲染 → 渲染〕摄影棚、快速预览、降噪、地面：
开始，噪点一遍遍变少，停止；换“白底产品照”再渲。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L, model_dir
import v2, steps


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
    from wenquest import render
    yield d.skip(True)
    doc = App.openDocument(os.path.join(model_dir(), "WQ-LS.FCStd"))
    render.set_appearance(doc.getObject("head"), "car_paint")
    render.set_appearance(doc.getObject("handwheel"), "plastic_matte")
    Gui.runCommand("Std_ViewIsometric"); Gui.SendMsgToActiveView("ViewFit")
    yield 2500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield 800
    yield d.skip(False)
    yield d.say(L("上一段贴好外观的整机。渲染用的就是当前视图的相机：先转到想要的角度",
                  "The machine with its appearances from the last clip. The render uses the current view's camera, so turn to the angle you want first"))
    yield 3500
    yield d.say(L("〔渲染 → 渲染〕：场景“摄影棚”、快速预览、降噪、地面阴影，点“开始”",
                  "Render → Render: scene Studio, Preview quality, denoise, floor shadow; press Start"))
    yield from d.rb("WQ_Render")
    yield 1500
    dlg = render._DIALOG["d"]
    yield d.say(L("点“开始”先准备场景（整机转成网格，要一会儿，录屏里剪掉了），然后一遍遍算",
                  "Start first prepares the scene (meshing the whole machine takes a while; cut from this video), then renders pass after pass"))
    dlg.last = {}
    yield from run(d, dlg, 12)
    st = getattr(dlg, "last", {})
    log("render1", st)
    v2.check_eq("passes > 0", st.get("pass", 0) > 0, True)
    v2.check_eq("image", dlg.label.pixmap() is not None and not dlg.label.pixmap().isNull(), True)
    yield d.say(L("快速预览几秒就算完；正常、高质量要多算几遍，噪点越来越少，满意了点“停止”，“保存图片”存 PNG",
                  "Preview finishes in seconds; Normal and High run more passes and the noise keeps dropping. Press Stop when it looks right, and Save image for a PNG"))
    yield 3500
    yield d.say(L("换“白底产品照”场景再渲一张：说明书、网页最常用", "Switch to the White product scene and render again: the usual shot for manuals and web pages"))
    yield from steps.combo_pick(d, dlg.scene, L("白底产品照", "White product"))
    dlg.last = {}
    yield from run(d, dlg, 12)
    st = getattr(dlg, "last", {})
    log("render2", st)
    v2.check_eq("passes > 0 (white)", st.get("pass", 0) > 0, True)
    yield d.say(L("〔渲染 → 转台动画〕：零件绕竖轴转一圈，出 MP4", "Render → Turntable: the model turns a full circle and becomes an MP4"))
    yield 3000
    dlg.dlg.close()
    yield 500


def main():
    d = Director()
    d.run(script(d))


boot(main)
