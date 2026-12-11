"""第 19 课 新功能（第二版）：模态分析对教材——10 × 10 × 100 钢悬臂梁（左端固定，二阶四面体网格），
求解器“分析类型”改成 frequency，〔仿真 → 运行求解器〕，一阶弯曲频率对手算
(1.8751²/2π)·√(EI/ρAL⁴) = 835.5 Hz（差 ≤ 3 %）。真操作。"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps


def build():
    import ObjectsFem
    import FemGui
    from femmesh.gmshtools import GmshTools
    import shutil
    ccx = shutil.which("ccx") or os.path.join(sys.prefix, "bin", "ccx")  # 录屏机上的 ccx（安装包里问渠启动时自动指向自带的）
    App.ParamGet("User parameter:BaseApp/Preferences/Mod/Fem/Ccx").SetString("ccxBinaryPath", ccx)
    doc = App.newDocument(L("模态分析", "ModalAnalysis"))
    box = doc.addObject("Part::Box", L("悬臂梁", "Beam"))
    box.Length, box.Width, box.Height = 100, 10, 10
    doc.recompute()
    fx0 = ["Face%d" % (i + 1) for i, f in enumerate(box.Shape.Faces) if abs(f.CenterOfMass.x) < 1e-9][0]
    an = ObjectsFem.makeAnalysis(doc, "Analysis")
    sol = ObjectsFem.makeSolverCalculiXCcxTools(doc, "CalculiX")
    sol.EigenmodesCount = 4
    an.addObject(sol)
    mat = ObjectsFem.makeMaterialSolid(doc, "Steel")
    m = mat.Material
    m.update({"Name": "Steel", "YoungsModulus": "210000 MPa", "PoissonRatio": "0.3", "Density": "7850 kg/m^3"})
    mat.Material = m
    an.addObject(mat)
    fix = ObjectsFem.makeConstraintFixed(doc, "Fixed")
    fix.References = [(box, fx0)]
    an.addObject(fix)
    mesh = ObjectsFem.makeMeshGmsh(doc, "Mesh")
    mesh.Shape = box
    mesh.ElementOrder = "2nd"
    mesh.CharacteristicLengthMax = 3
    an.addObject(mesh)
    doc.recompute()
    err = GmshTools(mesh).create_mesh()
    log("gmsh", err)
    doc.recompute()
    FemGui.setActiveAnalysis(an)
    box.ViewObject.Visibility = False
    return doc, an, sol


def script(d):
    yield d.skip(True)
    doc, an, sol = build()
    yield 800
    v2.iso_fit()
    yield 1500
    yield d.skip(False)
    E, I, Lb = 210000.0, 1e4 / 12, 100.0
    f_hand = 1.875104 ** 2 / (2 * math.pi) * math.sqrt(E * I / (7.85e-9 * 100 * Lb ** 4))
    v2.check("hand", f_hand, 835.5, 0.1)
    yield d.say(L("10 × 10 × 100 钢悬臂梁：左端固定，材料钢，二阶四面体网格已经划好",
                  "A 10 × 10 × 100 steel cantilever: left end fixed, steel, 2nd-order tetra mesh already made"))
    yield 3200
    yield d.say(L("手算一阶弯曲频率：(1.8751²/2π)·√(EI/ρAL⁴) = 835.5 Hz",
                  "Hand calculation, first bending mode: (1.8751²/2π)·√(EI/ρAL⁴) = 835.5 Hz"))
    yield 3500
    yield d.say(L("选中求解器，把“分析类型”改成 frequency（频率），要 4 阶",
                  "Select the solver, set Analysis Type to frequency, 4 modes"))
    yield from v2.tree_click(d, sol.Label)
    yield 600
    pe = [w for w in QtWidgets.QApplication.allWidgets() if w.isVisible() and w.metaObject().className() == "Gui::PropertyEditor::PropertyEditor"][0]
    m = pe.model()
    log("groups", [m.data(m.index(r, 0)) for r in range(m.rowCount())])
    for r in range(m.rowCount()):
        g = m.index(r, 0)
        log("  ", m.data(g), [m.data(m.index(k, 0, g)) for k in range(m.rowCount(g))])
    grp = [m.data(m.index(r, 0)) for r in range(m.rowCount())
           if "Analysis Type" in [m.data(m.index(k, 0, m.index(r, 0))) for k in range(m.rowCount(m.index(r, 0)))]][0]
    _pe, p = steps.prop_pt(d, grp, "Analysis Type")
    yield d.move(p, 800)
    d.click(p)
    yield 600
    cb = [w for w in pe.findChildren(QtWidgets.QComboBox) if w.isVisible()]
    if not cb:
        d.click(p, ring=False)
        yield 600
        cb = [w for w in pe.findChildren(QtWidgets.QComboBox) if w.isVisible()]
    log("combo", [c.itemText(k) for c in cb for k in range(c.count())])
    if cb:
        import shiboken6
        c = cb[0]
        i = [k for k in range(c.count()) if c.itemText(k) == "frequency"][0]
        c.showPopup()
        yield 700
        if shiboken6.isValid(c):
            view = c.view()
            ip = view.viewport().mapToGlobal(view.visualRect(c.model().index(i, 0)).center())
            yield d.move(ip, 600)
            if shiboken6.isValid(c):
                d.ring(ip)
                c.setCurrentIndex(i)
                c.activated.emit(i)
                c.hidePopup()
                d.key(Qt.Key_Return, pe)
        yield 900
    if sol.AnalysisType != "frequency":
        log("prop fallback")
        sol.AnalysisType = "frequency"
    v2.check_eq("type", sol.AnalysisType, "frequency")
    v2.check_eq("modes", sol.EigenmodesCount, 4)
    yield 800
    yield d.say(L("〔仿真 → 运行求解器〕：CalculiX 算前 4 阶固有频率", "Simulation → Run solver: CalculiX computes the first 4 natural frequencies"))
    yield from d.rb("FEM_SolverRun")
    t = 0
    while t < 120000:
        rs = [o for o in an.Group if o.isDerivedFrom("Fem::FemResultObject")]
        if rs:
            break
        yield 1000
        t += 1000
    yield 2000
    for w in QtWidgets.QApplication.topLevelWidgets():
        if w.isVisible() and isinstance(w, (QtWidgets.QMessageBox, QtWidgets.QDialog)):
            log("dialog", w.windowTitle(), w.metaObject().className())
    rs = [o for o in an.Group if o.isDerivedFrom("Fem::FemResultObject")]
    fs = sorted(o.EigenmodeFrequency for o in rs)
    log("freqs", fs, [o.Name for o in an.Group])
    v2.check("f1", fs[0], f_hand, f_hand * 0.03)
    yield d.say(L("一阶 %.1f Hz，手算 835.5 Hz，差 %.1f %%（两个方向的弯曲频率相同，所以前两阶几乎一样）"
                  % (fs[0], abs(fs[0] - f_hand) / f_hand * 100),
                  "Mode 1: %.1f Hz vs 835.5 Hz by hand, %.1f %% apart (the two bending directions share a frequency)"
                  % (fs[0], abs(fs[0] - f_hand) / f_hand * 100)))
    yield 4000
    # 看一阶振型：网格藏起来，结果管线（取第 1 阶）按位移大小上色
    pl = [o for o in an.Group if o.isDerivedFrom("Fem::FemPostPipeline")][0]
    pl.Frame = pl.getEnumerationsOfProperty("Frame")[0]
    for o in an.Group:
        if o.Name == "Mesh":
            o.ViewObject.Visibility = False
    pl.touch()
    doc.recompute()
    pl.ViewObject.Field = "Displacement Magnitude"
    pl.ViewObject.Visibility = True
    log("frame", pl.Frame)
    yield 600
    yield d.say(L("一阶振型：固定端不动，越往自由端振得越大（颜色是相对振幅）", "Mode 1 shape: the fixed end stays still, the free end swings most (colour = relative amplitude)"))
    yield 4500
    yield d.say(L("静力（挠度 PL³/3EI）和稳态热（中点 50 °C）也都对过教材，换个分析类型就能练",
                  "Static (deflection PL³/3EI) and steady thermal (50 °C at the middle) also match the textbook"))
    yield 3500


def main():
    d = Director()
    d.run(script(d))


boot(main)
