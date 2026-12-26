// R9-4 轻量化设计（设计性，规划作品“一个轻量化的机器人臂段或关节结构”；第 207 轮新写，第二部分取自《机器人学》31.1，第三部分 31.2）。
// 小臂管（悬臂，长 0.36 m，示例值）：末端挂腕部 + 负载共 7 kg，加管子自重（均布）。设计变量：材料、外径 D（≤ 90 mm）、壁厚 t。
// 约束：末端弯曲下沉 ≤ 0.15 mm（只算管子弯曲：F L³/(3EI) + wL⁴/(8EI)）；根部弯曲应力 ≤ 许用值；一阶频率 ≥ 40 Hz（f = √(3EI/L³/(M + 0.236 m_管))/2π）；壁厚不小于工艺最小值。
// 材料（示例值）：铝合金 6061 E 69 GPa、ρ 2700、许用 90 MPa、最小壁厚 1.5 mm；结构钢 200 GPa、7850、150 MPa、1.0 mm；碳纤维管 100 GPa、1600、200 MPa、2.0 mm。
// 本程序网格搜索（D 1 mm、t 0.1 mm）的最轻解：40 Hz 时铝 Φ58 × 1.5（0.259 kg）、钢 Φ47 × 1.0（0.408 kg）、碳纤维 Φ48 × 2.0（0.166 kg）；60 Hz 时 0.337 / 0.524 / 0.214 kg。
//   刚度（下沉、频率）卡住而不是强度：应力只有许用值的 5%～10%——机器人臂段是按刚度设计的。
// 机器人：节拍加快，控制带宽要求小臂一阶频率 ≥ 60 Hz，重新设计。
// 生活：自行车车架管：同样外径、同样弯曲刚度时，铝管和钢管一样重（ρ/E 几乎相同：2700/69 ≈ 7850/200）——铝车架靠加粗管子才变轻。
const LINK_R94 = { L: 0.36, Mtip: 7, g: 9.81 }, MAT_R94 = [["铝合金 6061", "Al 6061", 69e9, 2700, 90e6, 1.5], ["结构钢", "steel", 200e9, 7850, 150e6, 1.0], ["碳纤维管", "CFRP tube", 100e9, 1600, 200e6, 2.0]];   // E、ρ、许用应力、最小壁厚 mm（示例值）
function tube_R94(mi, Dmm, tmm, flim) {        // 返回 {mass, defl(mm), sig(MPa), f(Hz), ok, why}
  const m = MAT_R94[mi], D = Dmm / 1000, t = tmm / 1000, d = D - 2 * t, L = LINK_R94.L; if (d <= 0) return { ok: false, why: "geom" };
  const I = Math.PI * (D ** 4 - d ** 4) / 64, A = Math.PI * (D * D - d * d) / 4, w = m[3] * A * LINK_R94.g, F = LINK_R94.Mtip * LINK_R94.g, EI = m[2] * I;
  const defl = (F * L ** 3 / (3 * EI) + w * L ** 4 / (8 * EI)) * 1000, sig = (F * L + w * L * L / 2) * (D / 2) / I / 1e6, mass = m[3] * A * L;
  const f = Math.sqrt(3 * EI / L ** 3 / (LINK_R94.Mtip + 0.236 * mass)) / (2 * Math.PI);
  const why = [];
  if (defl > 0.15) why.push("defl"); if (sig > m[4] / 1e6) why.push("sig"); if (f < flim) why.push("f"); if (tmm < m[5] - 1e-9) why.push("t"); if (Dmm > 90) why.push("D");
  return { mass, defl, sig, f, ok: !why.length, why };
}
function optimum_R94(mi, flim) { let best = null; for (let D = 30; D <= 90; D += 1) for (let t = 0.5; t <= 6; t += 0.1) { const r = tube_R94(mi, D, +t.toFixed(1), flim); if (r.ok && (!best || r.mass < best.mass)) best = { ...r, D, t: +t.toFixed(1) }; } return best; }
const OPT_R94 = { 40: [0, 1, 2].map((i) => optimum_R94(i, 40)), 60: [0, 1, 2].map((i) => optimum_R94(i, 60)) };
const BIKE_R94 = (MAT_R94[0][3] * MAT_R94[1][2]) / (MAT_R94[1][3] * MAT_R94[0][2]), best_R94 = {};

WQ.lab({
  title: ["R9-4 轻量化设计", "R9-4 Lightweight design"],
  goal: ["给机器人小臂管选材料、外径和壁厚，在下沉、应力、一阶频率和工艺壁厚的约束下做到最轻；比较铝、钢、碳纤维三种材料；节拍加快、频率要求提高后重新设计；再想想自行车铝车架为什么要用粗管子。第二部分改截面看整臂变形和重量，第三部分看手臂的振动。",
         "Choose material, outer diameter and wall thickness for a robot forearm tube to make it as light as possible within limits on deflection, stress, natural frequency and minimum wall; compare aluminium, steel and carbon fibre; redesign when a faster cycle raises the frequency requirement; and see why aluminium bike frames use fat tubes. Part 2 changes sections to see whole-arm deflection and weight; Part 3 looks at arm vibration."],
  scenes: [
    { id: "bench", name: ["小臂管设计", "Forearm tube design"], hide: ["bin"],
      problem: { title: ["实验台：既要够硬，又要尽量轻", "Test rig: stiff enough, yet as light as possible"],
                 text: ["小臂管长 0.36 m，末端挂 7 kg（腕部 + 负载）。约束：末端下沉 ≤ 0.15 mm、应力 ≤ 许用、一阶频率 ≥ 40 Hz、壁厚 ≥ 工艺最小值、外径 ≤ 90 mm。改材料、D、t，按“校核”看质量和各项是否满足。", "Forearm tube 0.36 m long with 7 kg at the end (wrist + payload). Limits: tip deflection ≤ 0.15 mm, stress ≤ allowable, first frequency ≥ 40 Hz, wall ≥ the process minimum, OD ≤ 90 mm. Change material, D and t and press Check to see the mass and which limits hold."] } },
    { id: "robot", robot: true, name: ["频率要求提高到 60 Hz", "Frequency raised to 60 Hz"], hide: ["bin"],
      problem: { title: ["机器人问题：节拍加快，小臂要更“硬”", "Robot problem: a faster cycle needs a stiffer forearm"],
                 text: ["为缩短节拍，控制带宽提高，要求小臂一阶频率 ≥ 60 Hz（其余约束不变）。重新设计，质量不超过该材料最轻解的 10%。", "To shorten the cycle the control bandwidth goes up, so the forearm's first frequency must be ≥ 60 Hz (other limits unchanged). Redesign within 10% of the lightest solution for that material."] } },
    { id: "life", name: ["自行车车架", "Bicycle frame"], hide: ["mat", "D", "t"],
      problem: { title: ["生活中的例子：铝车架一定比钢车架轻吗", "Everyday example: is an aluminium frame always lighter than steel?"],
                 text: ["车架管外径不变，要求弯曲刚度 EI 一样（薄壁管 I ≈ πD³t/8）。铝管（E 69 GPa、ρ 2700）和钢管（E 200 GPa、ρ 7850）的质量比 m_铝/m_钢 是多少？", "Keeping the tube OD fixed and requiring the same bending stiffness EI (thin wall, I ≈ πD³t/8), what is the mass ratio m_Al/m_steel for aluminium (E 69 GPa, ρ 2700) versus steel (E 200 GPa, ρ 7850)?"] } },
  ],
  params: [
    { id: "mat", name: ["材料：0 铝合金 / 1 钢 / 2 碳纤维", "Material: 0 aluminium / 1 steel / 2 carbon fibre"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "D", name: ["外径 D", "Outer diameter D"], min: 30, max: 90, step: 1, value: 40, unit: "mm", digits: 0 },
    { id: "t", name: ["壁厚 t", "Wall thickness t"], min: 0.5, max: 6, step: 0.1, value: 3, unit: "mm", digits: 1 },
    { id: "bin", name: ["你算出的质量比", "Your mass ratio"], min: 0, max: 3, step: 0.001, value: 0, unit: "", digits: 3 },
  ],
  buttons: [{ id: "chk", name: ["校核", "Check"], primary: true }, { id: "bsub", name: ["提交质量比", "Submit ratio"] }],
  tasks: [
    { id: "des", text: ["实验台：任选材料，满足全部约束，质量不超过该材料最轻解的 10%。", "Rig: any material, all limits met, mass within 10% of that material's lightest solution."], demo: { scene: "bench", set: { mat: 2, D: OPT_R94[40][2].D, t: OPT_R94[40][2].t }, press: ["chk"], wait: 1 } },
    { id: "cmp", text: ["实验台：三种材料各做出一个合格且在最轻解 10% 以内的设计，比较质量（表 1）。", "Rig: for each of the three materials, a passing design within 10% of its lightest; compare the masses (Table 1)."],
      demo: { scene: "bench", steps: [0, 1, 2].map((i) => ({ set: { mat: i, D: OPT_R94[40][i].D, t: OPT_R94[40][i].t }, press: ["chk"] })), press: [], wait: 1 } },
    { id: "f60", robot: true, text: ["60 Hz：重新设计，全部约束满足，质量不超过该材料最轻解的 10%。", "60 Hz: redesign meeting all limits within 10% of that material's lightest solution."], demo: { scene: "robot", set: { mat: 2, D: OPT_R94[60][2].D, t: OPT_R94[60][2].t }, press: ["chk"], wait: 1 } },
    { id: "life", text: ["车架：算铝管与钢管的质量比，提交（差 2% 以内）。", "Frame: compute the aluminium-to-steel mass ratio and submit (within 2%)."], demo: { scene: "life", set: { bin: +BIKE_R94.toFixed(3) }, press: ["bsub"], wait: 1 } },
  ],
  think: ["为什么机器人臂段按刚度而不是强度设计？同样质量下，管子做粗、做薄为什么更硬（I 与 D³ 成正比）？壁厚为什么不能无限薄（局部屈曲、连接件、加工）？碳纤维最轻，代价是什么（成本、连接、各向异性）？",
          "Why are robot links sized for stiffness rather than strength? For the same mass, why is a fatter, thinner tube stiffer (I grows with D³)? Why can the wall not be arbitrarily thin (local buckling, joints, manufacturing)? Carbon fibre is lightest: at what cost (price, joining, anisotropy)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; s.res = null; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "chk" && sc !== "life") { const flim = sc === "robot" ? 60 : 40, r = tube_R94(p.mat, p.D, p.t, flim), opt = OPT_R94[flim][p.mat]; s.res = r;
      const good = r.ok && r.mass <= 1.1 * opt.mass;
      if (sc === "bench" && good) { api.done("des"); best_R94[p.mat] = Math.min(best_R94[p.mat] ?? Infinity, r.mass); if ([0, 1, 2].every((k) => best_R94[k] != null)) api.done("cmp"); }
      if (sc === "robot" && good) api.done("f60");
      const names = { defl: api.T("下沉超了", "deflection over"), sig: api.T("应力超了", "stress over"), f: api.T("频率不够", "frequency too low"), t: api.T("壁厚低于工艺最小值", "wall below the minimum"), D: api.T("外径超 90 mm", "OD over 90 mm"), geom: api.T("壁太厚", "wall too thick") };
      s.msg = r.why && r.why.length && r.why[0] === "geom" ? names.geom : api.T(`质量 ${f(r.mass, 3)} kg，下沉 ${f(r.defl, 3)} mm，应力 ${f(r.sig, 1)} MPa，一阶 ${f(r.f, 1)} Hz。`, `Mass ${f(r.mass, 3)} kg, deflection ${f(r.defl, 3)} mm, stress ${f(r.sig, 1)} MPa, first mode ${f(r.f, 1)} Hz.`) +
        (r.ok ? (good ? api.T(` 合格，离最轻解（${f(opt.mass, 3)} kg）不到 10%。`, ` Pass, within 10% of the lightest (${f(opt.mass, 3)} kg).`) : api.T(" 合格，但还能更轻。", " Passes, but it can be lighter.")) : " " + r.why.map((k) => names[k]).join(api.T("、", ", ")) + api.T("。", ".")); }
    if (id === "bsub" && sc === "life") { if (Math.abs(p.bin - BIKE_R94) <= 0.02 * BIKE_R94) { api.done("life"); s.msg = api.T(`对了：t ∝ 1/E，m ∝ ρt，比值 = (ρ_铝/E_铝)/(ρ_钢/E_钢) = ${f(BIKE_R94, 3)}——几乎一样重。`, `Correct: t ∝ 1/E, m ∝ ρt, ratio = (ρ_Al/E_Al)/(ρ_st/E_st) = ${f(BIKE_R94, 3)}: almost the same.`); }
      else s.msg = api.T("不对：同外径同 EI 时壁厚与 E 成反比，质量与 ρ × 壁厚成正比。", "Not right: at the same OD and EI the wall scales as 1/E, and mass as ρ × wall."); }
  },
  results(api, s) { const p = api.p, r = tube_R94(p.mat, p.D, p.t, api.scene === "robot" ? 60 : 40), o = { mat: api.T(MAT_R94[p.mat][0], MAT_R94[p.mat][1]), D: String(p.D), t: String(p.t), bike: BIKE_R94.toFixed(3) };
    if (r.mass != null) { o.m = r.mass.toFixed(3); o.defl = r.defl.toFixed(3); o.sig = r.sig.toFixed(1); o.f = r.f.toFixed(1); }
    [0, 1, 2].forEach((k) => { o[`b${k}`] = best_R94[k] != null ? best_R94[k].toFixed(3) : ""; o[`o${k}`] = OPT_R94[40][k].mass.toFixed(3); o[`q${k}`] = OPT_R94[60][k].mass.toFixed(3); }); void s; return o; },
  readouts(api, s) { const p = api.p, m = MAT_R94[p.mat], rows = [];
    if (api.scene !== "life") rows.push([[api.T(m[0], m[1]), api.T(m[0], m[1])], api.T(`E ${m[2] / 1e9} GPa、ρ ${m[3]} kg/m³、许用 ${m[4] / 1e6} MPa、最小壁厚 ${m[5]} mm（示例值）`, `E ${m[2] / 1e9} GPa, ρ ${m[3]} kg/m³, allowable ${m[4] / 1e6} MPa, min wall ${m[5]} mm (sample)`)],
      [["三种材料已做出的合格设计", "Passing designs so far"], [0, 1, 2].map((k) => best_R94[k] != null ? `${api.T(MAT_R94[k][0], MAT_R94[k][1])} ${api.fmt(best_R94[k], 3)} kg` : null).filter(Boolean).join("; ") || "—"]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink"), p = api.p;
    if (sc === "life") { const y = h * 0.45; [[0.3, 2.4, "#b0bec5", api.T("钢管 壁 1.0", "steel 1.0 mm")], [0.7, 2.4 * 200 / 69, "#90caf9", api.T("铝管 壁 2.9", "Al 2.9 mm")]].forEach(([x, t, c, l]) => { api.circle(w * x, y, 60, c, ink); api.circle(w * x, y, 60 - t * 4, "#fff", ink); api.label(l, w * x, y + 84, ink, 12, "center"); });
      api.label(api.T("同外径、同弯曲刚度", "same OD, same bending stiffness"), w * 0.06, h * 0.1, mu, 12); return; }
    const L = w * 0.55, x0 = w * 0.08, y0 = h * 0.35, Dpx = 20 + (p.D - 30) * 0.9, tpx = Math.max(1.5, p.t * 2.2), col = ["#90caf9", "#b0bec5", "#424242"][p.mat];
    api.rect(x0 - 20, y0 - 60, 20, 120, "#cfd8dc", ink); api.rect(x0, y0 - Dpx / 2, L, Dpx, col, ink); api.rect(x0, y0 - Dpx / 2 + tpx, L, Dpx - 2 * tpx, "rgba(255,255,255,0.75)", null);
    api.rect(x0 + L, y0 - 22, 40, 44, "#ffcc80", ink, 6); api.label("7 kg", x0 + L + 20, y0 + 4, ink, 12, "center"); api.arrow(x0 + L + 20, y0 + 26, x0 + L + 20, y0 + 60, css("--red"), 2);
    const cx = w * 0.82, cy = y0, R = 20 + (p.D - 30) * 0.9; api.circle(cx, cy, R / 1.0 * 0.9, col, ink); api.circle(cx, cy, Math.max(1, R * 0.9 - tpx), "#fff", ink); api.label(`Φ${p.D} × ${p.t} mm`, cx, cy + R + 16, ink, 12, "center");
    const r = s.res || tube_R94(p.mat, p.D, p.t, sc === "robot" ? 60 : 40);
    if (r.mass != null) { const bars = [[api.T("下沉 / 0.15 mm", "deflection / 0.15 mm"), r.defl / 0.15], [api.T("应力 / 许用", "stress / allowable"), r.sig / (MAT_R94[p.mat][4] / 1e6)], [api.T(`频率要求 / 实际`, "required / actual frequency"), (sc === "robot" ? 60 : 40) / r.f]];
      const bx = w * 0.1, by = h * 0.62, bw = w * 0.8; bars.forEach((b, i) => { const y = by + i * 34, v = Math.min(b[1], 2); const g0 = 300; api.rect(bx + g0, y, bw - g0, 18, "#eceff1"); api.rect(bx + g0, y, (bw - g0) * v / 2, 18, b[1] <= 1 ? "#66bb6a" : "#ef5350"); api.line(bx + g0 + (bw - g0) / 2, y - 3, bx + g0 + (bw - g0) / 2, y + 21, ink, 1.5); api.label(b[0], bx, y + 14, ink, 12); api.label(api.fmt(b[1], 2), bx + g0 + (bw - g0) * v / 2 + 6, y + 14, ink, 11); });
      api.label(api.T(`质量 ${api.fmt(r.mass, 3)} kg（竖线 = 1，超过就不合格）`, `mass ${api.fmt(r.mass, 3)} kg (line = 1; beyond it fails)`), bx, by - 12, ink, 13); }
  },
});
