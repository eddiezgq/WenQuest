// M13-5 电控箱热与流体（综合性，第 207 轮新写；与微电子交叉：功率器件的损耗 = 功率 × (1 − 效率)）。电控箱散热方案的计算流程（按常用的箱体散热工程算法，系数为示例值）：
// ① 箱内损耗 P：伺服驱动器 4 台 × 3 kW、效率 97%；24 V 电源 2 台 × 240 W 输出、效率 90%（损耗 = 输出 × (1/η − 1)）；PLC 与 I/O 45 W；接触器、断路器等 30 W。
// ② 箱壁自然散热 Qs = k·A·ΔT，钢板 k = 5.5 W/(m²·K)；落地独立安装 A = 1.8·H·(W + D) + 1.4·W·D（m²）。箱体 600 × 1800 × 500 mm（宽 × 高 × 深）。
// ③ 不够就装风扇：所需风量 V = f·(P − Qs)/ΔT，f = 3.1 m³·K/(W·h)（海拔 0～100 m）。
// ④ 风扇工作点 = 风扇曲线 Δp = p₀[1 − (V/V_max)²] 与系统阻力（过滤网 + 百叶）Δp = c·V² 的交点，c = 40/300² Pa/(m³/h)²。风扇 A：40 Pa、120 m³/h；B：60 Pa、230 m³/h；C：80 Pa、400 m³/h。
// ⑤ 环境比允许箱内温度还高时风扇没用，要装空调：制冷量 Qk = P + k·A·(Ta − Ti)。
// 机器人：焊装车间的机器人控制柜 800 × 1200 × 600 mm，损耗 650 W，夏天环境 42 °C，柜内不超过 40 °C。生活：封闭电视柜里机顶盒、路由器、NAS 共 40 W，柜体有效散热面积 1.5 m²，木板 k ≈ 3 W/(m²·K)。
const K_M135 = 5.5, F_M135 = 3.1, CAB_M135 = { W: 0.6, H: 1.8, D: 0.5 }, TI_M135 = 40;
const area_M135 = (c) => 1.8 * c.H * (c.W + c.D) + 1.4 * c.W * c.D;
const PARTS_M135 = [
  { n: ["伺服驱动器 4 台 × 3 kW，η = 97%", "4 servo drives × 3 kW, η = 97%"], P: 4 * 3000 * 0.03 },
  { n: ["24 V 电源 2 台 × 240 W，η = 90%", "2 × 240 W 24 V supplies, η = 90%"], P: 2 * 240 * (1 / 0.9 - 1) },
  { n: ["PLC 与 I/O", "PLC and I/O"], P: 45 },
  { n: ["接触器、断路器等", "Contactors, breakers etc."], P: 30 },
];
const PTOT_M135 = PARTS_M135.reduce((a, x) => a + x.P, 0);
const Qs_M135 = (Ta) => K_M135 * area_M135(CAB_M135) * (TI_M135 - Ta);
const Vreq_M135 = (Ta) => F_M135 * (PTOT_M135 - Qs_M135(Ta)) / (TI_M135 - Ta);
const FANS_M135 = [{ n: "A", p0: 40, Vm: 120 }, { n: "B", p0: 60, Vm: 230 }, { n: "C", p0: 80, Vm: 400 }], CS_M135 = 40 / 300 ** 2;
const op_M135 = (f) => { const V = Math.sqrt(f.p0 / (f.p0 / f.Vm ** 2 + CS_M135)); return { V, dp: CS_M135 * V * V }; };
const FANOK_M135 = (Ta) => FANS_M135.findIndex((f) => op_M135(f).V >= Vreq_M135(Ta));
const RC_M135 = { W: 0.8, H: 1.2, D: 0.6, P: 650, Ta: 42 };
const QK_M135 = RC_M135.P + K_M135 * area_M135(RC_M135) * (RC_M135.Ta - TI_M135);
const TV_M135 = 40 / (3 * 1.5);
const Ti_M135 = (Ta, fan) => { const A = area_M135(CAB_M135), V = fan >= 0 ? op_M135(FANS_M135[fan]).V : 0; return Ta + PTOT_M135 / (K_M135 * A + V / F_M135); };   // 稳态箱内温度

WQ.lab({
  title: ["M13-5 电控箱热与流体", "M13-5 Electrical cabinet: heat and airflow"],
  goal: ["做一份电控箱散热方案：由元件效率算箱内损耗，算箱壁自然散热，不够时求所需风量，用风扇曲线和系统阻力曲线找工作点选风扇；高温车间的机器人控制柜改用空调并算制冷量；估算电视柜里的温升。",
         "Make a cooling plan for an electrical cabinet: compute the internal loss from component efficiencies, the natural loss through the walls, the airflow needed when that is not enough, and pick a fan from the intersection of fan and system curves; for a robot controller in a hot shop, switch to an air conditioner and size it; estimate the rise inside a TV cabinet."],
  scenes: [
    { id: "bench", name: ["电控箱散热方案", "Cabinet cooling plan"], hide: ["qk", "tv"],
      problem: { title: ["实验台：箱门一关，驱动器就报过热", "Test rig: close the door and the drives trip on overtemperature"],
                 text: ["落地电控箱 600 × 1800 × 500 mm，装 4 台 3 kW 伺服驱动器、2 台 24 V 电源、PLC 等。车间 35 °C，箱内不得超过 40 °C。先算损耗，再看自然散热够不够，不够就算风量、选风扇。", "A free-standing cabinet 600 × 1800 × 500 mm holds four 3 kW servo drives, two 24 V supplies, a PLC and so on. The shop is at 35 °C and the inside must stay at or below 40 °C. Compute the loss, see whether natural cooling suffices, and if not, find the airflow and choose a fan."] } },
    { id: "robot", robot: true, name: ["高温车间机器人控制柜", "Robot controller in a hot shop"], hide: ["Ta", "fan", "pin", "vin", "tv"],
      problem: { title: ["机器人问题：夏天焊装车间 42 °C，控制柜里也 40 多度", "Robot problem: the body shop is 42 °C in summer, and so is the controller"],
                 text: ["机器人控制柜 800 × 1200 × 600 mm（落地），损耗 650 W，车间夏天 42 °C，柜内要不超过 40 °C。环境比柜内还热，风扇只会把热风吹进来，要装空调。制冷量至少多少 W？", "The robot controller cabinet, 800 × 1200 × 600 mm free-standing, dissipates 650 W; the shop reaches 42 °C and the inside must stay at or below 40 °C. With hotter air outside, a fan would only blow heat in, so an air conditioner is needed. What cooling capacity at least, in W?"] } },
    { id: "life", name: ["电视柜", "TV cabinet"], hide: ["Ta", "fan", "pin", "vin", "qk"],
      problem: { title: ["生活中的例子：电视柜里的路由器老掉线", "Everyday example: the router in the TV cabinet keeps dropping out"],
                 text: ["关着门的电视柜里有机顶盒、路由器、NAS，共 40 W。柜体有效散热面积约 1.5 m²，木板 k ≈ 3 W/(m²·K)。柜内比房间高多少度？", "A closed TV cabinet holds a set-top box, router and NAS, 40 W in all. Its effective area is about 1.5 m², wood k ≈ 3 W/(m²·K). How much warmer is it inside than the room?"] } },
  ],
  params: [
    { id: "Ta", name: ["车间温度", "Shop temperature"], min: 20, max: 38, step: 1, value: 35, unit: "°C", digits: 0 },
    { id: "fan", name: ["风扇：0 不装 / 1 A / 2 B / 3 C", "Fan: 0 none / 1 A / 2 B / 3 C"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的箱内总损耗", "Your total loss"], min: 0, max: 1500, step: 0.1, value: 0, unit: "W", digits: 1 },
    { id: "vin", name: ["你算出的所需风量", "Your required airflow"], min: 0, max: 600, step: 0.1, value: 0, unit: "m³/h", digits: 1 },
    { id: "qk", name: ["你算出的制冷量", "Your cooling capacity"], min: 0, max: 2000, step: 1, value: 0, unit: "W", digits: 0 },
    { id: "tv", name: ["你算出的温升", "Your temperature rise"], min: 0, max: 40, step: 0.1, value: 0, unit: "K", digits: 1 },
  ],
  buttons: [{ id: "psub", name: ["提交损耗", "Submit loss"], primary: true }, { id: "vsub", name: ["提交风量", "Submit airflow"] }, { id: "fsub", name: ["选定这台风扇", "Choose this fan"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "P", text: ["电控箱：按元件清单算箱内总损耗，提交（差 2% 以内）。电源的损耗为什么不是 240 × 10%？", "Cabinet: compute the total loss from the parts list and submit (within 2%). Why is a supply's loss not 240 × 10%?"],
      demo: { scene: "bench", set: { pin: +PTOT_M135.toFixed(1) }, press: ["psub"], wait: 1 } },
    { id: "V", text: ["电控箱：车间 35 °C，算箱壁自然散热，再算所需风量，提交（差 3% 以内）。", "Cabinet: at 35 °C compute the natural loss through the walls, then the airflow needed, and submit (within 3%)."],
      demo: { scene: "bench", set: { Ta: 35, vin: +Vreq_M135(35).toFixed(1) }, press: ["vsub"], wait: 1 } },
    { id: "fan", text: ["电控箱：看风扇曲线和系统阻力曲线的交点，选工作点风量够用的最小风扇，按“选定”。", "Cabinet: read where each fan curve meets the system curve and choose the smallest fan whose operating flow is enough; press Choose."],
      demo: { scene: "bench", set: { Ta: 35, fan: FANOK_M135(35) + 1 }, press: ["fsub"], wait: 1 } },
    { id: "ac", robot: true, text: ["机器人控制柜：算空调制冷量，提交（不小于它，且大不超过 3%）。", "Robot controller: compute the cooling capacity and submit (not below it, at most 3% above)."],
      demo: { scene: "robot", set: { qk: Math.ceil(QK_M135) }, press: ["sub"], wait: 1 } },
    { id: "tv", text: ["电视柜：算柜内温升，提交（差 3% 以内）。", "TV cabinet: compute the rise inside and submit (within 3%)."],
      demo: { scene: "life", set: { tv: +TV_M135.toFixed(1) }, press: ["sub"], wait: 1 } },
  ],
  think: ["风扇该装在下面吹进还是上面抽出？过滤网脏了工作点怎么移？驱动器效率从 97% 提到 98%，风扇还要那么大吗？", "Should the fan blow in at the bottom or draw out at the top? How does the operating point move when the filter clogs? If drive efficiency rose from 97% to 98%, would the fan still need to be as big?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "psub" && sc === "bench") { if (Math.abs(p.pin / PTOT_M135 - 1) <= 0.02) { api.done("P"); s.msg = api.T(`对了：${PTOT_M135.toFixed(1)} W（驱动器 ${PARTS_M135[0].P} W 占大头）。`, `Correct: ${PTOT_M135.toFixed(1)} W (the drives' ${PARTS_M135[0].P} W dominate).`); } else s.msg = api.T("不对：驱动器损耗 = 功率 × (1 − η)；电源损耗 = 输出 × (1/η − 1)。", "Not right: drive loss = power × (1 − η); supply loss = output × (1/η − 1)."); }
    if (id === "vsub" && sc === "bench") { if (p.Ta !== 35) { s.msg = api.T("先把车间温度设为 35 °C。", "Set the shop to 35 °C first."); return; } const v = Vreq_M135(35); if (Math.abs(p.vin / v - 1) <= 0.03) { api.done("V"); s.msg = api.T(`对了：A = ${area_M135(CAB_M135).toFixed(3)} m²，Qs = ${Qs_M135(35).toFixed(1)} W，V = ${v.toFixed(1)} m³/h。`, `Correct: A = ${area_M135(CAB_M135).toFixed(3)} m², Qs = ${Qs_M135(35).toFixed(1)} W, V = ${v.toFixed(1)} m³/h.`); } else s.msg = api.T("不对：先算 A 和 Qs = kAΔT，V = 3.1(P − Qs)/ΔT。", "Not right: find A and Qs = kAΔT first; V = 3.1(P − Qs)/ΔT."); }
    if (id === "fsub" && sc === "bench") { if (p.Ta !== 35) { s.msg = api.T("先把车间温度设为 35 °C。", "Set the shop to 35 °C first."); return; } const ok = FANOK_M135(35); if (p.fan - 1 === ok) { const o = op_M135(FANS_M135[ok]); api.done("fan"); s.msg = api.T(`对了：风扇 ${FANS_M135[ok].n}，工作点 ${o.V.toFixed(0)} m³/h、${o.dp.toFixed(0)} Pa，箱内稳态约 ${Ti_M135(35, ok).toFixed(1)} °C。`, `Correct: fan ${FANS_M135[ok].n}, operating at ${o.V.toFixed(0)} m³/h and ${o.dp.toFixed(0)} Pa; inside settles at about ${Ti_M135(35, ok).toFixed(1)} °C.`); }
      else s.msg = p.fan === 0 || p.fan - 1 < ok ? api.T(`风量不够，箱内会到 ${Ti_M135(35, p.fan - 1).toFixed(1)} °C。`, `Not enough air: the inside would reach ${Ti_M135(35, p.fan - 1).toFixed(1)} °C.`) : api.T("够用，但有更小的也够。", "Enough, but a smaller one would do."); }
    if (id === "sub" && sc === "robot") { if (p.qk >= QK_M135 && p.qk <= QK_M135 * 1.03) { api.done("ac"); s.msg = api.T(`对了：Qk = ${QK_M135.toFixed(0)} W，选 1000 W 的柜用空调。`, `Correct: Qk = ${QK_M135.toFixed(0)} W; choose a 1000 W cabinet cooler.`); } else s.msg = p.qk < QK_M135 ? api.T("不够：外面的热还要从柜壁传进来。", "Not enough: heat also comes in through the walls.") : api.T("够了，但偏大。", "Enough, but oversized."); }
    if (id === "sub" && sc === "life") { if (Math.abs(p.tv / TV_M135 - 1) <= 0.03) { api.done("tv"); s.msg = api.T(`对了：约 ${TV_M135.toFixed(1)} K；开个通风孔或小风扇就好。`, `Correct: about ${TV_M135.toFixed(1)} K; a vent or small fan fixes it.`); } else s.msg = api.T("不对：ΔT = P/(kA)。", "Not right: ΔT = P/(kA)."); }
  },
  results(api) { const p = api.p, o = { P: PTOT_M135.toFixed(1), A: area_M135(CAB_M135).toFixed(3), Ta: String(p.Ta), Qs: Qs_M135(p.Ta).toFixed(1), V: Vreq_M135(p.Ta).toFixed(1), fan: p.fan ? FANS_M135[p.fan - 1].n : "—", Ti: Ti_M135(p.Ta, p.fan - 1).toFixed(1), qk: QK_M135.toFixed(0), tv: TV_M135.toFixed(1) };
    PARTS_M135.forEach((x, i) => { o["l" + (i + 1)] = x.P.toFixed(1); }); FANS_M135.forEach((f, i) => { const q = op_M135(f); o["fv" + (i + 1)] = q.V.toFixed(0); o["fp" + (i + 1)] = q.dp.toFixed(0); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { rows.push([["箱内稳态温度（按当前风扇）", "Steady inside (this fan)"], `${f(Ti_M135(p.Ta, p.fan - 1), 1)} °C`]); if (p.fan) { const o = op_M135(FANS_M135[p.fan - 1]); rows.push([["风扇工作点", "Fan operating point"], `${f(o.V, 0)} m³/h / ${f(o.dp, 0)} Pa`]); } }
    if (sc === "robot") rows.push([["柜体 / 损耗 / 车间 / 柜内上限", "Cabinet / loss / shop / limit"], "800 × 1200 × 600 / 650 W / 42 °C / 40 °C"]);
    if (sc === "life") rows.push([["功耗 / 面积 / k", "Power / area / k"], "40 W / 1.5 m² / 3 W/(m²K)"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    const cx = w * 0.06, cy = h * 0.1, cw = w * 0.26, ch = h * 0.78, Ti = sc === "bench" ? Ti_M135(p.Ta, p.fan - 1) : sc === "robot" ? 40 : 25 + TV_M135, hot = Math.max(0, Math.min(1, (Ti - 30) / 25));
    api.rect(cx, cy, cw, ch, `rgba(${Math.round(120 + 135 * hot)},${Math.round(160 - 100 * hot)},${Math.round(200 - 160 * hot)},0.35)`, css("--ink"), 4);
    if (sc !== "life") { for (let i = 0; i < 4; i++) api.rect(cx + 10 + i * (cw - 20) / 4, cy + 16, (cw - 20) / 4 - 6, ch * 0.22, "#455a64", null, 3); api.rect(cx + 10, cy + ch * 0.32, cw * 0.4, ch * 0.1, "#607d8b", null, 3); api.rect(cx + cw * 0.55, cy + ch * 0.32, cw * 0.35, ch * 0.1, "#78909c", null, 3); }
    else { api.rect(cx + 10, cy + ch * 0.5, cw - 20, ch * 0.12, "#455a64", null, 3); api.rect(cx + 10, cy + ch * 0.66, cw * 0.4, ch * 0.08, "#607d8b", null, 3); }
    api.label(`${Ti.toFixed(1)} °C`, cx + cw / 2, cy + ch * 0.62, css("--ink"), 18, "center");
    if (sc === "bench" && p.fan) { api.arrow(cx - 30, cy + ch * 0.9, cx + 10, cy + ch * 0.9, "#1e88e5", 3); api.arrow(cx + cw - 10, cy + ch * 0.08, cx + cw + 30, cy + ch * 0.08, "#e53935", 3); api.label(api.T("进风（过滤网）", "in (filter)"), cx - 2, cy + ch * 0.96, "#1e88e5", 11); api.label(api.T("出风", "out"), cx + cw + 2, cy + ch * 0.04, "#e53935", 11); }
    if (sc === "robot") { api.rect(cx + cw, cy + ch * 0.2, 24, ch * 0.35, "#b0bec5", css("--ink"), 3); api.label(api.T("空调", "cooler"), cx + cw + 28, cy + ch * 0.38, css("--ink"), 12); }
    if (sc === "bench") { const ser = FANS_M135.map((f, i) => { const pts = []; for (let V = 0; V <= f.Vm; V += 4) pts.push([V, f.p0 * (1 - (V / f.Vm) ** 2)]); return { pts, color: ["#8e24aa", "#1e88e5", "#43a047"][i] }; }), sys = []; for (let V = 0; V <= 420; V += 5) sys.push([V, CS_M135 * V * V]); ser.push({ pts: sys, color: css("--ink") });
      const o = api.plot(w * 0.44, h * 0.06, w * 0.52, h * 0.5, ser, { xmin: 0, xmax: 420, ymin: 0, ymax: 90, xlabel: "V / (m³/h)", ylabel: "Δp / Pa" });
      FANS_M135.forEach((f, i) => { const q = op_M135(f); api.circle(o.X(q.V), o.Y(q.dp), 5, ["#8e24aa", "#1e88e5", "#43a047"][i]); api.label(f.n, o.X(q.V) + 6, o.Y(q.dp) - 6, ["#8e24aa", "#1e88e5", "#43a047"][i], 12); });
      const vr = Vreq_M135(p.Ta); if (vr > 0 && vr < 420) { api.line(o.X(vr), o.Y(0), o.X(vr), o.Y(90), css("--red"), 1.5, [5, 4]); api.label(api.T(`所需 ${vr.toFixed(0)}`, `needed ${vr.toFixed(0)}`), o.X(vr) + 4, o.Y(84), css("--red"), 11); }
      api.label(api.T("黑：系统阻力（过滤网 + 百叶）", "black: system (filter + louvres)"), w * 0.44, h * 0.65, css("--muted"), 11);
      api.label(api.T("元件清单", "Parts list"), w * 0.44, h * 0.73, css("--ink"), 12); PARTS_M135.forEach((x, i) => api.label("· " + api.T(x.n[0], x.n[1]), w * 0.44, h * (0.78 + i * 0.05), css("--muted"), 11)); }
  },
});
