// R9-1 关节模组选型：电机、减速器、驱动器、轴承（综合性，第 207 轮新写；第二部分取自《机器人学》32.2 谐波减速器的寿命）。
// 对象：5 kg 协作臂的 J2 关节。输出端载荷（示例值，由动作周期算出）：加减速峰值 95 N·m、按三次方平均的平均力矩 52 N·m、急停瞬时 210 N·m、
//   输出最高 30 r/min（180°/s）；输出轴承受倾覆力矩 135 N·m（静安全系数取 1.5）。
// 减速器：零件库 D-RDC-HD-CSF（Harmonic Drive CSF 样本，减速比 100）真实数据：允许反复峰值 T_repeat、平均 T_avg、瞬时 T_momentary、脂润滑最高输入转速、质量。
//   条件：T_repeat ≥ 95、T_avg ≥ 52、T_momentary ≥ 210、30 × 100 = 3000 r/min ≤ 最高输入转速 ⇒ 最小合格 25 号（20 号 T_repeat 82 不够）。
// 电机（示例值）：减速器效率 0.75，电机峰值 95/(100 × 0.75) = 1.27 N·m、连续 52/75 = 0.69 N·m、3000 r/min ⇒ 最小合格 M3（1.0 / 3.0 N·m）。
// 驱动器（示例值）：电流 = 转矩 / K_t（M3 K_t = 0.11 N·m/A）：峰值 11.5 A、连续 6.3 A ⇒ 15 A / 8 A 那台。
// 输出轴承（交叉滚子，示例值）：允许倾覆力矩 ≥ 135 × 1.5 = 202.5 N·m ⇒ C（300 N·m）。
// 生活：电动窗帘电机：窗帘 8 kg、滑轨摩擦系数 0.3、绕线轮半径 20 mm、安全系数 1.2（示例值），需要 0.3 × 8 × 9.81 × 0.02 × 1.2 = 0.565 N·m ⇒ 选 0.6 N·m 那款。
const LOAD_R91 = { pk: 95, av: 52, em: 210, nout: 30, tilt: 135, sf: 1.5, ratio: 100, eta: 0.75 };
const HD_R91 = [["14-100", 7.8, 28, 11, 54, 8500, 0.09], ["17-100", 24, 54, 39, 108, 7300, 0.15], ["20-100", 40, 82, 49, 147, 6500, 0.28], ["25-100", 67, 157, 108, 284, 5600, 0.42], ["32-100", 137, 333, 216, 647, 4600, 0.89]];   // 型号、额定、反复峰值、平均、瞬时（N·m）、脂润滑最高输入 r/min、质量 kg（零件库 D-RDC-HD-CSF）
const MOT_R91 = [["M1", 0.32, 0.95, 6000, 0.065, 0.35], ["M2", 0.64, 1.9, 5000, 0.08, 0.55], ["M3", 1.0, 3.0, 4500, 0.11, 0.8], ["M4", 1.6, 4.8, 4000, 0.14, 0.95]];   // 连续、峰值 N·m、额定转速、K_t、质量（示例值）
const DRV_R91 = [["D5", 5, 10, 0.12], ["D8", 8, 15, 0.15], ["D12", 12, 25, 0.22]];   // 连续 A、峰值 A、质量 kg（示例值）
const BRG_R91 = [["A", 80, 0.18], ["B", 160, 0.3], ["C", 300, 0.48], ["D", 500, 0.75]];   // 允许倾覆力矩 N·m、质量 kg（示例值）
const CUR_R91 = { m: 8, mu: 0.3, r: 0.02, sf: 1.2, opts: [0.3, 0.6, 1.0] };
const TCUR_R91 = CUR_R91.mu * CUR_R91.m * 9.81 * CUR_R91.r * CUR_R91.sf;
function checks_R91(p) {                      // 每一项是否合格，与原因
  const L = LOAD_R91, h = HD_R91[p.rd], m = MOT_R91[p.mo], d = DRV_R91[p.dv], b = BRG_R91[p.br];
  const mpk = L.pk / (L.ratio * L.eta), mct = L.av / (L.ratio * L.eta), nin = L.nout * L.ratio;
  return {
    rd: h[2] >= L.pk && h[3] >= L.av && h[4] >= L.em && nin <= h[5], mo: m[1] >= mct && m[2] >= mpk && m[3] >= nin,
    dv: d[1] >= mct / m[4] && d[2] >= mpk / m[4], br: b[1] >= L.tilt * L.sf, mass: h[6] + m[5] + d[3] + b[2], mpk, mct, nin, ipk: mpk / m[4], ict: mct / m[4],
  };
}
const smallest_R91 = (list, ok) => list.findIndex((_, i) => ok(i));
const BEST_R91 = (() => { const rd = smallest_R91(HD_R91, (i) => checks_R91({ rd: i, mo: 0, dv: 0, br: 0 }).rd), mo = smallest_R91(MOT_R91, (i) => checks_R91({ rd, mo: i, dv: 0, br: 0 }).mo);
  const dv = smallest_R91(DRV_R91, (i) => checks_R91({ rd, mo, dv: i, br: 0 }).dv), br = smallest_R91(BRG_R91, (i) => checks_R91({ rd, mo, dv, br: i }).br); return { rd, mo, dv, br }; })();
const CURBEST_R91 = CUR_R91.opts.findIndex((t) => t >= TCUR_R91);

WQ.lab({
  title: ["R9-1 关节模组选型：电机、减速器、驱动器、轴承", "R9-1 Sizing a joint module: motor, reducer, drive and bearing"],
  goal: ["按 J2 关节的载荷，依次选谐波减速器（零件库真实样本数据）、伺服电机、驱动器和输出交叉滚子轴承：每一级都选能通过校核的最小规格，让模组最轻；再给电动窗帘选电机。第二部分算谐波减速器的寿命。",
         "From the J2 joint's loads, choose in turn a harmonic reducer (real catalogue data from the parts library), a servo motor, a drive and an output crossed-roller bearing, each the smallest size that passes its check so the module is lightest; then size a curtain motor. Part 2 works out harmonic drive life."],
  scenes: [
    { id: "bench", name: ["J2 减速器与电机", "J2 reducer and motor"], hide: ["br", "cu"],
      problem: { title: ["实验台：从输出端的载荷一级一级往里推", "Test rig: work inward from the output loads"],
                 text: ["5 kg 协作臂 J2：峰值 95 N·m、平均 52 N·m、急停瞬时 210 N·m、输出 30 r/min，减速比 100、效率 0.75。先选谐波减速器（四项都要过：反复峰值、平均、瞬时、输入转速），再选电机（连续、峰值、转速），再选驱动器（连续电流、峰值电流 = 转矩 / K_t）。", "5 kg cobot J2: peak 95 N·m, average 52 N·m, e-stop momentary 210 N·m, output 30 rpm, ratio 100, efficiency 0.75. Choose the harmonic reducer first (all four checks: repeated peak, average, momentary, input speed), then the motor (continuous, peak, speed), then the drive (continuous and peak current = torque / K_t)."] } },
    { id: "robot", robot: true, name: ["输出轴承与整个模组", "Output bearing and the whole module"], hide: ["cu"],
      problem: { title: ["机器人问题：输出端还要扛手臂的倾覆力矩", "Robot problem: the output must also carry the arm's tilting moment"],
                 text: ["手臂和负载对 J2 输出轴的倾覆力矩 135 N·m，静安全系数 1.5。选交叉滚子轴承，并让整个模组（减速器 + 电机 + 驱动器 + 轴承）每一项都合格、都是最小规格。", "The arm and payload put a 135 N·m tilting moment on J2's output; static safety factor 1.5. Choose the crossed-roller bearing, and make the whole module (reducer + motor + drive + bearing) pass every check with the smallest size of each."] } },
    { id: "life", name: ["电动窗帘电机", "Curtain motor"], hide: ["rd", "mo", "dv", "br"],
      problem: { title: ["生活中的例子：电动窗帘选多大的电机", "Everyday example: how big a motor for an electric curtain?"],
                 text: ["窗帘 8 kg，滑轨摩擦系数 0.3，电机绕线轮半径 20 mm，安全系数 1.2（示例值）。电机有 0.3、0.6、1.0 N·m 三款，选够用的最小的一款。", "The curtain is 8 kg, track friction 0.3, the motor's reel radius 20 mm, safety factor 1.2 (sample values). Motors come in 0.3, 0.6 and 1.0 N·m; choose the smallest that is enough."] } },
  ],
  params: [
    { id: "rd", name: ["谐波减速器：0 14 / 1 17 / 2 20 / 3 25 / 4 32 号（减速比 100）", "Harmonic reducer: 0 size 14 / 1 17 / 2 20 / 3 25 / 4 32 (ratio 100)"], min: 0, max: 4, step: 1, value: 0, unit: "", digits: 0 },
    { id: "mo", name: ["电机：0 M1 / 1 M2 / 2 M3 / 3 M4", "Motor: 0 M1 / 1 M2 / 2 M3 / 3 M4"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "dv", name: ["驱动器：0 D5 / 1 D8 / 2 D12", "Drive: 0 D5 / 1 D8 / 2 D12"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "br", name: ["交叉滚子轴承：0 A / 1 B / 2 C / 3 D", "Crossed-roller bearing: 0 A / 1 B / 2 C / 3 D"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "cu", name: ["窗帘电机：0 0.3 / 1 0.6 / 2 1.0 N·m", "Curtain motor: 0 0.3 / 1 0.6 / 2 1.0 N·m"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
  ],
  buttons: [{ id: "chk", name: ["校核", "Check"], primary: true }, { id: "csub", name: ["选这款窗帘电机", "Choose this curtain motor"] }],
  tasks: [
    { id: "rd", text: ["实验台：选出四项都合格的最小谐波减速器，按“校核”。", "Rig: pick the smallest harmonic reducer passing all four checks and press Check."], demo: { scene: "bench", set: { rd: BEST_R91.rd }, press: ["chk"], wait: 1 } },
    { id: "md", text: ["实验台：减速器选好后，选合格的最小电机和最小驱动器，按“校核”。", "Rig: with the reducer chosen, pick the smallest passing motor and drive and press Check."], demo: { scene: "bench", set: { rd: BEST_R91.rd, mo: BEST_R91.mo, dv: BEST_R91.dv }, press: ["chk"], wait: 1 } },
    { id: "all", robot: true, text: ["整个模组：再选输出轴承，四个部件都合格且都是最小规格。", "Whole module: choose the output bearing too; all four parts pass and each is the smallest size."], demo: { scene: "robot", set: BEST_R91, press: ["chk"], wait: 1 } },
    { id: "life", text: ["窗帘：选够用的最小电机。", "Curtain: choose the smallest motor that is enough."], demo: { scene: "life", set: { cu: CURBEST_R91 }, press: ["csub"], wait: 1 } },
  ],
  think: ["为什么从输出端往里推（先减速器、再电机、再驱动器）？谐波减速器的“平均力矩”为什么按三次方平均？选大一号减速器、小一号电机可行吗，代价是什么？模组最重的是哪一件？",
          "Why work inward from the output (reducer, then motor, then drive)? Why is the harmonic drive's average torque a cube mean? Could a larger reducer with a smaller motor work, and at what cost? Which part dominates the module's mass?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; s.res = null; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "chk" && sc !== "life") { const c = checks_R91(p); s.res = c;
      if (c.rd && p.rd === BEST_R91.rd) api.done("rd");
      if (sc === "bench" && c.rd && c.mo && c.dv && p.rd === BEST_R91.rd && p.mo === BEST_R91.mo && p.dv === BEST_R91.dv) api.done("md");
      if (sc === "robot" && c.rd && c.mo && c.dv && c.br && ["rd", "mo", "dv", "br"].every((k) => p[k] === BEST_R91[k])) api.done("all");
      const tag = (ok) => (ok ? api.T("合格", "pass") : api.T("不合格", "fail"));
      s.msg = api.T(`减速器 ${tag(c.rd)}、电机 ${tag(c.mo)}、驱动器 ${tag(c.dv)}${sc === "robot" ? `、轴承 ${tag(c.br)}` : ""}；模组质量 ${f(c.mass, 2)} kg。`, `Reducer ${tag(c.rd)}, motor ${tag(c.mo)}, drive ${tag(c.dv)}${sc === "robot" ? `, bearing ${tag(c.br)}` : ""}; module mass ${f(c.mass, 2)} kg.`) +
        (c.rd && c.mo && c.dv && (sc !== "robot" || c.br) && !(["rd", "mo", "dv"].concat(sc === "robot" ? ["br"] : []).every((k) => p[k] === BEST_R91[k])) ? api.T(" 都合格，但有的还能再小一号。", " All pass, but some part could be one size smaller.") : ""); }
    if (id === "csub" && sc === "life") { if (p.cu === CURBEST_R91) { api.done("life"); s.msg = api.T(`对了：需要 ${f(TCUR_R91, 3)} N·m，0.6 N·m 够用，0.3 不够。`, `Correct: ${f(TCUR_R91, 3)} N·m needed; 0.6 N·m is enough, 0.3 is not.`); }
      else s.msg = p.cu < CURBEST_R91 ? api.T(`不够：需要 ${f(TCUR_R91, 3)} N·m。`, `Not enough: ${f(TCUR_R91, 3)} N·m needed.`) : api.T("够用，但不是最小的。", "Enough, but not the smallest."); }
  },
  results(api, s) { const p = api.p, c = checks_R91(p); void s; return { rd: HD_R91[p.rd][0], mo: MOT_R91[p.mo][0], dv: DRV_R91[p.dv][0], br: BRG_R91[p.br][0], mass: c.mass.toFixed(2), mpk: c.mpk.toFixed(2), mct: c.mct.toFixed(2), nin: String(c.nin), ipk: c.ipk.toFixed(1), ict: c.ict.toFixed(1), mreq: (LOAD_R91.tilt * LOAD_R91.sf).toFixed(1), tcur: TCUR_R91.toFixed(3), best: `${HD_R91[BEST_R91.rd][0]}, ${MOT_R91[BEST_R91.mo][0]}, ${DRV_R91[BEST_R91.dv][0]}, ${BRG_R91[BEST_R91.br][0]}` }; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, rows = [], c = checks_R91(p);
    if (api.scene !== "life") {
      const h = HD_R91[p.rd], m = MOT_R91[p.mo], d = DRV_R91[p.dv];
      rows.push([["减速器 " + h[0], "Reducer " + h[0]], api.T(`反复峰值 ${h[2]}、平均 ${h[3]}、瞬时 ${h[4]} N·m，最高输入 ${h[5]} r/min，${h[6]} kg`, `repeated peak ${h[2]}, average ${h[3]}, momentary ${h[4]} N·m, max input ${h[5]} rpm, ${h[6]} kg`)],
        [["电机 " + m[0] + api.T("（示例值）", " (sample)"), "Motor " + m[0]], api.T(`连续 ${m[1]}、峰值 ${m[2]} N·m，${m[3]} r/min，K_t ${m[4]}，${m[5]} kg；需要 ${f(c.mct, 2)} / ${f(c.mpk, 2)} N·m、${c.nin} r/min`, `continuous ${m[1]}, peak ${m[2]} N·m, ${m[3]} rpm, K_t ${m[4]}, ${m[5]} kg; needs ${f(c.mct, 2)} / ${f(c.mpk, 2)} N·m, ${c.nin} rpm`)],
        [["驱动器 " + d[0], "Drive " + d[0]], api.T(`连续 ${d[1]} A、峰值 ${d[2]} A；需要 ${f(c.ict, 1)} / ${f(c.ipk, 1)} A`, `continuous ${d[1]} A, peak ${d[2]} A; needs ${f(c.ict, 1)} / ${f(c.ipk, 1)} A`)]);
      if (api.scene === "robot") { const b = BRG_R91[p.br]; rows.push([["轴承 " + b[0], "Bearing " + b[0]], api.T(`允许倾覆力矩 ${b[1]} N·m（需要 ${f(LOAD_R91.tilt * LOAD_R91.sf, 1)}），${b[2]} kg`, `allows ${b[1]} N·m tilt (needs ${f(LOAD_R91.tilt * LOAD_R91.sf, 1)}), ${b[2]} kg`)]); }
    }
    if (api.scene === "life") rows.push([["当前电机", "Current motor"], `${CUR_R91.opts[p.cu]} N·m`]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink"), p = api.p;
    if (sc === "life") { const y = h * 0.3; api.line(w * 0.1, y, w * 0.9, y, ink, 4); for (let i = 0; i < 9; i++) api.rect(w * 0.12 + i * 26, y + 4, 22, h * 0.5, i % 2 ? "#ffe0b2" : "#ffcc80", null); api.rect(w * 0.82, y - 22, 50, 26, "#90a4ae", ink, 4); api.label("M", w * 0.82 + 25, y - 4, ink, 13, "center");
      api.label(api.T("8 kg 窗帘，摩擦系数 0.3，绕线轮 r = 20 mm", "8 kg curtain, friction 0.3, reel r = 20 mm"), w * 0.1, h * 0.12, mu, 12); return; }
    const c = s.res || checks_R91(p), parts = [[api.T("减速器", "reducer"), HD_R91[p.rd][0], c.rd, HD_R91[p.rd][6]], [api.T("电机", "motor"), MOT_R91[p.mo][0], c.mo, MOT_R91[p.mo][5]], [api.T("驱动器", "drive"), DRV_R91[p.dv][0], c.dv, DRV_R91[p.dv][3]]];
    if (sc === "robot") parts.unshift([api.T("轴承", "bearing"), BRG_R91[p.br][0], c.br, BRG_R91[p.br][2]]);
    const y = h * 0.42, x0 = w * 0.06, bw = (w * 0.88) / parts.length;
    parts.forEach((q, i) => { const x = x0 + i * bw, hh = 40 + q[3] * 120; api.rect(x + 8, y - hh / 2, bw - 16, hh, s.res ? (q[2] ? "#c8e6c9" : "#ffcdd2") : "#eceff1", ink, 8);
      api.label(q[0], x + bw / 2, y - 6, ink, 13, "center"); api.label(q[1], x + bw / 2, y + 12, ink, 12, "center"); api.label(`${q[3]} kg`, x + bw / 2, y + hh / 2 + 16, mu, 11, "center"); if (i < parts.length - 1) api.arrow(x + bw - 6, y, x + bw + 6, y, mu, 1.5); });
    api.label(api.T("输出端 ← 往里推 →", "output side ← working inward →"), x0, h * 0.1, mu, 12);
    api.label(api.T(`模组质量 ${api.fmt(c.mass, 2)} kg（绿：合格　红：不合格，按“校核”上色）`, `module mass ${api.fmt(c.mass, 2)} kg (green pass, red fail after Check)`), x0, h * 0.86, ink, 12);
    api.label(api.T("减速器：零件库 Harmonic Drive 样本；其余为示例值", "Reducer: library catalogue data; others are samples"), x0, h * 0.93, mu, 10);
  },
});
