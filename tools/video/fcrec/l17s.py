"""第 17 课（第三版）：六段键槽轴 → 〔特征 → 自动生成工程图〕：一个主视图、两个移出断面、尺寸标全。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, L
import v2, v3


def script(d):
    yield d.skip(True)
    doc = v3.open_doc("wqcad-l17-shaft.FCStd")
    yield 1500
    yield d.skip(False)
    yield d.say(L("这根轴有六段，直径 25 到 50，长 185，带两条键槽", "This shaft has six steps, Ø25 to Ø50, 185 mm long, with two keyways"))
    yield 2500
    yield d.say(L("选中零件，点特征页上的“自动生成工程图”", "Select the part and click Auto-Generate Drawing on the Features tab"))
    yield from v2.tree_click(d, doc.getObject("Shaft").Label)
    yield from d.rb("WQ_AutoDrawing")
    yield d.skip(True)
    yield from d.until(lambda: v3.dialog("WQ_AutoToleranceDialog") is not None, 90000)
    yield d.skip(False)
    yield d.say(L("图已经画好，软件接着弹出公差表。这张表第 18 课再讲，先点取消", "The drawing is done, and a tolerance table appears. Lesson 18 covers it; click Cancel for now"))
    yield 2500
    yield from v2.press(d, v3.dialog("WQ_AutoToleranceDialog"), "cancel")
    yield 800
    yield d.say(L("没标公差，软件就列出这张图还缺哪几样，补齐了才能拿去加工", "Without tolerances the software lists what the drawing still lacks before it can go to the shop"))
    yield 3500
    yield from v3.close_checklist(d)
    page = v3.the_page(doc)
    n = v3.dims(page)
    log("dims", n)
    v2.check_eq("total length", 185.0 in n, True)
    for x in (25, 50, 8, 12):
        v2.check_eq("dim %d" % x, float(x) in n, True)
    v3.fit()
    yield 1200
    yield d.say(L("轴只要一个主视图。软件认出这是轴类零件，没有画俯视图和左视图", "A shaft needs only one main view. The software saw that this is a shaft, so there is no top or side view"))
    yield 3500
    yield d.say(L("每段直径都标在主视图上；长度分段标，再加总长 185。最长的一段空着，不然就成了封闭尺寸链", "Every diameter is on the main view. Lengths are given section by section plus the total, 185. The longest section is left out, otherwise the chain would be closed"))
    yield from v3.zoom(d, 0.45, 0.33, 5, 130)
    yield 4500
    v3.fit()
    yield 700
    yield d.say(L("两条键槽各有一个移出断面，标着槽宽和槽底到对面的距离", "Each keyway has its own removed section, with the width and the distance from the groove floor to the far side"))
    yield from v3.zoom(d, 0.40, 0.68, 6, 130)
    yield 4500
    v3.fit()
    yield d.say(L("零件改了尺寸，图跟着变。接下来看第 18 课，把公差也标上", "Change the part and the drawing follows. Next, lesson 18 adds the tolerances"))
    yield 2500


def main():
    d = Director()
    d.run(script(d))


boot(main)
