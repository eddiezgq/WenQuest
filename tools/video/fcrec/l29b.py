"""第 29 课 问渠工具（第二版）②：凸轮建模——〔问渠工具 → 凸轮建模〕打开示例 barrel-feed（圆柱凸轮送料机构）：
凸轮内核重算校核（报告视图里有摘要），建出圆柱凸轮和滚子：凸轮实体有效，滚子在槽里不干涉。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2


def script(d):
    from wenquest import localapps
    root = localapps.apps_root()
    ex = os.path.join(root, "services", "cam", "examples", "barrel-feed.json")
    yield d.skip(True)
    App.newDocument(L("凸轮", "Cam"))
    yield 800
    yield d.skip(False)
    yield d.say(L("〔问渠工具 → 凸轮建模〕：打开问渠凸轮的项目，在问渠 CAD 里建实体", "WenQuest Tools → Cam Model: open a WenQuest Cam project and build the solids in WenQuest CAD"))
    yield from d.rb("WQ_CamModel")
    yield d.say(L("选示例 barrel-feed：一个圆柱凸轮送料机构", "Pick the example barrel-feed: a barrel-cam feed mechanism"))
    yield from v2.file_dialog(d, ex)
    yield from d.until(lambda: "WenQuestCam" in App.listDocuments(), 30000)
    yield 2500
    log("errors", localapps.ERRORS)
    doc = App.getDocument("WenQuestCam")
    cam = doc.getObject("Cam")
    rollers = [o for o in doc.Objects if o.Name.startswith("Roller")]
    v2.check_eq("cam valid", cam is not None and cam.Shape.isValid() and cam.Shape.Volume > 0, True)
    v2.check_eq("rollers", len(rollers) > 0, True)
    v2.check_eq("no clash", all(cam.Shape.common(r.Shape).Volume < 1e-3 * r.Shape.Volume for r in rollers), True)
    import math
    from camkit.laws import coefficients
    c = coefficients("cycloidal")
    v2.check("Cv", c["Cv"], 2.0, 1e-6)
    v2.check("Ca", c["Ca"], 2 * math.pi, 1e-5)
    v2.iso_fit()
    yield d.say(L("凸轮内核先重算校核（摘要在报告视图里），再建出圆柱凸轮和滚子：滚子在槽里，不干涉",
                  "The cam kernel re-runs the checks (summary in the Report view), then builds the barrel cam and roller: the roller sits in the groove without overlap"))
    yield 5000
    yield d.say(L("〔问渠工具 → 问渠凸轮〕在浏览器里看运动规律：摆线规律 Cv = 2、Ca = 2π，和 Norton 教材一样",
                  "WenQuest Tools → WenQuest Cam shows motion laws in the browser: cycloidal Cv = 2, Ca = 2π, as in Norton's textbook"))
    yield 4000


def main():
    d = Director()
    d.run(script(d))


boot(main)
