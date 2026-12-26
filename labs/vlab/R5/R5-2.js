// R5-2 无刷电机六步换相（验证性，第 207 轮新写）。
// 三相无刷电机（正弦反电动势近似），三个霍尔传感器相隔 120° 电角度，把一圈电角度分成 6 个扇区，霍尔码依次为 101、100、110、010、011、001（扇区 0～5）。
// 六步换相：每个扇区只通两相（一相进、一相出），定子磁场只有 6 个方向，按磁场方向排序：A+B−、A+C−、B+C−、B+A−、C+A−、C+B−（本模型取 0°、60°、…、300°）。
// 电磁转矩 T = K_t I sin(φ − θ)（φ 磁场方向，θ 转子电角度）。正转最好：每个扇区选比扇区中心超前 90° 的方向（扇区 k 选第 k + 2 个），转矩在 cos 30° 到 1 之间脉动，
//   脉动 (1 − cos 30°) = 13.4%；反转选滞后 90° 的（第 k + 5 个）。电流 5 A、K_t = 0.05 N·m/A、转子 J = 2×10⁻⁵ kg·m²、黏性负载 1×10⁻⁴ N·m·s（示例值）。
// 生活：7 对极的航模无刷电机 8000 r/min 时电调的换相频率 = 6 × 7 × 8000/60 = 5600 次/s。
const HALL_R52 = ["101", "100", "110", "010", "011", "001"], PAIR_R52 = ["A+B−", "A+C−", "B+C−", "B+A−", "C+A−", "C+B−"], DR_R52 = Math.PI / 180;
const BL_R52 = { Kt: 0.05, I: 5, J: 2e-5, b: 1e-4 }, FWD_R52 = [2, 3, 4, 5, 0, 1], REV_R52 = [5, 0, 1, 2, 3, 4], ESC_R52 = { p: 7, n: 8000 };
const FCOM_R52 = 6 * ESC_R52.p * ESC_R52.n / 60, RIP_R52 = (1 - Math.cos(30 * DR_R52)) * 100;
const torque_R52 = (tbl, th) => { const k = Math.floor((((th % 360) + 360) % 360) / 60); return BL_R52.Kt * BL_R52.I * Math.sin((60 * tbl[k] - th) * DR_R52); };
function spin_R52(tbl) {                      // 从电角度 10° 静止起，0.3 s；返回 [t, ω(r/min，按 4 对极换算机械转速)]
  let th = 10, w = 0; const dt = 1e-5, hist = []; const p = 4;
  for (let i = 0; i <= 30000; i++) { const T = torque_R52(tbl, th) - BL_R52.b * w; w += T / BL_R52.J * dt; th += w * dt / DR_R52 * p; if (i % 300 === 0) hist.push([i * dt, w * 60 / (2 * Math.PI)]); }
  return hist;
}
const sweep_R52 = (tbl) => { const pts = []; for (let a = 0; a <= 360; a += 1) pts.push([a, torque_R52(tbl, a)]); return pts; };

WQ.lab({
  title: ["R5-2 无刷电机六步换相", "R5-2 Six-step commutation of a brushless motor"],
  goal: ["按霍尔传感器的 6 个码，给每个扇区选通电的两相，排出能让无刷电机正转的换相表；看六步换相的转矩脉动；再把表改成反转；最后算航模电调的换相频率。",
         "For each of the six Hall codes choose which two phases to energise, building a commutation table that makes a brushless motor run forward; see six-step torque ripple; change the table to run in reverse; finally work out a drone ESC's commutation rate."],
  scenes: [
    { id: "bench", name: ["排换相表", "Build the table"], hide: ["fin"],
      problem: { title: ["实验台：每个霍尔码通哪两相，电机才转得起来", "Test rig: which two phases for each Hall code makes the motor turn?"],
                 text: ["转子转过一圈电角度，三个霍尔给出 6 个码（右上表）。给每个码选一个通电组合（定子磁场方向）。按“转一下”：看转矩随电角度的曲线和电机转速。所选磁场要比转子超前约 90° 电角度，转矩才最大。", "Over one electrical turn the three Halls give six codes (table, top right). Choose an energised pair (stator field direction) for each. Press Spin to see torque against electrical angle and the motor speed. The field should lead the rotor by about 90 electrical degrees for the most torque."] } },
    { id: "robot", robot: true, name: ["关节电机反转", "Reversing a joint motor"], hide: ["fin"],
      problem: { title: ["机器人问题：关节要往回转，换相表怎么改", "Robot problem: the joint must turn back; how does the table change?"],
                 text: ["关节电机用同一套霍尔和驱动。要让它反转，每个扇区的通电组合该怎么改？改好后转一下，电机要稳定地往负方向转、每个扇区的转矩都是负的。", "The joint motor keeps the same Halls and drive. To reverse it, how should each sector's pair change? Spin it: it must run steadily in the negative direction with negative torque in every sector."] } },
    { id: "life", name: ["航模电调", "Drone ESC"], hide: ["s0", "s1", "s2", "s3", "s4", "s5"],
      problem: { title: ["生活中的例子：无人机电调一秒钟要换相多少次", "Everyday example: how many times a second does a drone ESC commutate?"],
                 text: ["航模无刷电机 14 极（7 对极），8000 r/min。每转过一对极（360° 电角度）换相 6 次。电调每秒换相多少次？", "A drone motor has 14 poles (7 pole pairs) and spins at 8000 rpm. It commutates six times per pole pair passed (360 electrical degrees). How many commutations per second?"] } },
  ],
  params: [0, 1, 2, 3, 4, 5].map((k) => ({ id: `s${k}`, name: [`扇区 ${k}（霍尔 ${HALL_R52[k]}）通：0 A+B− 1 A+C− 2 B+C− 3 B+A− 4 C+A− 5 C+B−`, `Sector ${k} (Hall ${HALL_R52[k]}): 0 A+B− 1 A+C− 2 B+C− 3 B+A− 4 C+A− 5 C+B−`], min: 0, max: 5, step: 1, value: k, unit: "", digits: 0 }))
    .concat([{ id: "rin", name: ["你读出的转矩脉动", "Your torque ripple"], min: 0, max: 50, step: 0.1, value: 0, unit: "%", digits: 1 }, { id: "fin", name: ["你算出的换相频率", "Your commutation rate"], min: 0, max: 20000, step: 10, value: 0, unit: "Hz", digits: 0 }]),
  buttons: [{ id: "spin", name: ["转一下", "Spin"], primary: true }, { id: "rsub", name: ["提交脉动", "Submit ripple"] }, { id: "fsub", name: ["提交频率", "Submit rate"] }],
  tasks: [
    { id: "fwd", text: ["实验台：排出正转的换相表：每个扇区转矩都为正、平均转矩最大，转一下验证。", "Rig: build the forward table (positive torque in every sector, greatest average) and spin to check."],
      demo: { scene: "bench", set: Object.fromEntries(FWD_R52.map((v, k) => [`s${k}`, v])), press: ["spin"], wait: 1 } },
    { id: "rip", text: ["实验台：在正转表下读转矩曲线，算转矩脉动 (T_max − T_min)/T_max，提交（差 1 个百分点以内）。", "Rig: with the forward table, read the torque curve and compute the ripple (T_max − T_min)/T_max; submit (within 1 percentage point)."],
      demo: { scene: "bench", set: Object.fromEntries(FWD_R52.map((v, k) => [`s${k}`, v]).concat([["rin", +RIP_R52.toFixed(1)]])), press: ["spin", "rsub"], wait: 1 } },
    { id: "rev", robot: true, text: ["关节反转：改换相表，每个扇区转矩都为负且最大，转一下验证。", "Joint reversal: change the table for the most negative torque in every sector and spin to check."],
      demo: { scene: "robot", set: Object.fromEntries(REV_R52.map((v, k) => [`s${k}`, v])), press: ["spin"], wait: 1 } },
    { id: "life", text: ["电调：算换相频率，提交（差 1% 以内）。", "ESC: compute the commutation rate and submit (within 1%)."], demo: { scene: "life", set: { fin: FCOM_R52 }, press: ["fsub"], wait: 1 } },
  ],
  think: ["为什么磁场超前转子 90° 时转矩最大？六步换相的转矩脉动从哪里来，FOC 为什么能消掉它（R5-3）？霍尔装反一个会怎样？换相频率和电机转速、极对数是什么关系？",
          "Why is torque greatest when the field leads the rotor by 90°? Where does six-step ripple come from, and why does FOC remove it (R5-3)? What happens if one Hall is fitted the wrong way round? How does the commutation rate relate to speed and pole pairs?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, tbl = [0, 1, 2, 3, 4, 5].map((k) => p[`s${k}`]);
    if (id === "spin" && sc !== "life") {
      s.sw = sweep_R52(tbl); s.run = spin_R52(tbl); s.tbl = tbl.slice(); const tq = s.sw.map((v) => v[1]), wEnd = s.run[s.run.length - 1][1];
      const exact = (ref) => tbl.every((v, k) => v === ref[k]);
      if (sc === "bench" && exact(FWD_R52)) api.done("fwd"); if (sc === "robot" && exact(REV_R52)) api.done("rev");
      s.msg = api.T(`转矩 ${f(Math.min(...tq), 3)}～${f(Math.max(...tq), 3)} N·m，0.3 s 后 ${f(wEnd, 0)} r/min。`, `Torque ${f(Math.min(...tq), 3)} to ${f(Math.max(...tq), 3)} N·m; ${f(wEnd, 0)} rpm after 0.3 s.`) +
        (exact(sc === "robot" ? REV_R52 : FWD_R52) ? api.T(" 合格。", " Pass.") : Math.min(...tq) < 0 && Math.max(...tq) > 0 ? api.T(" 有的扇区转矩方向反了，电机会卡在那里或来回抖。", " Some sectors push the wrong way; the motor sticks or jitters there.") : api.T(" 方向一致，但还不是每个扇区都最大。", " One direction throughout, but not the most torque in every sector."));
    }
    if (id === "rsub" && sc === "bench") { if (!s.tbl || !s.tbl.every((v, k) => v === FWD_R52[k])) { s.msg = api.T("先排好正转表并转一下。", "Build the forward table and spin first."); return; }
      if (Math.abs(p.rin - RIP_R52) <= 1) { api.done("rip"); s.msg = api.T(`对了：转矩在 cos 30° 到 1 之间，脉动 ${f(RIP_R52, 1)}%。`, `Correct: torque between cos 30° and 1, ripple ${f(RIP_R52, 1)}%.`); } else s.msg = api.T("不对：读曲线的最高、最低点。", "Not right: read the highest and lowest points of the curve."); }
    if (id === "fsub" && sc === "life") { if (Math.abs(p.fin - FCOM_R52) <= 0.01 * FCOM_R52) { api.done("life"); s.msg = api.T(`对了：8000/60 × 7 × 6 = ${f(FCOM_R52, 0)} 次/s。`, `Correct: 8000/60 × 7 × 6 = ${f(FCOM_R52, 0)} per second.`); } else s.msg = api.T("不对：每秒转数 × 极对数 = 电周期数，每个电周期换相 6 次。", "Not right: revolutions per second × pole pairs = electrical cycles, six commutations each."); }
  },
  results(api, s) { const p = api.p, o = { rip: RIP_R52.toFixed(1), fc: FCOM_R52.toFixed(0) }; [0, 1, 2, 3, 4, 5].forEach((k) => { o[`t${k}`] = PAIR_R52[p[`s${k}`]]; });
    if (s.sw) { const tq = s.sw.map((v) => v[1]); o.tmin = Math.min(...tq).toFixed(3); o.tmax = Math.max(...tq).toFixed(3); o.w = s.run[s.run.length - 1][1].toFixed(0); } return o; },
  readouts(api, s) {
    const p = api.p, rows = [];
    if (api.scene !== "life") rows.push([["当前换相表", "Current table"], [0, 1, 2, 3, 4, 5].map((k) => `${HALL_R52[k]}→${PAIR_R52[p[`s${k}`]]}`).join("  ")]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink"), p = api.p;
    if (sc === "life") { const cx = w * 0.45, cy = h * 0.45; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; api.line(cx, cy, cx + 120 * Math.cos(a), cy + 120 * Math.sin(a), "#90a4ae", 8); api.circle(cx + 120 * Math.cos(a), cy + 120 * Math.sin(a), 26, "rgba(30,136,229,0.25)", ink); }
      api.circle(cx, cy, 22, "#424242", ink); api.label(api.T("14 极电机，8000 r/min", "14-pole motor, 8000 rpm"), w * 0.06, h * 0.08, mu, 12); return; }
    const tbl = [0, 1, 2, 3, 4, 5].map((k) => p[`s${k}`]), sw = sweep_R52(tbl);
    const o = api.plot(w * 0.08, h * 0.08, w * 0.6, h * 0.45, [{ pts: sw, color: "#1e88e5" }], { xmin: 0, xmax: 360, ymin: -0.3, ymax: 0.3, xlabel: api.T("转子电角度 / °", "rotor electrical angle / °"), ylabel: "T / N·m" });
    for (let k = 1; k < 6; k++) api.line(o.X(60 * k), o.Y(-0.3), o.X(60 * k), o.Y(0.3), css("--line"), 1, [3, 3]);
    api.line(o.X(0), o.Y(0), o.X(360), o.Y(0), mu, 1);
    for (let k = 0; k < 6; k++) api.label(HALL_R52[k], o.X(60 * k + 30), o.Y(-0.3) - 6, mu, 10, "center");
    const r = s.run, nm = r ? Math.max(1000, Math.ceil(Math.max(...r.map((v) => Math.abs(v[1]))) / 1000) * 1000) : 4000; api.plot(w * 0.08, h * 0.64, w * 0.6, h * 0.28, r ? [{ pts: r, color: "#2e7d32" }] : [], { xmin: 0, xmax: 0.3, ymin: -nm, ymax: nm, xlabel: "t / s", ylabel: "n / (r/min)" });
    const cx = w * 0.84, cy = h * 0.32, R = 70;
    for (let k = 0; k < 6; k++) { const a = 60 * k * DR_R52; api.line(cx, cy, cx + R * Math.cos(a), cy - R * Math.sin(a), css("--line"), 1, [3, 3]); api.label(PAIR_R52[k], cx + (R + 18) * Math.cos(a), cy - (R + 18) * Math.sin(a) + 4, mu, 10, "center"); }
    api.circle(cx, cy, R * 0.45, "#eceff1", ink); api.label(api.T("磁场方向", "field directions"), cx, cy + R + 36, mu, 11, "center");
  },
});
