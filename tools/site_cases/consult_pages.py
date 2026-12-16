"""第 195 轮：美国站“工程分析与仿真支持”（/consulting/）与三个内部样板案例页（中英一页切换）。

由 build.py 调用。所有数字只取自 freecad-ai-parts 仓库原文，出处写在每条后面的 src 里、页脚列出（细则第 195 轮附表“数—出处”）。
三维模型：models/<slug>.json，由 step_mesh.py（滤芯）、fea_mesh.py（有限元云图）、fixture_mesh.py（夹具）生成。
"""
from __future__ import annotations

MAIL = "mailto:info@wenquestrobotics.com?subject=Engineering%20analysis%20inquiry"

EXTRA_CSS = """
.showcase-tag { display: inline-block; font: 500 12px/1 var(--mono); letter-spacing: .08em; color: var(--night); background: var(--accent);
  border-radius: 3px; padding: 6px 9px; margin: 0 0 18px; }
.sec-h { font: 600 30px/1.25 var(--serif); margin: 0 0 10px; }
html:not([lang="en"]) .sec-h { font-family: var(--serif-zh); font-weight: 700; }
.grid3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
.grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px; align-items: start; }
.box { background: var(--surface); border: 1px solid var(--line); border-radius: 6px; padding: 22px; min-width: 0; }
.box h3 { margin: 0 0 8px; font: 600 20px/1.3 var(--serif); }
html:not([lang="en"]) .box h3 { font-family: var(--serif-zh); font-weight: 700; }
.box p { margin: 0 0 10px; color: var(--muted); }
.box ul { margin: 0; padding-left: 1.1em; }
.box li { margin: 4px 0; }
.box .more { display: inline-block; margin-top: 12px; font-weight: 500; }
.box img { display: block; width: calc(100% + 44px); margin: -22px -22px 16px; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 6px 6px 0 0; background: #0b1317; }
.results { width: 100%; border-collapse: collapse; font-size: 15px; }
.results th, .results td { text-align: left; padding: 10px 12px 10px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
.results th { font: 500 13px/1.4 var(--body); color: var(--muted); }
.results td.n { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 600; }
.results td small { display: block; color: var(--muted); font-size: 12.5px; margin-top: 2px; }
.shot { margin: 0; }
.shot img { display: block; width: 100%; border: 1px solid var(--line); border-radius: 6px; background: #0b1317; }
.shot figcaption { font-size: 13.5px; color: var(--muted); margin-top: 8px; }
.steps4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 18px; counter-reset: s; }
.steps4 div { border-top: 3px solid var(--accent); padding-top: 12px; }
.steps4 b { display: block; font: 600 18px/1.3 var(--serif); margin-bottom: 4px; }
.steps4 b::before { counter-increment: s; content: counter(s) ". "; color: var(--accent-ink); }
.scope { font-size: 14.5px; color: var(--muted); border-left: 3px solid var(--line); padding: 4px 0 4px 14px; max-width: 52em; }
.cta { background: var(--night); color: var(--night-ink); }
.cta .wrap { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 18px; padding-block: 44px; }
.cta p { margin: 0; font: 500 22px/1.4 var(--serif); max-width: 30em; }
html:not([lang="en"]) .cta p { font-family: var(--serif-zh); }
.legend-bar { position: absolute; right: 14px; top: 14px; width: 12px; height: 46%; border-radius: 3px;
  background: linear-gradient(0deg, #00007f, #0000ff, #00ffff, #7fff7f, #ffff00, #ff0000, #7f0000); }
.legend-lbl { position: absolute; right: 32px; font: 400 12px/1 var(--mono); color: var(--night-muted); }
@media (max-width: 900px) { .grid3, .grid2, .steps4 { grid-template-columns: minmax(0, 1fr); } }
"""

SHOWCASE = ("内部样板 · 不是客户项目", "Internal showcase — not client work")

CASES = [
    {
        "slug": "cabin-filter", "no": "S1", "model": "cabin-filter", "zoom": 0.66,
        "video": ("demo.mp4", "poster.jpg",
                  ("整案演示（2 分 44 秒，中文画面、中英字幕）：规格、滤材换算、CFD 标准题、褶数优化、褶间流场、压降—风量曲线、框架强度、三维模型与爆炸视图、BOM、制造工艺、工程图。原片里的市场分析一节在本页略去。",
                   "Full walk-through (2 min 44 s, Chinese screens with English subtitles): specification, media coefficients, CFD benchmarks, pleat-count optimization, flow between pleats, pressure-drop curve, frame strength, 3D model and exploded view, BOM, manufacturing, drawings. The market-analysis section of the original cut is omitted here.")),
        "name": ("汽车空调滤芯：褶数与压降", "Cabin air filter: pleat count vs. pressure drop"),
        "q": ("三层滤材叠到 1.28 mm，褶打多密压降最低？", "With three media layers stacked to 1.28 mm, how dense should the pleats be?"),
        "lede": ("一片高端座舱滤芯（粗效无纺布 + 椰壳活性炭 + H13 熔喷）：参数化三维模型、多孔介质流体分析、按褶数扫压降。滤材阻力系数只由公开的滤材数据换算，程序里不放任何缺省滤材参数。",
                 "A premium cabin filter (pre-filter nonwoven + coconut-shell activated carbon + H13 melt-blown): a parametric 3D model, porous-media CFD, and a pressure-drop sweep over pleat count. Media resistance is converted only from public media data; the solver ships no default media values."),
        "facts": [(("安装外形", "Envelope"), "244 × 143 × 32", "mm"), (("褶数", "Pleats"), "35", ""),
                  (("滤材面积 / 端面积", "Media / face area"), "8.8", "×"), (("标准题误差", "Benchmark error"), "≤ 0.67", "%")],
        "cap": ("剖切：每一褶三层滤材（浅色粗效、黑色炭层、蓝色 H13）。拖动可转视角。", "Cut-away: three media layers in every pleat (light pre-filter, black carbon, blue H13). Drag to rotate."),
        "challenge": ("座舱滤芯的核心指标是压降—风量曲线：褶越密滤材面积越大、穿过滤材的风速越低；但褶太密，褶沟变窄，通道损失又上来。加了活性炭层后滤材变厚（三层合计 1.28 mm），这个最优点会移动，经验公式给不准。",
                      "The key spec of a cabin filter is its pressure-drop vs. airflow curve. More pleats mean more media area and lower face velocity through the media — but past a point the pleat channels get narrow and channel losses take over. Adding an activated-carbon layer makes the media thicker (1.28 mm for three layers), which moves the optimum in ways rule-of-thumb formulas do not capture."),
        "approach": [
            ("参数化模型", "Parametric model", "框架、三层褶包（各一个实体，圆角折痕）、两端封边胶、褶沟打褶胶线、上游密封条、底边防潮挡水带；外形等于安装尺寸（MANN-FILTER FP 25 015 目录）。改一个数就重出 STEP。",
             "Frame, three-layer pleat pack (one solid per layer, rounded folds), end glue, pleat-spacing beads, upstream seal and a moisture band on the lower edge; the envelope equals the published mounting size (MANN-FILTER FP 25 015 catalog). Change one parameter and the STEP is regenerated."),
            ("多孔介质 CFD", "Porous-media CFD", "滤材用 Darcy-Forchheimer 多孔区（OpenFOAM），阻力系数由滤材数据表的实测点换算；先过标准题再算真件。",
             "Media modeled as Darcy-Forchheimer porous zones (OpenFOAM); resistance coefficients are converted from measured points on media data sheets. Benchmarks first, then the real part."),
            ("逐褶扫描", "Pleat-by-pleat sweep", "二维褶单元按真实厚度建滤材带，扫褶数出压降与最优褶数；设计扫描滤材厚度方向取 10 格，界面误差照实记下（少褶的点最多偏低 2.6 %）。",
             "A 2D pleat cell with the media at its true thickness sweeps pleat count for pressure drop and the optimum; the design sweep uses 10 cells through the media band, and the interface error is recorded as is (small-pleat points read up to 2.6 % low)."),
        ],
        "results": [
            (("单层滤材 / 两层串联，对解析解", "Single layer / two layers in series vs. analytical"), "−0.35 % / −0.42 %", ("门槛 ±2 %", "gate ±2 %")),
            (("风道 + 滤芯等效块，对解析解", "Duct + equivalent filter block vs. analytical"), "+0.27 %", ("门槛 ±2 %", "gate ±2 %")),
            (("宽褶单元，对滤材折算压降", "Wide pleat cell vs. media-only pressure drop"), "+0.67 %", ("门槛 ±2 %", "gate ±2 %")),
            (("界面网格：层内 20 / 40 / 80 个单元", "Interface mesh: 20 / 40 / 80 cells through the layer"), "−3.0 / −1.3 / −0.5 %", ("据此定网格要求", "sets the mesh rule")),
            (("褶数 20 → 35，250 m³/h 时整片压降", "20 → 35 pleats, pressure drop at 250 m³/h"), "380 → 261 Pa", ("单调下降；32–35 褶超出验证过的适用范围（≤ 31 褶），单列标注", "falls monotonically; 32–35 pleats lie beyond the validated range (≤ 31) and are flagged")),
            (("滤材总面积（35 褶）", "Total media area (35 pleats)"), "0.285 m²", ("端面积的 8.8 倍，褶距 6.86 mm", "8.8× the face area, pitch 6.86 mm")),
            (("压降—风量（35 褶，100–350 m³/h）", "Pressure drop vs. airflow (35 pleats, 100–350 m³/h)"), "Δp = 0.862 Q + 7.28×10⁻⁴ Q²", ("Pa，Q 单位 m³/h；线性项占主导，压降主要来自滤材黏性阻力", "Pa with Q in m³/h; the linear term dominates — the drop comes mainly from viscous media resistance")),
            (("H13 熔喷系数核对：第三个公开数据点", "H13 coefficient check against a third published point"), "123 vs 128 Pa", ("差 4 %", "4 % apart")),
            (("框架强度（问渠有限元，最终压差 750 Pa）", "Frame strength (WenQuest FEA, 750 Pa final pressure drop)"), "0.06 MPa · 0.005 mm", ("ABS 屈服 45 MPa；反力平衡、网格质量通过，未做网格收敛研究", "ABS yield 45 MPa; reaction balance and mesh quality pass, no mesh-convergence study")),
        ],
        "open": [
            (("还没对实测", "Not yet checked against measurements"), ("整片压降与公开的汽车滤芯实测数据对标（目标 ≤ 15 %）还没做；H13 层厚度是概念值。", "Whole-filter pressure drop has not yet been compared with published measured data (target ≤ 15 %); the H13 thickness is a concept value.")),
            (("尺寸要以实物为准", "Final dimensions from the real part"), ("最终尺寸由代工厂测绘原厂件后改参数；挡水带高度由淋水试验定。", "Final dimensions come from measuring an OE part; the moisture-band height is set by a water-spray test.")),
        ],
        "deliver": [("设计说明书：设计输入、滤材换算、CFD 方法与验证、褶数优化、压降曲线、框架强度、制造工艺、测试方案", "Design specification: inputs, media coefficients, CFD method and validation, pleat optimization, pressure curve, frame strength, manufacturing, test plan"),
                    ("参数化 STEP 模型（总装 + 7 个零件）与 GB 图框工程图 3 张", "Parametric STEP model (assembly + 7 parts) and three engineering drawings"),
                    ("BOM：7 个零件加工艺材料与包装，每片约 157 g", "BOM: 7 parts plus process materials and packaging, about 157 g per filter"),
                    ("每个滤材参数的公开出处与示意值清单", "Public source for every media value, and a list of placeholder values")],
        "foryou": ("过滤器、风道、散热器、换热片：压降、流量分配、褶 / 翅片数优化。", "Filters, ducts, heat sinks and fins: pressure drop, flow distribution, pleat or fin count optimization."),
        "gallery": [("s3.jpg", ("爆炸视图：密封条、粗效层、打褶胶线、炭层、封边胶、H13 层、框架与防潮挡水带，每个零件是独立实体。", "Exploded view: seal, pre-filter, pleat-spacer beads, carbon layer, end seals, H13 layer, frame with moisture band — every part its own solid.")),
                    ("s2.jpg", ("剖切前的整片滤芯（问渠参数化模型）。", "The whole filter before the cut (WenQuest parametric model)."))],
        "src": ("依据：freecad-ai-parts ADR-0259（多孔介质与风道内流，2026-12-15）、examples/cabin-filter/（参数化模型）、PR #1257；设计说明书与 BOM（2026-12-15，内部文件）。",
                "Source: freecad-ai-parts ADR-0259 (porous media and duct flow, 2026-12-15), examples/cabin-filter/ (parametric model), PR #1257; design specification and BOM (2026-12-15, internal documents)."),
    },
    {
        "slug": "fea-benchmark", "no": "S2", "model": "fea-rj201", "zoom": 0.95, "legend": True,
        "video": ("video.mp4", "s1.jpg", ("一分钟讲清这个样板（AI 配音，字幕烧在画面里）。", "The showcase in one minute (AI voice-over, captions burned in).")),
        "name": ("有限元对标 ANSYS：算对，并说清楚哪里没算准", "FEA benchmarked against ANSYS: right answers, and honest about the rest"),
        "q": ("一根空心轴的应力，什么时候能信、什么时候不该给安全系数？", "When can you trust the stress in a hollow shaft — and when should no safety factor be issued?"),
        "lede": ("问渠有限元（CalculiX 求解）逐行对照 ANSYS Mechanical 的功能做差距表；每个结论都附可信度核查。下面是一根肩关节空心轴的真实运行：最大应力在轴肩尖角处，网格加密时一直在涨，程序判“网格收敛不通过”，不给安全系数，并写明原因和改法。",
                 "WenQuest FEA (CalculiX solver) is tracked row by row against ANSYS Mechanical; every conclusion carries trust checks. Below is a real run on a robot shoulder hollow shaft: peak stress sits at a sharp shoulder corner and keeps rising as the mesh is refined, so the program rules mesh convergence failed, withholds the safety factor, and states why and what to change."),
        "facts": [(("验证题通过", "Verification problems passed"), "68 / 68", ""), (("界面实测单元数", "Elements solved in the UI"), "1.16", "M"),
                  (("材料库（每个数有出处）", "Materials, every value sourced"), "30", ""), (("AI 起草评测错误", "AI drafting errors"), "0 / 195", "")],
        "cap": ("RJ-201 空心轴，峰值扭矩 92.5 N·m，von Mises 应力云图（真实运行）。拖动可转视角。", "RJ-201 hollow shaft at 92.5 N·m peak torque — von Mises stress from a real run. Drag to rotate."),
        "challenge": ("仿真最危险的不是算不出来，而是算出一个看起来合理的错数：约束不足照常出图、尖角应力随网格无限增大、两块没连上也给结论。工程师要的是知道哪个数能信。",
                      "The dangerous failure in simulation is not a crash — it is a plausible-looking wrong number: an under-constrained model that still plots, a sharp-corner stress that grows without bound as the mesh is refined, two bodies that were never connected yet still produce a verdict. Engineers need to know which numbers they can trust."),
        "approach": [
            ("差距表驱动", "Driven by a gap table", "对照 ANSYS Mechanical 列出全部能力，一行标“有”要同时满足：界面能做、结果看得见、对过 VM / NAFEMS / 解析解、在服务器上用安装包实测过。",
             "Every ANSYS Mechanical capability is a row; a row is marked done only when it works from the UI, the result is visible, it matches VM / NAFEMS / analytical solutions, and it was re-run on a server from the release installer."),
            ("每个结论带核查", "Trust checks on every result", "反力平衡、网格质量、三层网格收敛；任何一项判不了就写“未知”，不判“通过”；不通过时不给安全系数，计算书写明原因与改法。",
             "Reaction balance, mesh quality, three-level mesh convergence. Anything that cannot be judged is “unknown”, never “pass”; on failure no safety factor is issued and the report states the cause and the fix."),
            ("AI 起草，人确认", "AI drafts, engineer confirms", "一句话描述工况，AI 起草支承、载荷、材料；程序逐项核对引用原话、数值和方向，拿不准就追问；写错的项带理由让 AI 改一次。",
             "Describe the load case in one sentence; the AI drafts supports, loads and material; code checks every item against the original wording, values and directions, asks when unsure, and sends wrong items back once with reasons."),
        ],
        "results": [
            (("验证手册：对解析解 / ANSYS VM 题", "Verification manual vs. analytical / ANSYS VM problems"), "68 / 68", ("2026-12-11，CalculiX 2.21，92 个比对项全过", "2026-12-11, CalculiX 2.21, all 92 compared quantities pass")),
            (("百万单元：界面里线性静力", "Million-element linear static, from the UI"), "1.16 M · 1242 s", ("算前估计 1315 s；内存 6.0 GB", "pre-run estimate 1315 s; 6.0 GB memory")),
            (("连接单元：接地轴承挠度 / 轴承力", "Connector elements: grounded bearing deflection / force"), "+0.3 % / +0.02 %", ("对解析解，服务器界面中英实测", "vs. analytical, server UI tests in both languages")),
            (("RJ-201 空心轴：最大 von Mises", "RJ-201 shaft: peak von Mises"), "30.0 MPa", ("节点值；云图色标为表面插值（上限 28.8 MPa）。网格收敛（最大应力）不通过、最大位移通过 → 不给安全系数", "nodal value; the plot scale uses surface-interpolated values (top 28.8 MPa). Convergence fails for peak stress, passes for displacement → no safety factor")),
            (("AI 起草：77 段原话、195 项", "AI drafting: 77 statements, 195 items"), "0 errors", ("Claude 与 DeepSeek 都是 0 错；没见过的 15 段 35 项上界 8.2 %（2026-12-16 内部评测）", "0 errors with both Claude and DeepSeek; on 15 unseen statements (35 items) the upper bound is 8.2 % (internal evaluation, 2026-12-16)")),
        ],
        "open": [
            (("还在补的", "Still being closed"), ("差距表里大部分求解能力仍标“半”：缺界面验证或规模（非线性百万单元、复合材料、橡胶等）。我们照实标，不往上凑。", "Most solver rows in the gap table are still marked partial — missing UI verification or scale (nonlinear at a million elements, composites, rubber). We mark them as they are.")),
            (("这根轴怎么改", "What the shaft needs"), ("轴肩补上过渡圆角后重算；若确为尖角，评定时避开奇异点或改用名义应力法，由工程师判断。", "Add the shoulder fillet and re-run; if the corner really is sharp, assess away from the singularity or use the nominal-stress method, at the engineer's judgement.")),
        ],
        "deliver": [("计算书（Word / PDF），每个数能追到结果文件", "Calculation report (Word / PDF), every number traceable to the result file"),
                    ("可信度核查表：每项结论、原因、改法", "Trust-check table: verdict, cause and fix for each item"),
                    ("模型与算例文件，可复算", "Model and study files you can re-run"), ("复核会一次", "One review meeting")],
        "foryou": ("结构静力、模态、屈曲、接触与连接、热：机器人零件、支架、轴、壳体。", "Static, modal, buckling, contact and connectors, thermal: robot parts, brackets, shafts, housings."),
        "gallery": [("s2.jpg", ("服务器上用发布版安装包实测：接触压力云图（问渠 CAD 英文界面）。", "Re-run on a server from the release installer: contact pressure (WenQuest CAD, English UI).")),
                    ("s3.jpg", ("一句话起草算例：AI 追问固定的是哪个面、扭矩朝哪个方向。", "Drafting a study from one sentence: the AI asks which face is fixed and which way the torque turns."))],
        "src": ("依据：freecad-ai-parts docs/wenquest-fea/对标-ANSYS.md、docs/verification/verification.json（2026-12-11）、tests/fixtures/fea-report/rj201-torque、细则-F9b 第八节（2026-12-16）。",
                "Source: freecad-ai-parts docs/wenquest-fea/对标-ANSYS.md (gap table), docs/verification/verification.json (2026-12-11), tests/fixtures/fea-report/rj201-torque, F9b acceptance (2026-12-16)."),
    },
    {
        "slug": "fixture-housing", "no": "S3", "model": "fixture-housing", "zoom": 0.64,
        "video": ("video.mp4", "s1.jpg", ("一分钟讲清这个样板（AI 配音，字幕烧在画面里）。", "The showcase in one minute (AI voice-over, captions burned in).")),
        "name": ("缝纫机机壳夹具：拼得出，也算得出哪里不够", "Sewing-machine housing fixture: assembled, and honest about what falls short"),
        "q": ("只用目录里的标准件，机壳第一道工序能不能夹住、夹得准？", "Using only catalog modular elements, can the housing's first operation be held — and held accurately?"),
        "lede": ("机壳下件工序 10（铣底面 A、钻铰工艺孔）。程序从零件模型出发选定位点、在孔系底板上拼组合夹具、算夹紧力和装夹变形，六项可行性逐项给结论。这套用公开目录真实件拼出来了，但算下来夹不住、变形超差——结论照实写，并反算出要改多少。",
                 "Lower housing, operation 10 (mill base face A, drill and ream tooling holes). From the part model the program picks locating points, assembles a modular fixture on a grid base plate, computes clamping and fixture-induced deformation, and rules on six feasibility checks. Real catalog elements assemble — but the numbers say it will not hold and will distort. The verdict says so, and back-calculates how much must change."),
        "facts": [(("目录真实件", "Catalog elements"), "10", ""), (("定位", "Locating"), "6 / 6", "DOF"),
                  (("夹紧力要放大", "Clamping force needed"), "3.98", "×"), (("装夹误差 / 公差", "Setup error / tolerance"), "0.78 / 0.05", "mm")],
        "cap": ("孔系底板上的组合夹具（元件按程序查干涉用的包络画）与机壳下件。拖动可转视角。", "Modular fixture on a grid base plate (elements drawn as the envelopes used for interference checks) with the lower housing. Drag to rotate."),
        "challenge": ("组合夹具靠老师傅的经验拼：定位够不够、夹紧力多大、切削时会不会松、夹紧会不会把薄壁件压变形，往往要到试切才知道。",
                      "Modular fixtures are usually assembled from experience. Whether the locating is complete, how much clamping force is needed, whether the part slips under cutting load, and whether clamping distorts a thin-walled part are often discovered only at the first cut."),
        "approach": [
            ("定位与拼装", "Locating and assembly", "按 3-2-1 选点并检查约束旋量，确认 6 个点约束全部 6 个自由度；在孔系底板上用目录件（诺瑞勒支承钉、可调挡块）拼装，逐件查干涉。",
             "Locating points by 3-2-1 with a constraint-wrench check that 6 points fix all 6 DOF; elements from a public catalog (norelem rest pads, adjustable stops) are placed on the grid plate with a per-part interference check."),
            ("夹得住", "Will it hold?", "切削力按 Kienzle 公式、安全系数按夹具手册，逐个工况求零件能承受的载荷倍数 s*，与要求比。",
             "Cutting forces by the Kienzle model, safety factors from a fixture handbook; for each load case the program finds the load multiple s* the setup can resist and compares it with the requirement."),
            ("变形可接受", "Is the distortion acceptable?", "把接触点、夹紧点和最不利切削力换回零件坐标，有限元先夹紧后切削，算回弹和让刀，与加工面公差比。",
             "Contacts, clamp points and the worst cutting load are mapped back onto the part; FEA applies clamping then cutting and computes springback and tool deflection against the machined-face tolerance."),
        ],
        "results": [
            (("拼装：底板 + 3 个支承钉 + 6 个可调挡块", "Assembly: base plate + 3 rest pads + 6 adjustable stops"), "10 parts", ("全部是诺瑞勒公开目录件；6 个点约束全部 6 个自由度", "all from the public norelem catalog; 6 points fix all 6 DOF")),
            (("夹得住：最不利铣削工况", "Holding: worst milling load case"), "0.988× vs 3.93×", ("不通过 → 夹紧力要放大到 3.98 倍", "fails → clamping force must rise 3.98×")),
            (("变形：底面 A 回弹 + 让刀", "Distortion: face A springback + tool deflection"), "0.688 + 0.089 mm", ("合计 0.777 mm，平面度公差 0.05 mm → 不通过", "0.777 mm total vs. 0.05 mm flatness → fails")),
            (("六套元件库都拼得出", "All six element libraries assemble"), "6 / 6", ("同一工序，按库存现有 / 补同型号 / 要买 / 要做分别出清单", "same operation; each BOM split into in-stock / same type / buy / make")),
            (("上件工序 20：选走刀方向", "Upper housing op 20: choosing the cutting direction"), "s* 1.15 → 3.45", ("8 个方向里按 s* 选；要求 3.02，有条件通过（单向、照这个方向走刀）", "chosen among 8 directions; requirement 3.02, conditional pass (one-way, cut in this direction)")),
        ],
        "open": [
            (("哪些数是示意值", "Which numbers are placeholders"), ("顶丝拧紧力矩、径向 / 轴向切削力比等没有出处的数，方案书里逐条标“示意值”，补上真实数据重跑才是正式结论。", "Values without a source — set-screw torque, radial / axial cutting force ratios — are each labelled as placeholders in the fixture report; the verdict becomes final only after re-running with real data.")),
            (("根因", "Root cause"), ("三个顶丝侧压把底面支承抬起：夹不住与变形超差是同一个原因，改侧压布置比单纯加力更有效。", "The three side-push screws lift the base supports: the holding failure and the distortion share one cause, so changing the side-clamp layout helps more than adding force.")),
        ],
        "deliver": [("夹具方案书：拼装步骤、元件清单（库存 / 补 / 买 / 做）", "Fixture report: assembly steps, BOM (in stock / same type / buy / make)"),
                    ("六项可行性结论，每项原因与改法", "Six feasibility verdicts, each with cause and fix"),
                    ("夹紧力计算与装夹变形有限元", "Clamping calculation and fixture-deformation FEA"), ("三维装配模型", "3D assembly model")],
        "foryou": ("工装夹具方案与校核、定位误差、夹紧力、薄壁件装夹变形、走刀方向。", "Fixture design and verification, locating error, clamping force, thin-wall distortion, cutting direction."),
        "gallery": [("s2.jpg", ("另一个角度：侧面可调挡块（蓝色为压紧，灰色为支承与定位）。", "Another angle: side adjustable stops (blue clamp, grey support and locating)."))],
        "src": ("依据：freecad-ai-parts examples/fixtures/m1/wqls_l_op10_result.md（公开库 real 一节）、ADR-0164、ADR-0218 S6–S12、ADR-0260。",
                "Source: freecad-ai-parts examples/fixtures/m1/wqls_l_op10_result.md (“real” library section), ADR-0164, ADR-0218 S6–S12, ADR-0260."),
    },
]


def _boxes(items, bi):
    return "".join(f'<div class="box"><h3>{bi((zh_h, en_h))}</h3><p>{bi((zh, en))}</p></div>' for zh_h, en_h, zh, en in items)


def case_page(c, head, topbar, bi, script):
    facts = "".join(f'<div><dt>{bi(lbl)}</dt><dd>{v}<small>{u}</small></dd></div>' for lbl, v, u in c["facts"])
    rows = "".join(f'<tr><td>{bi(lbl)}</td><td class="n">{v}</td><td>{bi(note)}</td></tr>' for lbl, v, note in c["results"])
    opens = "".join(f"<div><h4>{bi(h)}</h4><p>{bi(t)}</p></div>" for h, t in c["open"])
    deliver = "".join(f"<li>{bi(d)}</li>" for d in c["deliver"])
    gallery = "".join(f'<figure class="shot"><img src="/media/cases/{c["slug"]}/{f}" alt="" loading="lazy"><figcaption>{bi(cap)}</figcaption></figure>'
                      for f, cap in c["gallery"])
    legend = ""
    if c.get("legend"):
        legend = ('<div class="legend-bar"></div><span class="legend-lbl" id="lgHi" style="top:14px"></span>'
                  '<span class="legend-lbl" id="lgLo" style="top:calc(46% + 2px)"></span>')
    crumb = (f'<a href="/consulting/">{bi(("工程分析与仿真支持", "Engineering analysis support"))}</a> › {bi(c["name"])}')
    video_sec = ""
    if c.get("video"):
        v, poster, cap = c["video"]
        video_sec = (f'<section style="padding-bottom:0"><div class="wrap"><figure class="shot">'
                     f'<video controls preload="none" playsinline poster="/media/cases/{c["slug"]}/{poster}" style="width:100%;aspect-ratio:16/9;background:#0b1317;border-radius:6px">'
                     f'<source src="/media/cases/{c["slug"]}/{v}" type="video/mp4"></video><figcaption>{bi(cap)}</figcaption></figure></div></section>\n')
    return f"""{head(c['name'][0], c['name'][1], '', False)}<style>{EXTRA_CSS}</style>
{topbar(crumb, False)}
<div class="hero"><div class="wrap">
  <div>
    <span class="showcase-tag">{bi(SHOWCASE)}</span>
    <p class="eyebrow">{bi(("案例 " + c["no"], "Showcase " + c["no"]))}</p>
    <h1>{bi(c["name"])}</h1>
    <p class="lede">{bi(c["lede"])}</p>
    <dl class="facts">{facts}</dl>
  </div>
  <div class="viewer"><canvas id="r3d" aria-label="3D model"></canvas>{legend}<div class="cap">{bi(c["cap"])}</div></div>
</div></div>
{video_sec}<section><div class="wrap grid2">
  <div><h2 class="sec-h">{bi(("问题", "The challenge"))}</h2><p>{bi(c["challenge"])}</p></div>
  <div><h2 class="sec-h">{bi(("交付了什么", "What was delivered"))}</h2><div class="box"><ul>{deliver}</ul></div></div>
</div></section>
<section style="padding-top:0"><div class="wrap">
  <h2 class="sec-h">{bi(("做法", "Approach"))}</h2>
  <div class="grid3">{_boxes(c["approach"], bi)}</div>
</div></section>
<section style="padding-top:0"><div class="wrap">
  <h2 class="sec-h">{bi(("结果（真实数字）", "Results (real numbers)"))}</h2>
  <div class="tbl"><table class="results"><thead><tr><th>{bi(("项", "Item"))}</th><th>{bi(("数", "Value"))}</th><th>{bi(("说明", "Notes"))}</th></tr></thead><tbody>{rows}</tbody></table></div>
</div></section>
<section style="padding-top:0"><div class="wrap grid2">{gallery}</div></section>
<section style="padding-top:0"><div class="wrap">
  <h2 class="sec-h">{bi(("照实写：还没做完的", "Stated plainly: what is still open"))}</h2>
  <div class="open">{opens}</div>
</div></section>
<div class="cta"><div class="wrap">
  <p>{bi(("我们可以替您做：", "What we can do for you: "))}{bi(c["foryou"])}</p>
  <div class="btns"><a class="btn pri" href="{MAIL}">{bi(("约 30 分钟免费沟通", "Book a free 30-minute call"))}</a><a class="btn sec" href="/consulting/">{bi(("服务与流程", "Services and process"))}</a></div>
</div></div>
<footer><div class="wrap">{bi(c["src"])} {bi(("本页是问渠的内部样板，不是客户项目。", "This page is a WenQuest internal showcase, not client work."))}</div></footer>
<script>
{script.split("/*LANG-END*/")[0]}
</script>
<script src="/cases/three.min.js"></script><script src="/cases/robot3d.js"></script>
<script>(function(){{var cv=document.getElementById("r3d");WQRobot3D(cv,"/cases/models/{c['model']}.json",{{zoom:{c['zoom']}}});
{"fetch('/cases/models/" + c['model'] + ".json').then(function(r){return r.json()}).then(function(d){document.getElementById('lgHi').textContent=d.vm_max_mpa.toFixed(1)+' MPa';document.getElementById('lgLo').textContent=d.vm_min_mpa.toFixed(1)+' MPa';});" if c.get("legend") else ""}}})();</script>
<script src="/assist.js" defer></script>
</body>
</html>
"""


SERVICES = [
    ("fea-benchmark", ("结构与热分析（FEA）", "Structural and thermal analysis (FEA)"),
     ("静力、模态、屈曲、接触与连接、热。计算书里每个数都能追到结果文件；每个结论附可信度核查，判不了就写“未知”和原因。",
      "Static, modal, buckling, contact and connectors, thermal. Every number in the report traces to the result file; every verdict carries trust checks, and anything that cannot be judged is reported as unknown, with the reason."),
     ("看案例：有限元对标 ANSYS", "Case: FEA benchmarked against ANSYS")),
    ("cabin-filter", ("流体分析（CFD）", "Flow analysis (CFD)"),
     ("过滤器压降—风量、褶数 / 翅片数优化、风道与流量分配。多孔介质参数只由您的滤材数据换算，不用缺省值。",
      "Filter pressure drop vs. airflow, pleat or fin count optimization, ducts and flow distribution. Porous-media parameters come only from your media data — no defaults."),
     ("看案例：汽车空调滤芯", "Case: cabin air filter")),
    ("fixture-housing", ("夹具与加工工艺", "Fixtures and machining process"),
     ("组合夹具方案、定位误差、夹紧力、装夹变形有限元、走刀方向。元件清单分库存、补件、要买、要做。",
      "Modular fixture design, locating error, clamping force, fixture-deformation FEA, cutting direction. The element list is split into in-stock, same type, buy and make."),
     ("看案例：缝纫机机壳夹具", "Case: sewing-machine housing fixture")),
]


def consulting_page(head, topbar, bi, script):
    cards = "".join(f'''<div class="box"><img src="/media/cases/{slug}/s1.jpg" alt="" loading="lazy"><h3>{bi(name)}</h3><p>{bi(txt)}</p>
<a class="more" href="/cases/{slug}.html">{bi(link)} →</a></div>''' for slug, name, txt, link in SERVICES)
    how = _boxes([
        ("每个数可追溯", "Every number traceable", "计算书里的每个数都记着来自哪个结果文件、哪一项；复算得到同一个指纹。",
         "Each number in the report records which result file and field it came from; re-running reproduces the same fingerprint."),
        ("判不了就说判不了", "Unknown means unknown", "网格不收敛、数据缺失时结论是“未知”或“不通过”，并写原因和改法；不给一个看起来合理的数。",
         "When the mesh does not converge or data are missing, the verdict is unknown or fail, with the cause and the fix — never a plausible-looking number."),
        ("AI 起草，工程师确认", "AI drafts, engineers confirm", "AI 把需求起草成算例、把结果解释成文字；程序逐项核对，拿不准就追问；最后由工程师确认。",
         "AI drafts the study from your requirements and explains the results in words; code checks every item and asks when unsure; an engineer confirms."),
        ("标准题先过", "Benchmarks first", "求解器先对解析解、ANSYS VM、NAFEMS 题，差多少写清楚，再算您的零件。",
         "The solver is checked against analytical, ANSYS VM and NAFEMS problems — with the error stated — before it touches your part."),
    ], bi)
    steps = "".join(f"<div><b>{bi(t)}</b>{bi(d)}</div>" for t, d in [
        (("免费沟通 30 分钟", "Free 30-minute call"), ("说说零件、工况和您要回答的问题。", "Tell us about the part, the load case and the question you need answered.")),
        (("书面范围与固定报价", "Written scope and fixed quote"), ("写清算什么、交付什么、几天交，按项目报价。", "What will be analyzed, what is delivered and when — quoted per project.")),
        (("分析与交付", "Analysis and delivery"), ("计算书、可信度核查表、模型与算例文件。", "Calculation report, trust-check table, model and study files.")),
        (("复核会", "Review meeting"), ("和您的工程师一起过一遍结论与改法。", "Walk through the verdicts and fixes with your engineer.")),
    ])
    crumb = bi(("工程分析与仿真支持", "Engineering analysis support"))
    return f"""{head("工程分析与仿真支持", "Engineering Analysis & Simulation Support", '', False)}<style>{EXTRA_CSS}</style>
{topbar(crumb, False)}
<div class="hero short"><div class="wrap one">
  <p class="eyebrow">{bi(("工程分析与仿真支持", "Engineering Analysis & Simulation Support"))}</p>
  <h1>{bi(("有限元、流体与夹具分析：每个数能追溯，判不了就说判不了", "FEA, CFD and fixture analysis — every number traceable, and unknown when it is unknown"))}</h1>
  <p class="lede">{bi(("我们用自己开发的 AI 原生工程软件（问渠 CAD、有限元、流体、夹具）为制造企业做分析。AI 负责起草和解释，确定性程序负责核对，工程师确认结论。",
  "We analyze parts for manufacturers with our own AI-native engineering software — WenQuest CAD, FEA, CFD and fixture design. AI drafts and explains, deterministic code checks, engineers confirm."))}</p>
  <div class="btns" style="margin-top:26px"><a class="btn pri" href="{MAIL}">{bi(("约 30 分钟免费沟通", "Book a free 30-minute call"))}</a><a class="btn sec" href="#services">{bi(("看服务与案例", "Services and cases"))}</a></div>
</div></div>
<section id="services"><div class="wrap">
  <h2 class="sec-h">{bi(("三类服务，各配一个样板案例", "Three services, each with a showcase"))}</h2>
  <p class="sub">{bi(("案例都是问渠的内部样板，不是客户项目；数字全部来自真实运行。", "The cases are WenQuest internal showcases, not client work; every number comes from a real run."))}</p>
  <div class="grid3">{cards}</div>
</div></section>
<section style="padding-top:0"><div class="wrap">
  <h2 class="sec-h">{bi(("AI 原生的做法", "How AI-native analysis works here"))}</h2>
  <div class="grid2" style="grid-template-columns:repeat(2,minmax(0,1fr))">{how}</div>
</div></section>
<section style="padding-top:0"><div class="wrap">
  <h2 class="sec-h">{bi(("合作流程", "How we work"))}</h2>
  <div class="steps4">{steps}</div>
</div></section>
<section style="padding-top:0"><div class="wrap">
  <p class="scope">{bi(("服务范围：问渠提供工程分析与仿真支持，交付物是分析报告与模型，供贵方注册工程师审核采用。问渠不出具盖章的工程文件，也不担任项目的签字工程师。",
  "Scope: WenQuest provides engineering analysis and simulation support. Deliverables are analysis reports and models for review and adoption by your licensed engineer. WenQuest does not provide sealed engineering documents and does not act as the engineer of record."))}</p>
</div></section>
<div class="cta"><div class="wrap">
  <p>{bi(("说说您最头疼的那个零件。", "Tell us about the part that keeps you up at night."))}</p>
  <div class="btns"><a class="btn pri" href="{MAIL}">info@wenquestrobotics.com</a></div>
</div></div>
<footer><div class="wrap">{bi(("案例数字出处见各案例页页脚。", "Sources for every case number are listed at the foot of each case page."))}</div></footer>
<script>
{script.split("/*LANG-END*/")[0]}
</script>
<script src="/assist.js" defer></script>
</body>
</html>
"""


def index_cards(bi):
    out = []
    for c in CASES:
        out.append(f"""<a class="card" href="{c['slug']}.html"><span class="thumb"><img src="/media/cases/{c['slug']}/s1.jpg" alt="" loading="lazy"></span>
  <span class="mono">{bi(("分析样板 " + c["no"], "Analysis showcase " + c["no"]))}</span>
  <b>{bi(c["name"])}</b>
  <span class="q">{bi(c["q"])}</span>
</a>""")
    return "".join(out)
