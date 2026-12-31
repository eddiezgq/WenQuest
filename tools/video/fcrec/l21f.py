"""第 21 课（第三版）：AI 设计法兰盘（示例：协作机器人 J2 连接法兰；AI 的回答是真实模型的录制回放）。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, L, Qt, QtCore, QtWidgets
import steps, v2, v3


def script(d):
    App.newDocument(L("法兰设计", "FlangeDesign"))
    yield 800
    yield d.say(L("让 AI 设计一个法兰盘。点问渠 AI 页上的“AI 设计零件”", "Let the AI design a flange. Click AI part design on the WenQuest AI tab"))
    yield from d.rb("FAP_AiDesign")
    ex = lambda: next((b for b in QtWidgets.QApplication.allWidgets() if isinstance(b, QtWidgets.QPushButton) and b.isVisible()
                       and b.text().startswith(("载入示例", "Load example"))), None)
    yield from d.until(lambda: ex() is not None, 10000)
    form = ex().window()
    log("form", form.windowTitle(), form.geometry())
    yield 800
    combo = [c for c in form.findChildren(QtWidgets.QComboBox) if c.isVisible()][0]
    log("kinds", [combo.itemText(k) for k in range(combo.count())])
    yield d.say(L("零件类型选“法兰盘”", "Set the part type to Flange plate"))
    yield from steps.combo_pick(d, combo, next(k for k in range(combo.count()) if ("法兰" in combo.itemText(k) or "lange" in combo.itemText(k))))
    yield d.say(L("载入示例：协作机器人第二关节的连接法兰。需求就是一段平常的话", "Load the example, the connecting flange of a cobot's second joint. The request is ordinary text, here in Chinese"))
    yield from v2.click_later(d, ex())
    yield 800
    text = [w for w in form.findChildren(QtWidgets.QPlainTextEdit) if w.isVisible()][0]
    log("need", text.toPlainText())
    yield from v3.scroll(text, 1.0, 4500)
    yield 1500
    yield d.say(L("点“开始设计”。这里回放的是真实模型的录制，没有密钥也能看", "Click Start design. This replays a recording of a real model, so no key is needed"))
    yield from v3.push(d, "^(开始设计|Start design)")
    yield 1500
    yield d.skip(True)
    yield from d.until(lambda: any(("结论" in w.text() or "Result" in w.text() or "Conclusion" in w.text()) for w in form.findChildren(QtWidgets.QLabel) if w.isVisible()), 400000, 500)
    yield 6000
    v3.frame_left(d, 330)
    yield 800
    yield d.skip(False)
    log("labels", [w.text() for w in form.findChildren(QtWidgets.QLabel) if w.isVisible() and w.text()])
    tabs = [t for t in form.findChildren(QtWidgets.QTabWidget) if t.isVisible()][0]
    txt = [tabs.widget(i).toPlainText() for i in range(tabs.count())]
    log("rounds", txt[1][:3000])
    v2.check_eq("0.275", "0.275" in txt[1] or "0.28" in txt[1], True)
    yield d.say(L("设计通过。AI 定结构和尺寸，能不能用全由程序算", "The design passes. The AI sets the shape and sizes; whether they work is decided by calculation"))
    yield 3500
    bar = tabs.tabBar()
    p = bar.mapToGlobal(bar.tabRect(0).center())
    yield d.move(p, 600)
    d.click(p)
    tabs.setCurrentIndex(0)
    yield 600
    v3.frame_left(d, 330)
    yield d.say(L("“条件”页：AI 从原话里读出的载荷和孔，逐条对着原话核过", "Conditions: the loads and holes the AI read from the text, each checked against your words"))
    yield from v3.scroll(tabs.currentWidget(), 0.7, 5000)
    yield 1500
    p = bar.mapToGlobal(bar.tabRect(1).center())
    yield d.move(p, 600)
    d.click(p)
    tabs.setCurrentIndex(1)
    yield 600
    tb = tabs.currentWidget()
    yield d.say(L("“每一轮”页：螺栓打不打滑、强度够不够、两面的孔撞不撞，每一项都有数", "Rounds: do the bolts slip, are they strong enough, do the holes on the two faces collide; every item has a number"))
    yield from v3.scroll(tb, 0.35, 6000)
    yield 1500
    yield d.say(L("通过以后交回去减重，从 0.631 千克减到 0.275 千克，急停时防滑系数 2.09，要求是 1.5", "After passing it goes back to lose weight, from 0.631 to 0.275 kg. The slip safety factor in an emergency stop is 2.09, against 1.5 required"))
    yield from v3.scroll(tb, 1.0, 7000)
    yield 1500
    yield d.say(L("三维模型也生成好了，尺寸从模型里回读核对过。入库前由人填图号、确认", "The 3D model is ready and its sizes were read back and checked. A person fills in the drawing number and confirms before it enters the library"))
    yield 5500
    form.hide()
    yield d.skip(True)
    pg = v3.the_page(App.ActiveDocument)
    pg.ViewObject.show()
    pg.ViewObject.doubleClicked()
    yield 4000
    v3.fit()
    yield 800
    yield d.skip(False)
    yield d.say(L("工程图也一起出来了，再用第 18 课的办法检查一遍公差", "The drawing comes with it. Check its tolerances the way lesson 18 shows"))
    yield 5000


def main():
    d = Director()
    d.run(script(d))


boot(main)
