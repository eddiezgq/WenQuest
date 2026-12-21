"""第 31 课 ③（第 199 轮，问渠 CAM）：刀补提议——例子 01 阶梯轴左端精车开了磨损模式刀补（T0202、G42 / G40）。
先填错寄存器 D1：确认框里第 1 条“没过：程序里没用寄存器 D1”，不发；改 T0202、X、直径、外圆 → 取实测值按规则起草
→ 六条检查 → 发出。质量平台批准（web_l31.js offset）后，再接 l31c2.py：〔已批准刀补…〕回报加工记录号。真操作。

镜头外：prep_l31c.py 先建好机床 WQ-L1 和作业文件；这里不在画面时先算一遍，用算出的左端程序哈希写三条演示加工记录
（这台机床、这个程序、这把刀，刀补提议的依据；真实车间由机床旁的记录系统写）。"""
import copy
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App
import FreeCADGui as Gui
from director import Director, L, QtWidgets, boot, log

import l31common as K
import steps
import v2

DOCF = os.path.join(K.ANS, "wqcad-l31c-shaft" + ("-en" if K.EN else "") + ".FCStd")
MACHINE, ITEM = "WQ-L1", "WQ-SH-1"
VALUES = (30.032, 30.029, 30.035)          # 与 ops_l31.py lathe 录进质量平台的演示数一致


def seed_records(jp):
    """三条演示加工记录（cam-record/1）：左端程序（第 2 个程序）、精车刀 T2、实测值同质量平台的演示数"""
    from analysis.cam import postproc
    from analysis.cam import record as RC
    from freecad_addon.fc import cam_objects as CO

    f = RC._file(MACHINE)
    if f.exists():
        f.unlink()
    progs = jp.result["data"]["programs"]
    rel = progs[1]["release"]
    tid = CO.tool_ids(jp.job).get("T2")
    base = {"format": "cam-record/1", "cam": {"commit": "demo", "name": "wenquest-cam"},
            "decision": {"action": "none", "rule": "iso14253-1", "verdict": "pass"},
            "machine": {"comp_state": "demo", "id": MACHINE}, "material": {"batch": "demo", "grade": "C45E"},
            "offsets": {"register": "T0202", "value_mm": 0.0},
            "params": {"ap_mm": 0.5, "f_mm": 0.15, "f_unit": "mm_rev", "vc_m_min": 200.0},
            "program": {"name": "O%d" % progs[1]["number"], "op": "20", "post": "fanuc",
                        "sha256": postproc.program_sha256(rel["text"])},
            "provenance": {"drafted_by": "rule"}}
    for i, v in enumerate(VALUES, 1):
        rec = copy.deepcopy(base)
        rec.update(id=f"{MACHINE}-{i:03d}", time=f"2026-12-20T09:{i:02d}:00",
                   tool={"edge": "E01", "id": tid, "parts_on_edge": i},
                   measurement=[{"U_mm": 0.002, "calibration_due": "2027-06-30", "feature": "Ø30 ±0.05",
                                 "gauge": "Micrometer 25-50 (demo)", "k": 2.0, "lower_mm": 29.95, "upper_mm": 30.05,
                                 "nominal_mm": 30.0, "measured_mm": v, "temperature_c": 20.2}])
        RC.append(rec)
    log("records", len(RC.load(MACHINE)), base["program"])
    nc = os.path.join(K.ANS, "wqcad-l31c-O%d%s.nc" % (progs[1]["number"], "-en" if K.EN else ""))
    with open(nc, "w", encoding="utf-8") as fh:
        fh.write(rel["text"])
    log("nc", nc)


def open_shaft():
    """打开作业文件；零件显示出来（半透明），正视图看得出是轴"""
    doc = App.openDocument(DOCF)
    for o in doc.Objects:
        if o.TypeId == "Part::Feature" and o.ViewObject is not None:
            o.ViewObject.Visibility = True
            o.ViewObject.Transparency = 40
    Gui.activeDocument().activeView().viewFront()
    Gui.SendMsgToActiveView("ViewFit")
    return doc


def calc_ack(d, jp):
    """不在画面：计算并检查，未知项逐条勾选确认后重算（第 31 课前两段在画面里做过），正式程序出来"""
    from director import Qt
    yield from K.click(d, jp.calc)
    yield from d.until(lambda: jp.result is not None, 180000)
    yield 800
    box = [jp.checks.item(i) for i in range(jp.checks.count()) if jp.checks.item(i).data(Qt.UserRole)]
    for b in box:
        b.setCheckState(Qt.Checked)
    if box:
        jp.result = None
        yield from K.click(d, jp.ack)
        yield from d.until(lambda: jp.result is not None, 180000)
        yield 800
    log("calc", len(box), jp.status.text())


def dialog_widgets(dlg):
    cbs = [w for w in dlg.findChildren(QtWidgets.QComboBox) if w.isVisible()]
    les = [w for w in dlg.findChildren(QtWidgets.QLineEdit) if w.isVisible() and not isinstance(w.parent(), QtWidgets.QAbstractSpinBox)]
    key = lambda w: w.mapTo(dlg, w.rect().topLeft()).y()  # noqa: E731
    cbs.sort(key=key)
    les.sort(key=key)
    return {"prog": cbs[0], "axis": cbs[1], "mmode": cbs[2], "side": cbs[3], "reg": les[0], "char": les[1],
            "tno": dlg.findChild(QtWidgets.QSpinBox), "delta": dlg.findChild(QtWidgets.QDoubleSpinBox),
            "draft": next(b for b in dlg.findChildren(QtWidgets.QPushButton)
                          if b.isVisible() and b.text().replace("&", "") in ("取实测值，按规则起草", "Get measured values and draft by rule")),
            "note": max((w for w in dlg.findChildren(QtWidgets.QLabel) if w.wordWrap()), key=key, default=None)}


def fill_offset(d, jp, reg, first=True):
    """〔刀补提议…〕：程序（第 2 个 = 左端）、刀号 2、寄存器、轴 X、直径、外圆、特性 1 → 按规则起草 → 确定"""
    yield from K.click(d, jp.offset_btn)
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QDialog) and not isinstance(v2.modal(), QtWidgets.QMessageBox), 8000)
    dlg = v2.modal()
    w = dialog_widgets(dlg)
    if first:
        yield d.say(L("程序选左端那个，刀号 2（精车刀）", "Program: the left-end one; tool 2 (the finishing tool)"))
    yield from steps.combo_pick(d, w["prog"], w["prog"].itemText(1))
    yield from v2.type_into(d, w["tno"], "2")
    yield from v2.type_into(d, w["reg"], reg)
    if first:
        yield d.say(L("寄存器先按铣床的习惯填 D1；轴 X，测得值是直径，特征是外圆，特性 1",
                      "Register: D1 out of milling habit; axis X, measured value is a diameter, the feature is an outer diameter, characteristic 1"))
    yield from steps.combo_pick(d, w["axis"], "X")
    yield from steps.combo_pick(d, w["mmode"], w["mmode"].itemText(0))
    yield from steps.combo_pick(d, w["side"], w["side"].itemText(1))
    yield from v2.type_into(d, w["char"], "1")
    yield from K.click(d, w["draft"])
    yield 1500
    log("draft", reg, w["delta"].value(), w["note"].text() if w["note"] else "")
    return dlg, w


def script(d):
    yield d.skip(True)
    K.cam_workbench()
    K.server()
    doc = open_shaft()
    yield 1500
    j = K.job(doc)
    yield from K.open_panel(d, j.Label)
    jp = K.panel()
    yield from calc_ack(d, jp)
    seed_records(jp)
    yield d.skip(False)
    yield d.say(L("刀补换个真用上的例子：例子 01 阶梯轴，左端精车 Ø30 勾了“磨损模式刀尖圆弧补偿”——程序里是 T0202，G42 开、G40 关",
                  "An example where the offset really is used: example 01, the stepped shaft. Finish turning of the left-end Ø30 has "
                  "“wear-mode nose radius compensation” ticked — the program has T0202, G42 on, G40 off"))
    yield 6000
    yield d.say(L("质量平台上三件 Ø30 都偏大 0.03 左右（演示数）。〔刀补提议…〕", "On the quality platform all three Ø30 parts are about 0.03 oversize (demo values). Offset proposal…"))
    dlg, w = yield from fill_offset(d, jp, "D1", first=True)
    yield from v2.press(d, dlg)
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QMessageBox), 15000)
    yield d.say(L("第 1 条没过：程序里没用寄存器 D1，改了不起作用。这样的提议质量那边批不了——不发",
                  "Check 1 failed: the program does not use register D1, so changing it does nothing. Quality cannot approve this — do not send"))
    yield from K.question(d, False, 6500)
    log("D1 box", d._msg)
    v2.check_eq("D1 not used", L("程序里没用寄存器 D1", "does not use register D1") in d._msg, True)
    yield d.say(L("车床的刀补号是 T 后两位：改成 T0202，再起草", "On a lathe the offset number is the last two digits of T: change it to T0202 and draft again"))
    dlg, w = yield from fill_offset(d, jp, "T0202", first=False)
    v2.check("delta", w["delta"].value(), -0.032, 1e-6)
    yield d.say(L("取的是质量确认过的实测值：三件平均偏 +0.032，按直径一次补满 −0.032",
                  "It takes the measured values quality has accepted: three parts average +0.032, so on diameter the full correction is −0.032"))
    yield 5000
    yield from v2.press(d, dlg)
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QMessageBox), 15000)
    yield d.say(L("六条检查：寄存器用上了、方向对，都通过；企业没配的显著性、单步和累计上限是“未知”，不编缺省值。发出去",
                  "Six checks: the register is used and the direction is right — passed. Significance, step and total limits are not "
                  "set by the company, so they are unknown; no defaults are made up. Send it"))
    yield from K.question(d, True, 8000)
    log("T0202 box", d._msg)
    yield 1500
    log("status", jp.status.text())
    yield 3500
    K.save(doc)


def main():
    d = Director()
    d.run(script(d))


if __name__ == "__main__":
    boot(main)
