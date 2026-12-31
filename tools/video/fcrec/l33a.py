"""第 33 课（第三版）：关节模组总览——装配体转一圈、输出法兰、安装座、装配图。模型是第 33 课做好的那一套。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, L, Qt, QtCore, QtWidgets
import steps, v2, v3


def show(name, fit=True):
    doc = App.openDocument(os.path.join(v3.REC, "x", "joint", name))
    App.setActiveDocument(doc.Name)
    if fit:
        g = Gui.getDocument(doc.Name)
        if not g.mdiViewsOfType("Gui::View3DInventor"):          # 装配体引用过的零件已经在内存里，没开窗口
            g.createView("Gui::View3DInventor")
        v = g.mdiViewsOfType("Gui::View3DInventor")[0]    # 带图纸的文件打开后，前面的可能是图纸
        Gui.getMainWindow().setActiveWindow(v)
        v.viewIsometric()
        v.fitAll()
    return doc


def script(d):
    yield d.skip(True)
    asm = show("J3-module.FCStd")
    yield d.move(QtCore.QPoint(120, 640), 200)        # 鼠标放到空白处，免得零件被预选成亮色
    yield 3000
    yield d.skip(False)
    v2.check_eq("screws", len([o for o in asm.Objects if o.Label.startswith("M8x12")]), 8)
    yield d.say(L("第 33 课要做的就是它：机械臂肘关节的模组，电机、减速器、输出法兰、安装座", "This is what lesson 33 builds: the elbow joint module of a robot arm, with motor, reducer, output flange and mounting seat"))
    yield from v3.turn(180, steps=110)
    yield d.say(L("先算载荷：峰值扭矩 31.64 牛米。再按它选电机和减速器，速比 100", "First the loads: 31.64 N·m peak. Then choose the motor and reducer to match, with a ratio of 100"))
    yield from v3.turn(180, steps=110)
    yield 1000
    yield d.skip(True)
    show("J3-flange.FCStd")
    yield 1500
    yield d.skip(False)
    yield d.say(L("输出法兰由 AI 设计，程序校核：四轮，从 0.501 千克减到 0.271 千克", "The AI designs the output flange and the program checks it: four rounds, from 0.501 down to 0.271 kg"))
    yield from v3.turn(120, steps=100)
    yield 1500
    yield d.skip(True)
    seat = show("J3-seat.FCStd")
    yield 1500
    yield d.skip(False)
    vol = next(o for o in seat.Objects if o.TypeId == "PartDesign::Body").Shape.Volume
    v2.check("seat volume", vol, 152875, 1e-3)
    yield d.say(L("安装座自己从草图画，最大应力只有 5.9 兆帕。关节软不软，几乎全看减速器", "The mounting seat you draw yourself. Its highest stress is only 5.9 MPa; the stiffness of the joint depends almost entirely on the reducer"))
    yield from v3.turn(120, steps=100)
    yield 2500
    yield d.skip(True)
    dr = show("J3-module_drawing.FCStd", False)
    pg = v3.the_page(dr)
    pg.ViewObject.show()
    pg.ViewObject.doubleClicked()
    yield 6000
    v3.fit()
    yield 800
    yield d.skip(False)
    yield d.say(L("最后出装配图：全剖视图、序号、明细表和装配要求", "Last comes the assembly drawing: a full section, balloons, a parts list and assembly notes"))
    yield 5000
    yield from v3.zoom(d, 0.45, 0.12, 5, 130)
    yield 3500
    v3.fit()
    yield d.say(L("输出法兰的加工程序用第 32 课的方法出。查不到的数据不猜，写明待定", "The machining program for the flange uses the method of lesson 32. Data we could not find is marked as open, not guessed"))
    yield 5000


def main():
    d = Director()
    d.run(script(d))


boot(main)
