"""第 27 课 管路（第二版）①：硬管——〔管路 → 管路库〕导入练习库；管道路径 (0,0,0) → (1000,0,0) → (1000,600,0)；
〔管路 → 硬管〕选 T60：拐角 1 个 90° 弯头（R76.2），两根直管下料 1000 − 76.2 = 923.8、600 − 76.2 = 523.8。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps
from l27common import lib_file


def script(d):
    from wenquest import pipinggui as G
    yield d.skip(True)
    lib = lib_file()
    doc = App.newDocument(L("管路", "Piping"))
    r = G.make_route(doc, [(0, 0, 0), (1000, 0, 0), (1000, 600, 0)])
    doc.recompute()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("一条管道路径：(0,0,0) → (1000,0,0) → (1000,600,0)（〔管路 → 管道路径〕依次点点画的）",
                  "A pipe route: (0,0,0) → (1000,0,0) → (1000,600,0) (drawn with Piping → Pipe Route by picking points)"))
    yield 3500
    yield d.say(L("〔管路 → 管路库〕：导入练习用的库——T60 管外径 60.3、壁厚 3.2，弯头半径 76.2",
                  "Piping → Library: import the practice library: T60 pipe, OD 60.3, wall 3.2, elbow radius 76.2"))
    yield from d.rb("WQ_PipeLibrary")
    yield from v2.file_dialog(d, lib)
    yield from v2.msg_ok(d, 2000)
    yield d.say(L("〔管路 → 硬管〕，选规格 T60", "Piping → Pipe, spec T60"))
    yield from d.rb("WQ_PipeHard")
    yield from v2.wait_dialog(d)
    yield 1500
    yield from v2.press(d, v2.modal())
    yield 2500
    o = G.pipings_of(doc)[0]
    res = G.result(o)
    log("res", res["errors"], [p["length"] for p in res["pipes"]], res["kinds"])
    v2.check_eq("cut lengths", [round(p["length"], 9) for p in res["pipes"]], [923.8, 523.8])
    v2.check_eq("kinds", sorted(res["kinds"]), ["elbow", "pipe", "pipe"])
    A = math.pi / 4 * (60.3 ** 2 - 53.9 ** 2)
    el = [s for k, s in zip(res["kinds"], o.Shape.Solids) if k == "elbow"][0]
    v2.check("elbow vol", el.Volume, A * 76.2 * math.pi / 2, A * 76.2 * math.pi / 2 * 1e-3)
    v2.iso_fit()
    yield d.say(L("拐角放了 1 个 90° 弯头；两根直管下料长 1000 − 76.2 = 923.8、600 − 76.2 = 523.8",
                  "One 90° elbow at the corner; the two straight pipes are cut to 1000 − 76.2 = 923.8 and 600 − 76.2 = 523.8"))
    yield 4500
    yield d.say(L("管子、弯头都是真实体：内径 53.9，壁厚处处 3.2；改路径，管子跟着重算",
                  "Pipes and elbow are real solids: bore 53.9, wall 3.2 everywhere; change the route and they follow"))
    yield 3500


def main():
    d = Director()
    d.run(script(d))


boot(main)
