"""第 30 课（检验特性）用的定位销图：一根 Ø8 × 28 的销身 + Ø12 × 12 的头，销身端部 1 × 45° 倒角，销身与头之间 R0.5 圆角（不标注），
销身上距端面 10 一个 Ø3 横孔。主视图（左）、右视图（端面，右）；图上 9 条标注（另有基准 A、B），其中理论正确尺寸 10 不是检验特性。

    page, objs = build(doc)        # objs：标注名 → 对象（Length、Head、Chamfer、Basic、Shank、HeadDia、Flat、Pos、Finish）

只用 FreeCAD 与问渠界面层（wenquest.gdt、newdoc）的公开函数；在录屏剧本跳过的那段里调用。"""
import FreeCAD as App
import Part

V = App.Vector


def pin_shape():
    shank = Part.makeCylinder(4, 28, V(0, 0, 0), V(1, 0, 0))
    head = Part.makeCylinder(6, 12, V(28, 0, 0), V(1, 0, 0))
    s = shank.fuse(head).removeSplitter()
    tip = [e for e in s.Edges if hasattr(e.Curve, "Radius") and abs(e.Curve.Radius - 4) < 1e-6
           and abs(e.BoundBox.XMin) < 1e-6]
    s = s.makeChamfer(1.0, tip)
    root = [e for e in s.Edges if hasattr(e.Curve, "Radius") and abs(e.Curve.Radius - 4) < 1e-6
            and abs(e.BoundBox.XMin - 28) < 1e-6]
    s = s.makeFillet(0.5, root)
    hole = Part.makeCylinder(1.5, 20, V(10, -10, 0), V(0, 1, 0))
    return s.cut(hole)


def _edges(view):
    out = []
    for i, e in enumerate(view.getVisibleEdges()):
        out.append(("Edge%d" % i, e))
    return out


def _find(view, pred):
    for name, e in _edges(view):
        if pred(e):
            return name
    raise RuntimeError("edge not found in %s" % view.Name)


def _is_circle(e, r, tol=1e-3):
    c = getattr(e, "Curve", None)
    return c is not None and hasattr(c, "Radius") and abs(c.Radius - r) < tol


def _vertex(view, x, y, tol=1e-4):
    i = 0
    while True:
        try:
            p = view.getVertexBySelection("Vertex%d" % i)
        except Exception:
            p = None
        if p is None:
            break
        q = p.Point
        if abs(q.x - x) < 1e-3 and abs(q.y - y) < 1e-3:
            return "Vertex%d" % i
        i += 1
    raise RuntimeError("vertex (%g, %g) not found" % (x, y))


def _dim(doc, page, refs, typ, name, spec, x, y, **tol):
    d = doc.addObject("TechDraw::DrawViewDimension", name)
    d.Type = typ
    d.References2D = refs
    d.MeasureType = "Projected"
    page.addView(d)
    d.FormatSpec = spec
    for k, v in tol.items():
        setattr(d, k, v)
    d.X, d.Y = x, y
    return d


def build(doc, label_front="主视图", label_side="右视图", wait=None):
    """在 doc 里建零件和工程图；wait(秒) 用来让界面把视图算完（录屏里传 pump）。"""
    from wenquest import custprops, gdt, newdoc

    pin = doc.addObject("Part::Feature", "Pin")
    pin.Label = "PIN-8"
    pin.Shape = pin_shape()
    doc.recompute()
    custprops.set_text(pin, PartNumber="WQ-PIN-8", Description="定位销", Revision="A",
                       GeneralTolerance="ISO 2768-m")
    _d, page = newdoc.new_drawing(doc=doc)
    if wait:
        wait(0.5)
    views = {}
    for key, label, direction, xdir, x in (("front", label_front, (0, -1, 0), (1, 0, 0), 165.0),
                                           ("side", label_side, (-1, 0, 0), (0, -1, 0), 315.0)):
        v = doc.addObject("TechDraw::DrawViewPart", key.title())
        page.addView(v)
        v.Label = label
        v.Source = [pin]
        v.Direction = V(*direction)
        v.XDirection = V(*xdir)
        v.ScaleType = "Custom"
        v.Scale = 3.0
        v.X, v.Y = x, 175.0
        views[key] = v
    doc.recompute()
    if wait:
        wait(1.5)
    f, s = views["front"], views["side"]
    k = 3.0
    # 主视图：形体包围盒中心 (20, 0, 0) 是视图原点；顶点按毫米给（不乘比例），边按图纸尺寸给（乘比例）
    tip_top = _vertex(f, 0 - 20, 3)
    head_top_r = _vertex(f, 40 - 20, 6)
    head_top_l = _vertex(f, 28 - 20, 6)
    centre = _vertex(f, 10 - 20, 0)                       # Ø3 横孔的圆心
    chamfer = _find(f, lambda e: abs(e.BoundBox.XMin - (0 - 20) * k) < 1e-3
                    and abs(e.BoundBox.XMax - (1 - 20) * k) < 1e-3 and e.BoundBox.YMin > 0)
    shank_top = _find(f, lambda e: abs(e.BoundBox.YMin - 4 * k) < 1e-3 and abs(e.BoundBox.YMax - 4 * k) < 1e-3)
    hole = _find(f, lambda e: _is_circle(e, 1.5 * k))
    head_face = _find(f, lambda e: abs(e.BoundBox.XMin - (40 - 20) * k) < 1e-3
                      and abs(e.BoundBox.XMax - (40 - 20) * k) < 1e-3)
    shank_s = _find(s, lambda e: _is_circle(e, 4 * k))
    head_s = _find(s, lambda e: _is_circle(e, 6 * k))
    vx, vy = float(f.X), float(f.Y)
    o = {}
    o["Length"] = _dim(doc, page, [(f, [tip_top, head_top_r])], "DistanceX", "Length", "%.0f", 0, 56,
                       EqualTolerance=True, OverTolerance=0.1)
    o["Head"] = _dim(doc, page, [(f, [head_top_l, head_top_r])], "DistanceX", "Head", "%.0f", 42, 26,
                     EqualTolerance=False, OverTolerance=0.0, UnderTolerance=-0.05, ArbitraryTolerances=True,
                     FormatSpecOverTolerance="0", FormatSpecUnderTolerance="-0.05")
    o["Basic"] = _dim(doc, page, [(f, [tip_top, centre])], "DistanceX", "Basic", "%.0f", -45, -22,
                      TheoreticalExact=True)
    # 倒角 45°：以端面上的倒角起点为顶点、量倒角线与轴线方向的夹角（两条线直接量会量成外角 135°）
    f.makeCosmeticVertex(V(4 - 20, 3, 0))
    doc.recompute()
    if wait:
        wait(0.3)
    on_axis = _vertex(f, 4 - 20, 3)
    tip_chamfer_end = _vertex(f, 1 - 20, 4)
    o["Chamfer"] = _dim(doc, page, [(f, [tip_chamfer_end, tip_top, on_axis])], "Angle3Pt", "Chamfer", "%.0f",
                        -68, 24, EqualTolerance=True, OverTolerance=0.5)
    o["Shank"] = _dim(doc, page, [(s, [shank_s])], "Diameter", "Shank", "⌀%.0f h7", -26, 26)
    o["HeadDia"] = _dim(doc, page, [(s, [head_s])], "Diameter", "HeadDia", "⌀%.0f", 20, -34)
    gdt.add_datum(f, shank_top, "A")
    gdt.add_datum(f, head_face, "B")
    o["Flat"] = gdt.add_tolerance(f, head_face, "flatness", 0.02, offset=(24.0, -36.0))
    o["Pos"] = gdt.add_tolerance(f, hole, "position", 0.05, diameter=True, modifier="M", datums=("A", "B"),
                                 offset=(-26.0, -34.0))
    sym = doc.addObject("TechDraw::DrawViewSymbol", "Finish")
    sym.Symbol = ('<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="11mm" viewBox="0 0 20 11">'
                  '<path d="M0.5 4.5 L3.5 10 L9 0.6 L19.5 0.6" fill="none" stroke="black" stroke-width="0.35"/>'
                  '<text x="9.5" y="-0.6" font-family="osifont" font-size="3.5">Ra 0.8</text></svg>')
    page.addView(sym)
    sym.X, sym.Y = vx - 12, vy + 4 * k + 7
    sym.Scale = 1.6
    o["Finish"] = sym
    # 树里显示的名字（中英两版）
    zh = L_zh()
    names = {"Length": ("尺寸 40 ±0.1", "Dimension 40 ±0.1"), "Head": ("尺寸 12", "Dimension 12"),
             "Basic": ("理论正确尺寸 10", "Basic dimension 10"), "Chamfer": ("角度 45°", "Angle 45°"),
             "Shank": ("直径 ⌀8 h7", "Diameter ⌀8 h7"), "HeadDia": ("直径 ⌀12", "Diameter ⌀12"),
             "Flat": ("平面度 0.02", "Flatness 0.02"), "Pos": ("位置度 Φ0.05", "Position Φ0.05"),
             "Finish": ("粗糙度 Ra 0.8", "Roughness Ra 0.8")}
    for key, (a, b) in names.items():
        o[key].Label = a if zh else b
    for obj in doc.Objects:
        if obj.TypeId == "TechDraw::DrawViewSymbol" and "WQGeomTol" in obj.PropertiesList and '"datum"' in obj.WQGeomTol:
            letter = obj.WQGeomTol.split('"datum", "')[-1][:1]
            obj.Label = ("基准 " if zh else "Datum ") + letter
    doc.recompute()
    if wait:
        wait(0.8)
    return page, o, views, {"hole": hole}


def L_zh():
    import os
    return os.environ.get("WQ_LANG") != "en"


def add_hole_dim(doc, page, front, hole_edge):
    """改图那一步：给 Ø3 横孔加 ⌀3 +0.1/0。"""
    d = _dim(doc, page, [(front, [hole_edge])], "Diameter", "HoleDia", "⌀%.0f", -86, -22,
                EqualTolerance=False, OverTolerance=0.1, UnderTolerance=0.0, ArbitraryTolerances=True,
                FormatSpecOverTolerance="+0.1", FormatSpecUnderTolerance="0")
    d.Label = "直径 ⌀3" if L_zh() else "Diameter ⌀3"
    return d
