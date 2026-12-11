"""第 29 课 问渠工具（第二版）①：轴承表单——〔问渠工具 → 轴承表单〕打开示例 demo-deep-groove（深沟球轴承），“计算”出各项校核和总结论；
“建模”：内圈、外圈、Z 个钢球，钢球中心都在节圆 dm/2 上（< 10⁻⁶ mm），和套圈不干涉。真操作（表单界面只有中文）。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2


def click_btn(d, b, ms=700):
    p = d.center(b)
    yield d.move(p, ms)
    d.ring(p)
    QtCore.QTimer.singleShot(0, lambda: d.click(p, ring=False))
    yield 900


def script(d):
    from wenquest import localapps
    root = localapps.apps_root()
    ex = os.path.join(root, "services", "bearing", "examples", "demo-deep-groove.json")
    yield d.skip(True)
    App.newDocument(L("轴承", "Bearing"))
    yield 800
    yield d.skip(False)
    yield d.say(L("〔问渠工具 → 轴承表单〕：问渠轴承的计算和建模，在问渠 CAD 里本机运行",
                  "WenQuest Tools → Bearing Form: WenQuest Bearing's calculation and modelling, running locally in WenQuest CAD"))
    yield from d.rb("WQ_BearingForm")
    yield 2500
    import wq_bearing_form
    dock, form = wq_bearing_form._panel
    yield d.say(L("“打开项目”，选示例 demo-deep-groove：一个深沟球轴承", "Open project: the example demo-deep-groove, a deep-groove ball bearing"))
    yield from click_btn(d, form.buttons["open"])
    yield from v2.file_dialog(d, ex)
    yield 1500
    yield d.say(L("“计算”：各项校核和总结论，缺数据的判“未知”，不当合格", "Calculate: each check and the overall verdict; missing data gives unknown, never pass"))
    yield from click_btn(d, form.buttons["calc"])
    yield 2500
    log("verdict", form.verdict.text(), form.table.rowCount())
    v2.check_eq("calc rows", form.table.rowCount() > 0 and form.verdict.text().startswith("总结论"), True)
    yield 2500
    yield d.say(L("“建模”：内圈、外圈、一圈钢球", "Model: inner ring, outer ring and a ring of balls"))
    yield from click_btn(d, form.buttons["model"])
    yield 3000
    from bearingkit.analyze import geometry_of
    g = geometry_of(form.project)
    objs = form.objs
    z = len(objs["elements"])
    dm = float(g["dm"])
    rad = [math.hypot(e.Shape.CenterOfMass.x, e.Shape.CenterOfMass.y) for e in objs["elements"]]
    v2.check_eq("Z", z, int(g["Z"]))
    v2.check("on pitch circle", max(abs(x - dm / 2) for x in rad), 0.0, 1e-6)
    inner, outer = objs.get("inner"), objs.get("outer")
    ov = max(e.Shape.common(r.Shape).Volume for e in objs["elements"] for r in (inner, outer) if r is not None)
    v2.check("overlap", ov, 0.0, 1e-6)
    v2.iso_fit()
    yield d.say(L("%d 个钢球，球心都在节圆 dm/2 = %.3f 上；钢球和套圈不干涉" % (z, dm / 2),
                  "%d balls, all centres on the pitch circle dm/2 = %.3f; balls and rings do not overlap" % (z, dm / 2)))
    yield 4500
    yield d.say(L("“出图与 STEP”出零件图、导出 STEP；〔问渠工具 → 问渠轴承〕在浏览器里打开同一个工具的网页版",
                  "Drawings & STEP exports part drawings and STEP; WenQuest Tools → WenQuest Bearing opens the web version of the same tool"))
    yield 4000


def main():
    d = Director()
    d.run(script(d))


boot(main)
