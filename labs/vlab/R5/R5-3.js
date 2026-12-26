// R5-3 FOC 矢量控制（综合性，第 207 轮新写）。
// 永磁同步电机 dq 模型（示例值）：R 0.4 Ω、L_d = L_q = 0.8 mH、磁链 ψ 0.012 Wb、4 对极，转矩 T = 1.5 p ψ i_q = 0.072 i_q N·m；母线 24 V，SVPWM 电压上限 V_dc/√3 = 13.86 V。
// 克拉克变换 i_α = i_a、i_β = (i_a + 2i_b)/√3；帕克变换 i_d = i_α cos θ + i_β sin θ、i_q = −i_α sin θ + i_β cos θ。
// 电流环：PWM 20 kHz 离散 PI（一拍延时）+ 交叉耦合前馈，按零极点对消 K_p = L ω_c、K_i = R ω_c；电压饱和时停积分。对象 5 µs 积分。
// 指标：i_q 阶跃 5 A，90% 上升 ≤ 0.4 ms、超调 ≤ 2%、稳态误差 ≤ 0.1 A（本程序：ω_c ≈ 6000～8000 rad/s 合格；再高受延时限制开始超调）。
// 机器人：关节空程要 4000 r/min、i_q = 3 A；i_d = 0 时所需电压 21.7 V 超过 13.86 V（i_d = 0 最高约 2470 r/min），弱磁：i_d 取负、最少 −6.88 A。
// 生活：电动自行车轮毂电机，48 V 电池，反电动势常数 1.6 V·s/rad（机械角速度），轮半径 0.33 m：空载最高车速 ≈ 48/1.6 × 0.33 m/s = 35.6 km/h（示例值，忽略压降）。
const PM_R53 = { R: 0.4, L: 0.0008, psi: 0.012, p: 4, Vdc: 24 }, VMAX_R53 = PM_R53.Vdc / Math.sqrt(3), TS_R53 = 1 / 20000;
function iloop_R53(kp, ki, we, iqRef, idRef) { // dq 电流环：PWM 20 kHz 离散 PI（一拍计算延时），对象 5 µs 积分；交叉耦合前馈补偿；电压按 Vdc/√3 限幅
  const dt = 5e-6, T = 0.004, P = PM_R53, hist = []; let id = 0, iq = 0, Id = 0, Iq = 0, vd = 0, vq = 0, vdN = 0, vqN = 0, sat = false;
  for (let i = 0; i <= T / dt; i++) {
    if (i % Math.round(TS_R53 / dt) === 0) {
      vd = vdN; vq = vqN;                     // 上一拍算出的电压这一拍才加上去（计算 + PWM 延时）
      const ed = idRef - id, eq = iqRef - iq; Id += ki * ed * TS_R53; Iq += ki * eq * TS_R53;
      let ud = kp * ed + Id - we * P.L * iq, uq = kp * eq + Iq + we * (P.L * id + P.psi);
      const m = Math.hypot(ud, uq); if (m > VMAX_R53) { ud *= VMAX_R53 / m; uq *= VMAX_R53 / m; sat = true; Id -= ki * ed * TS_R53; Iq -= ki * eq * TS_R53; }
      vdN = ud; vqN = uq;
    }
    const did = (vd - P.R * id + we * P.L * iq) / P.L, diq = (vq - P.R * iq - we * P.L * id - we * P.psi) / P.L; id += did * dt; iq += diq * dt;
    if (i % 4 === 0) hist.push([i * dt * 1000, id, iq]);
  }
  return { hist, sat };
}
function stepInfo_R53(r, ref) { const h = r.hist; let t90 = Infinity; for (const v of h) if (v[2] >= 0.9 * ref) { t90 = v[0]; break; } const mx = Math.max(...h.map((v) => v[2])); const tail = h.filter((v) => v[0] > 3.5); return { t90, os: Math.max(0, (mx - ref) / ref * 100), ess: ref - tail.reduce((s, v) => s + v[2], 0) / tail.length }; }
const PARK_R53 = { ia: 3.2, ib: -4.6, th: 50 }, IQ0_R53 = (() => { const t = PARK_R53.th * Math.PI / 180, a = PARK_R53.ia, b = (PARK_R53.ia + 2 * PARK_R53.ib) / Math.sqrt(3); return { id: a * Math.cos(t) + b * Math.sin(t), iq: -a * Math.sin(t) + b * Math.cos(t) }; })();
const FW_R53 = { n: 4000, iq: 3 }, WE_R53 = FW_R53.n * 2 * Math.PI / 60 * PM_R53.p;
const volt_R53 = (id) => Math.hypot(PM_R53.R * id - WE_R53 * PM_R53.L * FW_R53.iq, PM_R53.R * FW_R53.iq + WE_R53 * (PM_R53.L * id + PM_R53.psi));
const IDMIN_R53 = (() => { let lo = -30, hi = 0; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (volt_R53(m) > VMAX_R53) hi = m; else lo = m; } return lo; })();
const EB_R53 = { U: 48, ke: 1.6, r: 0.33 }, VEB_R53 = EB_R53.U / EB_R53.ke * EB_R53.r * 3.6, SPEC_R53 = { t90: 0.4, os: 2, ess: 0.1 };
const okStep_R53 = (s) => s.t90 <= SPEC_R53.t90 && s.os <= SPEC_R53.os && Math.abs(s.ess) <= SPEC_R53.ess;

WQ.lab({
  title: ["R5-3 FOC 矢量控制", "R5-3 Field-oriented control (FOC)"],
  goal: ["把三相电流用克拉克、帕克变换换到随转子转的 dq 坐标系；按电机参数整定 dq 电流环 PI，让转矩电流又快又不冲；高速时电压不够，用负的 d 轴电流弱磁；再算电动自行车的最高车速。",
         "Transform three-phase currents with the Clarke and Park transforms into the rotor-fixed dq frame; tune the dq current PI from the motor data so the torque current is fast without overshoot; when voltage runs out at high speed, weaken the field with negative d-axis current; finally work out an e-bike's top speed."],
  scenes: [
    { id: "bench", name: ["坐标变换与电流环", "Transforms and the current loop"], hide: ["idfw", "vin"],
      problem: { title: ["实验台：FOC 控的是 i_q，不是三相电流", "Test rig: FOC controls i_q, not the three phase currents"],
                 text: ["电机：R 0.4 Ω、L 0.8 mH、ψ 0.012 Wb、4 对极，母线 24 V（电压上限 13.86 V），PWM 20 kHz。先由采样到的 i_a = 3.2 A、i_b = −4.6 A、θ = 50° 算 i_q。再整定电流环 PI：i_q 阶跃 5 A，90% 上升 ≤ 0.4 ms、超调 ≤ 2%、稳态误差 ≤ 0.1 A。", "Motor: R 0.4 Ω, L 0.8 mH, ψ 0.012 Wb, 4 pole pairs, 24 V bus (13.86 V limit), PWM 20 kHz. First compute i_q from the samples i_a = 3.2 A, i_b = −4.6 A at θ = 50°. Then tune the current PI: a 5 A i_q step must reach 90% within 0.4 ms, overshoot ≤ 2%, steady error ≤ 0.1 A."] } },
    { id: "robot", robot: true, name: ["高速弱磁", "Field weakening"], hide: ["iqin", "kp", "ki", "vin"],
      problem: { title: ["机器人问题：关节空程要更快，电压不够了", "Robot problem: the joint should move faster empty, but the voltage runs out"],
                 text: ["关节空程要 4000 r/min，此时 i_q = 3 A。i_d = 0 时反电动势太大，所需电压超过 13.86 V。加负的 i_d 抵消一部分磁链。i_d 最少要多负？（多了浪费电流、发热）", "The joint should move empty at 4000 rpm with i_q = 3 A. With i_d = 0 the back emf is too high and the required voltage exceeds 13.86 V. Negative i_d cancels part of the flux. How negative must i_d be, at least? (More wastes current and heat.)"] } },
    { id: "life", name: ["电动自行车", "E-bike"], hide: ["iqin", "kp", "ki", "idfw"],
      problem: { title: ["生活中的例子：电动自行车为什么有最高车速", "Everyday example: why does an e-bike have a top speed?"],
                 text: ["轮毂电机直接带轮子，48 V 电池，反电动势常数 1.6 V·s/rad（按轮子转速），轮半径 0.33 m。反电动势涨到电池电压就加不上速了。空载最高车速约多少 km/h？", "The hub motor drives the wheel directly; 48 V battery; back-emf constant 1.6 V·s/rad (wheel speed); wheel radius 0.33 m. Once the back emf reaches the battery voltage it cannot go faster. About what is the no-load top speed in km/h?"] } },
  ],
  params: [
    { id: "iqin", name: ["你算出的 i_q", "Your i_q"], min: -10, max: 10, step: 0.001, value: 0, unit: "A", digits: 3 },
    { id: "kp", name: ["电流环 K_p", "Current K_p"], min: 0.1, max: 12, step: 0.05, value: 1, unit: "V/A", digits: 2 },
    { id: "ki", name: ["电流环 K_i", "Current K_i"], min: 0, max: 6000, step: 10, value: 200, unit: "V/(A·s)", digits: 0 },
    { id: "idfw", name: ["弱磁电流 i_d", "Field-weakening i_d"], min: -15, max: 0, step: 0.01, value: 0, unit: "A", digits: 2 },
    { id: "vin", name: ["你算出的最高车速", "Your top speed"], min: 0, max: 80, step: 0.1, value: 0, unit: "km/h", digits: 1 },
  ],
  buttons: [{ id: "qsub", name: ["提交 i_q", "Submit i_q"], primary: true }, { id: "step", name: ["i_q 阶跃 5 A", "i_q step 5 A"] }, { id: "fw", name: ["按 4000 r/min 跑", "Run at 4000 rpm"] }, { id: "vsub", name: ["提交车速", "Submit speed"] }],
  tasks: [
    { id: "park", text: ["实验台：由 i_a、i_b、θ 算 i_q，提交（差 1% 以内）。", "Rig: compute i_q from i_a, i_b, θ and submit (within 1%)."], demo: { scene: "bench", set: { iqin: +IQ0_R53.iq.toFixed(3) }, press: ["qsub"], wait: 1 } },
    { id: "pi", text: ["实验台：整定电流环 K_p、K_i，i_q 阶跃 5 A 合格（≤ 0.4 ms、超调 ≤ 2%、误差 ≤ 0.1 A）。", "Rig: tune K_p, K_i so the 5 A i_q step passes (≤ 0.4 ms, overshoot ≤ 2%, error ≤ 0.1 A)."],
      demo: { scene: "bench", set: { kp: 5.6, ki: 2800 }, press: ["step"], wait: 1 } },
    { id: "fw", robot: true, text: ["弱磁：找能跑到 4000 r/min 的最小 |i_d|，按“按 4000 r/min 跑”（电压不超限，|i_d| 多不超过 5%）。", "Field weakening: find the least |i_d| that reaches 4000 rpm and press Run at 4000 rpm (voltage within the limit, |i_d| at most 5% above the least)."],
      demo: { scene: "robot", set: { idfw: Math.floor(IDMIN_R53 * 100) / 100 }, press: ["fw"], wait: 1 } },
    { id: "life", text: ["电动自行车：算空载最高车速，提交（差 2% 以内）。", "E-bike: compute the no-load top speed and submit (within 2%)."], demo: { scene: "life", set: { vin: +VEB_R53.toFixed(1) }, press: ["vsub"], wait: 1 } },
  ],
  think: ["为什么在 dq 坐标系里电流是直流量，PI 就能做到零稳态误差？K_p = Lω_c、K_i = Rω_c 为什么叫“零极点对消”？ω_c 为什么不能无限加大（PWM 延时、采样噪声）？弱磁多用的 i_d 不出转矩，代价是什么？",
          "Why are currents DC quantities in the dq frame, so a PI gives zero steady error? Why is K_p = Lω_c, K_i = Rω_c called pole–zero cancellation? Why can ω_c not be raised without limit (PWM delay, sampling noise)? Field-weakening i_d makes no torque: what does it cost?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "qsub" && sc === "bench") { if (Math.abs(p.iqin - IQ0_R53.iq) <= 0.01 * Math.abs(IQ0_R53.iq)) { api.done("park"); s.msg = api.T(`对了：i_α = ${f(PARK_R53.ia, 2)}、i_β = ${f((PARK_R53.ia + 2 * PARK_R53.ib) / Math.sqrt(3), 3)}，i_d = ${f(IQ0_R53.id, 3)}、i_q = ${f(IQ0_R53.iq, 3)} A。`, `Correct: i_α = ${f(PARK_R53.ia, 2)}, i_β = ${f((PARK_R53.ia + 2 * PARK_R53.ib) / Math.sqrt(3), 3)}, i_d = ${f(IQ0_R53.id, 3)}, i_q = ${f(IQ0_R53.iq, 3)} A.`); }
      else s.msg = api.T("不对：先克拉克（三相 → αβ），再帕克（αβ → dq，转 θ）。", "Not right: Clarke first (three-phase → αβ), then Park (αβ → dq, rotate by θ)."); }
    if (id === "step" && sc === "bench") { const r = iloop_R53(p.kp, p.ki, 0, 5, 0), st = stepInfo_R53(r, 5); s.run = r;
      if (okStep_R53(st)) api.done("pi");
      s.msg = api.T(`90% 上升 ${isFinite(st.t90) ? f(st.t90, 3) + " ms" : "没到"}、超调 ${f(st.os, 1)}%、稳态误差 ${f(st.ess, 3)} A${r.sat ? "（电压饱和过）" : ""}。`, `90% rise ${isFinite(st.t90) ? f(st.t90, 3) + " ms" : "not reached"}, overshoot ${f(st.os, 1)}%, steady error ${f(st.ess, 3)} A${r.sat ? " (voltage saturated)" : ""}.`) + (okStep_R53(st) ? api.T(" 合格。", " Pass.") : ""); }
    if (id === "fw" && sc === "robot") { const v = volt_R53(p.idfw); s.v = v;
      if (v <= VMAX_R53 + 1e-9 && Math.abs(p.idfw) <= 1.05 * Math.abs(IDMIN_R53)) { api.done("fw"); s.msg = api.T(`对了：所需电压 ${f(v, 2)} V ≤ 13.86 V；最少 i_d ≈ ${f(IDMIN_R53, 2)} A，相电流幅值 ${f(Math.hypot(p.idfw, FW_R53.iq), 2)} A。`, `Correct: ${f(v, 2)} V ≤ 13.86 V needed; least i_d ≈ ${f(IDMIN_R53, 2)} A; current magnitude ${f(Math.hypot(p.idfw, FW_R53.iq), 2)} A.`); }
      else s.msg = v > VMAX_R53 ? api.T(`所需电压 ${f(v, 2)} V，超过 13.86 V：速度上不去。`, `${f(v, 2)} V needed, above 13.86 V: the speed cannot be reached.`) : api.T("电压够了，但 i_d 用得比需要的多。", "Voltage is enough, but more i_d than needed."); }
    if (id === "vsub" && sc === "life") { if (Math.abs(p.vin - VEB_R53) <= 0.02 * VEB_R53) { api.done("life"); s.msg = api.T(`对了：ω = 48/1.6 = 30 rad/s，v = ωr = ${f(VEB_R53 / 3.6, 2)} m/s = ${f(VEB_R53, 1)} km/h；再快只能弱磁或升电压。`, `Correct: ω = 48/1.6 = 30 rad/s, v = ωr = ${f(VEB_R53 / 3.6, 2)} m/s = ${f(VEB_R53, 1)} km/h; going faster needs field weakening or more voltage.`); }
      else s.msg = api.T("不对：反电动势 = 电池电压时 ω = U/K_e，再乘轮半径、换成 km/h。", "Not right: when back emf equals the battery voltage ω = U/K_e; multiply by the wheel radius and convert to km/h."); }
  },
  results(api, s) { const p = api.p, o = { iq: IQ0_R53.iq.toFixed(3), id0: IQ0_R53.id.toFixed(3), kp: String(p.kp), ki: String(p.ki), idmin: IDMIN_R53.toFixed(2), idfw: p.idfw.toFixed(2), v: s.v ? s.v.toFixed(2) : "", veb: VEB_R53.toFixed(1) };
    if (s.run) { const st = stepInfo_R53(s.run, 5); o.t90 = isFinite(st.t90) ? st.t90.toFixed(3) : "—"; o.os = st.os.toFixed(1); o.ess = st.ess.toFixed(3); } return o; },
  readouts(api, s) {
    const rows = [], f = api.fmt;
    if (api.scene === "bench") rows.push([["采样", "Samples"], "i_a = 3.2 A, i_b = −4.6 A, θ = 50°"], [["零极点对消参考", "Pole–zero cancellation"], "K_p = L·ω_c, K_i = R·ω_c"]);
    if (api.scene === "robot") rows.push([["i_d = 0 时所需电压", "Voltage needed with i_d = 0"], `${f(volt_R53(0), 2)} V`], [["当前 i_d 所需电压 / 上限", "Needed at this i_d / limit"], `${f(volt_R53(api.p.idfw), 2)} / 13.86 V`]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink"), p = api.p;
    if (sc === "bench") {
      const r = s.run, o = api.plot(w * 0.08, h * 0.08, w * 0.56, h * 0.6, r ? [{ pts: r.hist.map((v) => [v[0], v[2]]), color: "#1e88e5" }, { pts: r.hist.map((v) => [v[0], v[1]]), color: "#e53935" }] : [], { xmin: 0, xmax: 4, ymin: -1, ymax: 6.5, xlabel: "t / ms", ylabel: api.T("电流 / A（蓝 i_q，红 i_d）", "current / A (blue i_q, red i_d)") });
      api.line(o.X(0), o.Y(5), o.X(4), o.Y(5), mu, 1, [4, 4]); api.line(o.X(SPEC_R53.t90), o.Y(-1), o.X(SPEC_R53.t90), o.Y(6.5), "#fb8c00", 1, [5, 4]);
      if (!r) api.label(api.T("按“i_q 阶跃 5 A”", "press i_q step 5 A"), o.X(0.6), o.Y(3), mu, 13);
      const cx = w * 0.82, cy = h * 0.36, R = 70, th = PARK_R53.th * Math.PI / 180;
      api.arrow(cx - R, cy, cx + R, cy, mu, 1); api.label("α", cx + R + 4, cy + 4, mu, 12); api.arrow(cx, cy + R, cx, cy - R, mu, 1); api.label("β", cx + 4, cy - R - 4, mu, 12);
      api.arrow(cx, cy, cx + R * Math.cos(th), cy - R * Math.sin(th), "#e53935", 2); api.label("d", cx + (R + 8) * Math.cos(th), cy - (R + 8) * Math.sin(th), "#e53935", 13);
      api.arrow(cx, cy, cx - R * Math.sin(th), cy - R * Math.cos(th), "#1e88e5", 2); api.label("q", cx - (R + 10) * Math.sin(th), cy - (R + 10) * Math.cos(th), "#1e88e5", 13);
      api.label("θ = 50°", cx + 14, cy - 8, ink, 11); api.label(api.T("dq 随转子转", "dq turns with the rotor"), cx, cy + R + 24, mu, 11, "center");
    }
    if (sc === "robot") {
      const cx = w * 0.4, cy = h * 0.55, S = 14, P = PM_R53, id = p.idfw, vd = P.R * id - WE_R53 * P.L * FW_R53.iq, vq = P.R * FW_R53.iq + WE_R53 * (P.L * id + P.psi);
      const ctx = api.ctx; ctx.beginPath(); ctx.arc(cx, cy, VMAX_R53 * S, 0, Math.PI * 2); ctx.strokeStyle = css("--red"); ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
      api.arrow(cx - 250, cy, cx + 250, cy, mu, 1); api.label("d", cx + 254, cy + 4, mu, 12); api.arrow(cx, cy + 40, cx, cy - 330, mu, 1); api.label("q", cx + 4, cy - 334, mu, 12);
      api.arrow(cx, cy, cx + vd * S, cy - vq * S, volt_R53(id) <= VMAX_R53 ? "#2e7d32" : css("--red"), 3); api.label(api.T(`所需电压 ${api.fmt(volt_R53(id), 2)} V`, `voltage needed ${api.fmt(volt_R53(id), 2)} V`), cx + vd * S + 8, cy - vq * S, ink, 12);
      api.label(api.T("红虚线圆：电压上限 13.86 V", "dashed circle: 13.86 V limit"), w * 0.05, h * 0.08, css("--red"), 12);
    }
    if (sc === "life") { const cx = w * 0.45, cy = h * 0.55; api.circle(cx - 110, cy, 60, null, ink); api.circle(cx + 110, cy, 60, null, ink); api.circle(cx + 110, cy, 18, "#90caf9", ink); api.label(api.T("轮毂电机", "hub motor"), cx + 110, cy + 84, mu, 11, "center");
      api.line(cx - 110, cy, cx, cy - 70, ink, 3); api.line(cx, cy - 70, cx + 110, cy, ink, 3); api.line(cx - 40, cy - 70, cx + 40, cy - 70, ink, 3); api.label("48 V, K_e = 1.6 V·s/rad, r = 0.33 m", w * 0.06, h * 0.1, mu, 12); }
  },
});
