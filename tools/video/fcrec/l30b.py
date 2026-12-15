"""第 30 课 检验特性 ②（第一段，问渠 CAD）：打开第 ① 段存下的定位销图，〔注解 → 检验特性 → 质量服务器〕填地址和令牌
（令牌打的时候是圆点），〔推送到质量服务器〕：质量平台上生成一份草稿清单。真操作。
环境：WQO_URL（本机起的 WenQuest Ops 演示公司）、WQO_DEMO_TOKEN（在那里建的令牌，范围 chars:send）。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2
from l30a import fit

URL = os.environ.get("WQO_URL", "http://localhost:8100")
ANS = os.path.join(os.environ.get("WQ_REC", "/tmp"), "answers", "wqcad-l30-pin" + ("-en" if L("zh", "en") == "en" else "") + ".FCStd")


def open_drawing():
    from wenquest import charballoons as CB
    CB.set_server("", "")                     # 从空的设置开始，录屏里现填
    doc = App.openDocument(ANS)
    page = [o for o in doc.Objects if o.TypeId == "TechDraw::DrawPage"][0]
    page.ViewObject.doubleClicked()
    return doc, page


def script(d):
    yield d.skip(True)
    doc, page = open_drawing()
    yield 2000
    fit()
    yield 800
    yield d.skip(False)
    yield d.say(L("上一段编好气泡的定位销图。先告诉问渠 CAD 质量服务器在哪：〔注解 → 检验特性 → 质量服务器〕",
                  "The pin drawing with its balloons. First tell WenQuest CAD where the quality server is: "
                  "Annotation → Inspection → Quality Server"))
    yield 3500
    yield from d.rb("WQ_QualityServer")
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QInputDialog), 6000)
    dlg = v2.modal()
    ed = dlg.findChild(QtWidgets.QLineEdit)
    yield from v2.type_into(d, ed, URL)
    yield 600
    yield from v2.press(d, dlg)
    yield d.say(L("再填在质量服务器“接口中心”建的令牌（只给“发送特性清单”权限）；打的时候只显示圆点",
                  "Then the token made in the quality server's Integration centre (allowed only to send characteristic lists); it shows as dots"))
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QInputDialog) and v2.modal() is not dlg, 6000)
    dlg2 = v2.modal()
    ed2 = dlg2.findChild(QtWidgets.QLineEdit)
    yield from v2.type_into(d, ed2, os.environ.get("WQO_DEMO_TOKEN", ""))
    yield 800
    yield from v2.press(d, dlg2)
    yield 1200
    yield d.say(L("〔推送到质量服务器〕", "Send to Quality"))
    yield from d.rb("WQ_SendCharacteristics")
    yield from v2.msg_ok(d, 3500)
    log("pushed", getattr(d, "_msg", ""))
    yield d.say(L("质量平台上多了一份草稿清单，8 项——CAD 推来的不会自动生效，要质量工程师核对、接受",
                  "A draft list with 8 items is now on the quality platform; what CAD sends does not take effect "
                  "until a quality engineer checks and accepts it"))
    yield 5000


def main():
    d = Director()
    d.run(script(d))


if __name__ == "__main__":
    boot(main)
