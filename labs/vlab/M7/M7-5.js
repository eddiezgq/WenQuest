// M7-5 后处理与程序验证（第 207 轮新写）。对标 CAM 后处理器与程序校验：同一条刀位轨迹按不同控制系统的格式输出；上机前校验程序（报警、圆弧、刀补）。
// R 编程：|R| 相同的起终点之间有两段圆弧，R 为正取不大于 180° 的那段、R 为负取大于 180° 的那段。
// 机器人后处理：KUKA KRL 的轨迹速度 $VEL.CP 单位是 m/s；激光雕刻机（GRBL）激光模式下 M4 按实际速度调功率，M3 恒功率，S 满量程 1000（$30 = 1000）。
// —— G 代码解释器（第 207 轮 M7 各项共用的同一份，按项加后缀）——
// 支持：G00/G01/G02/G03（I/J/K 或 R，R 为负表示大于 180° 的圆弧）、G17/G18、G90/G91、G21（G20 报错，只用公制）、
//   G40/G41/G42 + D（铣削刀具半径补偿，按交点法连接）、G81/G80（钻孔循环，G98 回初始平面、G99 回 R 平面）、
//   F、S、T、M03/M04/M05、M06、M08/M09、M30/M02，E（3D 打印挤出）。车床模式 X 为直径、F 为 mm/r（G99），铣床 F 为 mm/min。
function gcode_M75(text, cfg) {
  const lathe = cfg.mode === "lathe", printer = cfg.mode === "printer";
  const st = { x: (cfg.start || {}).x || 0, y: (cfg.start || {}).y || 0, z: (cfg.start || {}).z || 0, e: 0, mot: 0, abs: true, plane: lathe ? 18 : 17, F: 0, S: 0, spin: false, T: 0, comp: 40, D: 0, cyc: null, ret: 98, end: false, toolOn: !!cfg.toolOn };
  const moves = [], errors = [], warns = [], E = (ln, zh, en) => { if (!errors.some((q) => q.zh === zh)) errors.push({ ln, zh, en }); }, W = (ln, zh, en) => warns.push({ ln, zh, en });
  const lines = String(text).split(/\r?\n/);
  let chain = null;
  const arcPts = (a0, b0, a1, b1, ca, cb, cw) => { const r = Math.hypot(a0 - ca, b0 - cb); let t0 = Math.atan2(b0 - cb, a0 - ca), t1 = Math.atan2(b1 - cb, a1 - ca);
    if (cw) { while (t1 >= t0 - 1e-12) t1 -= 2 * Math.PI; } else { while (t1 <= t0 + 1e-12) t1 += 2 * Math.PI; }
    if (Math.hypot(a1 - a0, b1 - b0) < 1e-9) t1 = t0 + (cw ? -2 : 2) * Math.PI;
    const n = Math.max(4, Math.ceil(Math.abs(t1 - t0) / (Math.PI / 90))), out = []; for (let k = 0; k <= n; k++) { const t = t0 + (t1 - t0) * k / n; out.push([ca + r * Math.cos(t), cb + r * Math.sin(t)]); } return { pts: out, r, sweep: Math.abs(t1 - t0) }; };
  const P = (o) => (lathe ? [o.z, o.x] : [o.x, o.y, o.z]);
  const add = (ln, kind, from, to, pts) => { const L = pts.reduce((s, q, i) => (i ? s + Math.hypot(...q.map((v, k) => v - pts[i - 1][k])) : 0), 0); moves.push({ ln, kind, from, to, pts, len: L, F: st.F, S: st.S, T: st.T, comp: st.comp }); return moves[moves.length - 1]; };
  lines.forEach((raw, i) => {
    const ln = i + 1; if (st.end) return;
    const s = raw.replace(/\(.*?\)/g, "").replace(/;.*$/, "").trim().toUpperCase(); if (!s || s === "%") return;
    const words = [...s.matchAll(/([A-Z])\s*([-+]?\d*\.?\d+)/g)].map((m) => [m[1], +m[2]]); if (!words.length) { W(ln, "看不懂这一行", "cannot read this line"); return; }
    const get = (L) => { const w = words.filter((q) => q[0] === L); return w.length ? w[w.length - 1][1] : undefined; };
    const G = words.filter((q) => q[0] === "G").map((q) => q[1]), M = words.filter((q) => q[0] === "M").map((q) => q[1]);
    let newMot = null;
    G.forEach((g) => { if ([0, 1, 2, 3].includes(g)) newMot = g; else if (g === 17 || g === 18) st.plane = g; else if (g === 90) st.abs = true; else if (g === 91) st.abs = false; else if (g === 21 || g === 97 || g === 99 || g === 54 || g === 94 || g === 49 || g === 43) {}
      else if (g === 20) E(ln, "只用公制（G21），不要用 G20", "metric only (G21); do not use G20"); else if (g === 40 || g === 41 || g === 42) st.newComp = g; else if (g === 81) { st.cyc = { Z: get("Z"), R: get("R") }; newMot = 81; } else if (g === 80) { st.cyc = null; if (st.mot === 81) st.mot = 0; }
      else if (g === 98 || g === 99) st.ret = g; else W(ln, `不认识的 G${g}，跳过`, `unknown G${g}, skipped`); });
    M.forEach((m) => { if (m === 3 || m === 4) st.spin = true; else if (m === 5) st.spin = false; else if (m === 30 || m === 2) st.end = true; else if ([6, 8, 9, 0, 1].includes(m)) {} else if (printer && [104, 109, 140, 190, 106, 107, 82, 83, 84].includes(m)) {} else W(ln, `不认识的 M${m}`, `unknown M${m}`); });
    if (get("F") !== undefined) st.F = get("F"); if (get("S") !== undefined) st.S = get("S"); if (get("T") !== undefined) st.T = get("T"); if (get("D") !== undefined) st.D = get("D");
    if (printer && get("S") !== undefined && words.some((q) => q[0] === "M")) st.S = st.S;   // M104 S.. 是温度，不当转速
    if (newMot !== null) st.mot = newMot;
    const has = words.some((q) => "XYZ".includes(q[0])) || (st.mot === 2 || st.mot === 3) && (get("I") !== undefined || get("J") !== undefined || get("K") !== undefined);
    if (st.newComp !== undefined && st.newComp !== st.comp) { if (lathe && st.newComp !== 40) W(ln, "本实验台车削不做刀尖半径补偿", "no nose-radius compensation on this lathe"); else { if (st.newComp !== 40) { chain = { side: st.newComp, r: (cfg.tools || {})[st.D] || 0, start: moves.length, ln }; if (!(cfg.tools || {})[st.D]) E(ln, `刀补号 D${st.D} 没有登记半径`, `offset D${st.D} has no radius`); } st.comp = st.newComp; st.compChanged = true; } }
    delete st.newComp;
    if (!has) { st.compChanged = false; return; }
    const tgt = { ...st }, val = (L, cur, dia) => { const v = get(L); if (v === undefined) return cur; const u = dia ? v / 2 : v; return st.abs ? u : cur + u; };
    tgt.x = val("X", st.x, lathe); tgt.y = lathe ? 0 : val("Y", st.y); tgt.z = val("Z", st.z);
    const from = P(st), to = P(tgt), e1 = get("E") !== undefined ? (st.abs ? get("E") : st.e + get("E")) : st.e;
    if (st.mot === 81) { if (!st.cyc || st.cyc.Z === undefined || st.cyc.R === undefined) { E(ln, "G81 要写 Z（孔底）和 R（R 平面）", "G81 needs Z (bottom) and R (R plane)"); return; }
      if (!st.spin) E(ln, "主轴没开（M03）就钻孔", "drilling with the spindle off"); if (!st.F) E(ln, "没有进给速度 F", "no feed rate F");
      const z0 = st.z, a = [tgt.x, tgt.y, z0], b = [tgt.x, tgt.y, st.cyc.R], c = [tgt.x, tgt.y, st.cyc.Z];
      add(ln, "rapid", from, a, [from, a]); add(ln, "rapid", a, b, [a, b]); add(ln, "feed", b, c, [b, c]).hole = true; const back = [tgt.x, tgt.y, st.ret === 98 ? z0 : st.cyc.R]; add(ln, "rapid", c, back, [c, back]);
      st.x = tgt.x; st.y = tgt.y; st.z = back[2]; return; }
    let pts = [from, to], kind = st.mot === 0 ? "rapid" : "feed";
    if (printer) kind = st.mot === 0 ? "rapid" : (e1 > st.e + 1e-9 ? "extrude" : "travel");
    if (st.mot === 2 || st.mot === 3) {
      const cw = st.mot === 2, ia = lathe ? 1 : 0, ib = lathe ? 0 : 1;      // 车床：平面坐标 (z, x)，z 横轴、x 纵轴
      const A0 = from[0], B0 = from[1], A1 = to[0], B1 = to[1]; let ca, cb;
      const R = get("R");
      if (R !== undefined) { const dx = A1 - A0, dy = B1 - B0, d = Math.hypot(dx, dy); if (d < 1e-9 || Math.abs(R) < d / 2 - 1e-6) { E(ln, `R${R} 太小，够不着终点`, `R${R} is too small to reach the end point`); st.x = tgt.x; st.y = tgt.y; st.z = tgt.z; return; }
        const h = Math.sqrt(Math.max(0, R * R - d * d / 4)), mx = (A0 + A1) / 2, my = (B0 + B1) / 2, ux = -dy / d, uy = dx / d, sgn = (cw ? -1 : 1) * (R > 0 ? 1 : -1); ca = mx + sgn * h * ux; cb = my + sgn * h * uy; }
      else { const I = get("I") || 0, J = get("J") || 0, K = get("K") || 0; if (lathe) { ca = A0 + K; cb = B0 + I; } else { ca = A0 + I; cb = B0 + J; } }
      const r0 = Math.hypot(A0 - ca, B0 - cb), r1 = Math.hypot(A1 - ca, B1 - cb);
      if (Math.abs(r0 - r1) > 0.01) E(ln, `圆弧终点不在圆上（起点半径 ${r0.toFixed(3)}，终点半径 ${r1.toFixed(3)}）`, `arc end is not on the circle (radius ${r0.toFixed(3)} vs ${r1.toFixed(3)})`);
      const arc = arcPts(A0, B0, A1, B1, ca, cb, cw); st.arcGeo = { type: "arc", c: [ca, cb], cw, R: r0 }; pts = arc.pts.map((q, k) => (lathe ? [q[0], q[1]] : [q[0], q[1], from[2] + (to[2] - from[2]) * k / (arc.pts.length - 1)]));
      void ia; void ib;
    }
    if (kind === "feed" && !printer) { if (!st.F) E(ln, "没有进给速度 F", "no feed rate F"); if (!st.spin) E(ln, "主轴没开（M03）就切削", "cutting with the spindle off"); }
    const mv = add(ln, kind, from, to, pts); mv.geo = st.arcGeo || { type: "line" }; st.arcGeo = null; mv.de = e1 - st.e; if (st.compChanged) mv.compStart = true; st.compChanged = false;
    if (chain && st.comp === 40 && !mv.compStart) {} 
    if (chain && st.comp === 40) { chain.end = moves.length - 1; offsetChain_M75(moves, chain); chain = null; }
    st.x = tgt.x; st.y = tgt.y; st.z = tgt.z; st.e = e1;
  });
  if (chain) { E(chain.ln, "刀补没有取消（G40）", "cutter compensation never cancelled (G40)"); chain.end = moves.length - 1; offsetChain_M75(moves, chain); }
  if (!st.end && !printer) W(lines.length, "没有程序结束 M30", "no program end M30");
  const rapid = cfg.rapid || 8000; let tf = 0, tr = 0, lf = 0, lr = 0;
  moves.forEach((m) => { if (m.kind === "rapid" || m.kind === "travel") { lr += m.len; tr += m.len / (m.kind === "travel" ? (m.F || rapid) : rapid); } else { lf += m.len; const v = lathe ? m.F * m.S : m.F; if (v > 0) tf += m.len / v; } });
  return { moves, errors, warns, lenFeed: lf, lenRapid: lr, tFeed: tf, tRapid: tr, end: st };
}
function offsetChain_M75(moves, ch) {          // 刀补：G41/G42 到 G40 之间的段按交点法偏移 r；直线平移，圆弧改半径；拐角取两条偏移线切线的交点
  const seg = moves.slice(ch.start, ch.end + 1); if (seg.length < 2 || !ch.r) return;
  const side = ch.side === 41 ? 1 : -1, r = ch.r, n = seg.length;
  const unit = (d) => { const L = Math.hypot(d[0], d[1]) || 1; return [d[0] / L, d[1] / L]; };
  const tan = (m, atEnd) => { const g = m.geo || { type: "line" }, q = atEnd ? m.to : m.from;
    if (g.type === "arc") { const rx = q[0] - g.c[0], ry = q[1] - g.c[1]; return unit(g.cw ? [ry, -rx] : [-ry, rx]); } return unit([m.to[0] - m.from[0], m.to[1] - m.from[1]]); };
  const nl = (t) => [-t[1] * side, t[0] * side];
  const P = []; P[0] = seg[0].from.slice();
  for (let k = 0; k < n - 1; k++) {
    const b = seg[k].to, t1 = tan(seg[k], true), t2 = tan(seg[k + 1], false), n1 = nl(t1), n2 = nl(t2);
    if (k === 0) { P[1] = [b[0] + n2[0] * r, b[1] + n2[1] * r, b[2]]; continue; }
    if (k === n - 2) { P[k + 1] = [b[0] + n1[0] * r, b[1] + n1[1] * r, b[2]]; continue; }
    const cr = t1[0] * t2[1] - t1[1] * t2[0];
    if (Math.abs(cr) < 1e-9 && t1[0] * t2[0] + t1[1] * t2[1] > 0) { P[k + 1] = [b[0] + n1[0] * r, b[1] + n1[1] * r, b[2]]; continue; }
    const p1 = [b[0] + n1[0] * r, b[1] + n1[1] * r], p2 = [b[0] + n2[0] * r, b[1] + n2[1] * r], t = ((p2[0] - p1[0]) * t2[1] - (p2[1] - p1[1]) * t2[0]) / cr;
    P[k + 1] = [p1[0] + t1[0] * t, p1[1] + t1[1] * t, b[2]];
  }
  P[n] = seg[n - 1].to.slice();
  seg.forEach((m, k) => { const a = P[k], b = P[k + 1], g = m.geo || { type: "line" };
    if (g.type === "arc" && k > 0 && k < n - 1) { const R2 = Math.hypot(a[0] - g.c[0], a[1] - g.c[1]); let t0 = Math.atan2(a[1] - g.c[1], a[0] - g.c[0]), t1 = Math.atan2(b[1] - g.c[1], b[0] - g.c[0]);
      if (g.cw) { while (t1 >= t0 - 1e-12) t1 -= 2 * Math.PI; } else { while (t1 <= t0 + 1e-12) t1 += 2 * Math.PI; }
      const N = Math.max(4, Math.ceil(Math.abs(t1 - t0) / (Math.PI / 90))); m.pts = []; for (let j = 0; j <= N; j++) { const t = t0 + (t1 - t0) * j / N; m.pts.push([g.c[0] + R2 * Math.cos(t), g.c[1] + R2 * Math.sin(t), a[2] + (b[2] - a[2]) * j / N]); }
      m.pts[m.pts.length - 1] = b.slice(); }
    else m.pts = [a.slice(), b.slice()];
    m.compensated = true; m.len = m.pts.reduce((s2, q, i) => (i ? s2 + Math.hypot(q[0] - m.pts[i - 1][0], q[1] - m.pts[i - 1][1], (q[2] || 0) - (m.pts[i - 1][2] || 0)) : 0), 0); });
}
const PROG_M75 = {
  bench: "%\nO1002\nG17 G90 G21\nT1 M06\nG00 X-45 Y-45 Z5\nG01 Z-5 F300\nG41 D1 X-30 Y-35\nY20\nG02 X-20 Y30 R10\nG01 X20\nG02 X30 Y20 R10\nG01 Y-20\nG02 X20 Y-30 I-10 J1\nG01 X-20\nG02 X-30 Y-20 R10\nG01 Y-15\nG01 X-45\nG00 Z50\nM30\n%",
  arc: "G17 G90 G21\nT1 M06\nM03 S3000\nG00 X20 Y0 Z5\nG01 Z-2 F200\nG03 X0 Y-20 R20 F400\nG00 Z5\nM05 M30",
  life: "G21 G90\nM3 S1000\nG0 X0 Y0\nG1 X40 F1500\nY20\nX0\nY0\nM5",
};
const FIX_M75 = {
  bench: PROG_M75.bench.replace("T1 M06\n", "T1 M06\nM03 S3000\n").replace("I-10 J1", "I-10 J0").replace("G01 X-45\n", "G40 G01 X-45\n"),
  arc: PROG_M75.arc.replace("R20 F400", "R-20 F400"),
  life: PROG_M75.life.replace("M3 S1000", "M4 S600"),
};
const run_M75 = (code) => gcode_M75(code, { mode: "mill", tools: { 1: 5 }, start: { x: 0, y: 0, z: 50 } });
const ARC_M75 = (() => { const o = []; for (let t = 0; t <= 270; t += 0.5) o.push([20 * Math.cos(t * Math.PI / 180), 20 * Math.sin(t * Math.PI / 180)]); return o; })();
function arcCheck_M75(res) { const segs = []; res.moves.filter((m) => m.kind === "feed" && m.pts.some((q) => q[2] < -0.001)).forEach((m) => { for (let i = 1; i < m.pts.length; i++) if (m.pts[i][2] < -0.001 && m.pts[i - 1][2] < -0.001) segs.push([m.pts[i - 1], m.pts[i]]); });
  const dseg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  let w1 = 0; ARC_M75.forEach((p) => { let d = Infinity; segs.forEach(([a, b]) => { d = Math.min(d, dseg(p, a, b)); }); w1 = Math.max(w1, d); });
  let w2 = 0; segs.forEach(([a]) => { w2 = Math.max(w2, Math.abs(Math.hypot(a[0], a[1]) - 20)); });
  return { worst: segs.length ? Math.max(w1, w2) : Infinity, ok: segs.length > 0 && w1 <= 0.01 && w2 <= 0.01 && res.errors.length === 0 }; }
const CL_M75 = [[0, 0], [100, 0], [100, 60], [0, 60], [0, 0]];
const POSTS_M75 = [
  { id: "fanuc", text: ["%", "O1001", "G90 G54", "G00 X0. Y0.", ...CL_M75.slice(1).map((q, i) => `G01 X${q[0]}. Y${q[1]}.${i ? "" : " F1200."}`), "M30", "%"] },
  { id: "heid", text: ["0 BEGIN PGM DEBURR MM", "1 L X+0 Y+0 FMAX", ...CL_M75.slice(1).map((q, i) => `${i + 2} L X+${q[0]} Y+${q[1]}${i ? "" : " F1200"}`), "7 END PGM DEBURR MM"] },
  { id: "kuka", text: ["DEF DEBURR()", "$VEL.CP = ?", "PTP {X 0, Y 0, Z 50, A 0, B 90, C 0}", ...CL_M75.map((q) => `LIN {X ${q[0]}, Y ${q[1]}, Z 0, A 0, B 90, C 0}`), "END"] },
  { id: "sie", text: ["; DEBURR", "G90 G54", "G0 X0 Y0", ...CL_M75.slice(1).map((q, i) => `G1 X${q[0]} Y${q[1]}${i ? "" : " F1200"}`), "M30"] },
];
const KUKA_M75 = POSTS_M75.findIndex((q) => q.id === "kuka"), VEL_M75 = 1200 / 1000 / 60;
function laser_M75(code) { const res = run_M75(code), mode = /M\s*0?4\b/i.test(code) ? 4 : /M\s*0?3\b/i.test(code) ? 3 : 0, Sm = code.match(/S\s*(\d+(\.\d+)?)/i), S = Sm ? +Sm[1] : 0;
  const ratio = mode === 4 ? 1 : 1 / 0.3; return { res, mode, S, ratio, ok: res.errors.length === 0 && mode === 4 && Math.abs(S - 600) <= 1 }; }
const st_M75 = {};

WQ.lab({
  title: ["M7-5 后处理与程序验证", "M7-5 Post-processing and program verification"],
  goal: ["上机前校验程序（报警、圆弧、刀补没取消）；改正大于 180° 圆弧的 R 符号；认出不同控制系统的程序格式，给机器人后处理并换算速度；激光雕刻机用对 M4 和功率。",
         "Verify a program before it reaches the machine (alarms, arcs, uncancelled compensation); fix the R sign of an arc over 180°; recognise controller dialects, post for a robot and convert the speed; use M4 and the right power on a laser engraver."],
  scenes: [
    { id: "bench", name: ["上机前校验（3 处错）", "Pre-run check (three errors)"], hide: ["post", "vel"], params: { code: { value: PROG_M75.bench } },
      problem: { title: ["实验台：这段程序上机前要过校验", "Test rig: this program must pass the check before it runs"],
                 text: ["法兰外形精铣程序有 3 处会让机床报警或出错：一处主轴、一处圆弧、一处刀补。运行校验，按提示改到“通过”（无报警、无提醒）。", "The flange finishing program has three faults that would alarm or misbehave: one spindle, one arc, one compensation. Run the check and fix until it passes (no alarms or warnings)."] } },
    { id: "arc", name: ["大于 180° 的圆弧", "An arc over 180°"], hide: ["post", "vel"], params: { code: { value: PROG_M75.arc } },
      problem: { title: ["实验台：要铣 3/4 圈，结果只铣了 1/4 圈", "Test rig: a three-quarter circle came out a quarter"],
                 text: ["刀心要从 (20, 0) 逆时针绕原点走 270° 到 (0, −20)（R20）。程序写的是 G03 … R20，机床走成了另一段圆弧。改好。", "The tool centre should run 270° anticlockwise about the origin from (20, 0) to (0, −20) (R20). The program says G03 … R20 and the machine cuts a different arc. Fix it."] } },
    { id: "robot", robot: true, name: ["给去毛刺机器人后处理", "Posting for a deburring robot"], hide: ["code"],
      problem: { title: ["机器人问题：同一条刀路，四种格式", "Robot problem: one toolpath, four formats"],
                 text: ["CAM 里做好了一条 100 × 60 的去毛刺刀路（F1200 mm/min），后处理出四份程序（右图 A–D）。这台是 KUKA 机器人：选对那一份，并把速度换算成 KRL 的 $VEL.CP（m/s）。", "CAM produced a 100 × 60 deburring path (F1200 mm/min) and posted it four ways (A–D on the right). This is a KUKA robot: choose the right one and convert the speed to KRL's $VEL.CP (m/s)."] } },
    { id: "life", name: ["激光雕刻机", "Laser engraver"], hide: ["post", "vel"], params: { code: { value: PROG_M75.life } },
      problem: { title: ["生活中的例子：激光刻的方框四个角烧黑了", "Everyday example: the engraved square has burnt corners"],
                 text: ["家用激光雕刻机（GRBL，S 满量程 1000）在木板上刻 40 × 20 方框，要求 60% 功率。刻出来四个角发黑——拐角减速时功率没跟着降。改程序。", "A home laser engraver (GRBL, S full scale 1000) marks a 40 × 20 box on wood at 60% power. The corners burn black because power does not drop when the head slows at corners. Fix the program."] } },
  ],
  params: [
    { id: "code", type: "code", rows: 14, name: ["数控程序", "NC program"], value: PROG_M75.bench },
    { id: "post", name: ["选程序：0 A / 1 B / 2 C / 3 D", "Program: 0 A / 1 B / 2 C / 3 D"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "vel", name: ["$VEL.CP", "$VEL.CP"], min: 0, max: 0.1, step: 0.0005, value: 0, unit: "m/s", digits: 4 },
  ],
  buttons: [{ id: "run", name: ["运行校验 / 仿真", "Check / simulate"], primary: true }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "verify", text: ["校验：改掉 3 处错，运行到通过。", "Check: fix the three faults and run until it passes."],
      demo: { scene: "bench", set: { code: FIX_M75.bench }, press: ["run"], wait: 1 } },
    { id: "rsign", text: ["圆弧：改 R 的写法，运行到刀心轨迹和 270° 圆弧吻合。", "Arc: change how R is written and run until the path matches the 270° arc."],
      demo: { scene: "arc", set: { code: FIX_M75.arc }, press: ["run"], wait: 1 } },
    { id: "post", robot: true, text: ["机器人：选出 KUKA 能运行的那一份，并填 $VEL.CP，提交（速度相差 1% 以内）。", "Robot: choose the program a KUKA can run, fill in $VEL.CP and submit (speed within 1%)."],
      demo: { scene: "robot", set: { post: KUKA_M75, vel: +VEL_M75.toFixed(4) }, press: ["sub"], wait: 1 } },
    { id: "laser", text: ["激光：改成按速度调功率的模式，功率 60%，运行到四角不发黑。", "Laser: switch to speed-scaled power at 60% and run until the corners no longer burn."],
      demo: { scene: "life", set: { code: FIX_M75.life }, press: ["run"], wait: 1 } },
  ],
  think: ["为什么同一条刀路要按机床分别后处理？R 编程和 I/J 编程各有什么好处？机器人的速度为什么用 m/s，机床用 mm/min？", "Why post the same toolpath separately for each machine? What does R programming offer over I/J, and the reverse? Why does a robot use m/s and a machine tool mm/min?"],

  reset(api, s) { s.res = null; s.msg = s.msg || ""; },
  change(api, s) { s.res = null; s.msg = ""; },
  action(id, api, s) {
    const sc = api.scene, p = api.p;
    if (id === "run" && sc === "bench") { s.res = run_M75(p.code); const n = s.res.errors.length + s.res.warns.length; if (!n) { api.done("verify"); s.msg = api.T("校验通过。", "Check passed."); } else s.msg = api.T(`还有 ${s.res.errors.length} 个报警、${s.res.warns.length} 个提醒`, `${s.res.errors.length} alarms and ${s.res.warns.length} warnings left`); }
    if (id === "run" && sc === "arc") { s.res = run_M75(p.code); s.chk = arcCheck_M75(s.res); if (s.chk.ok) { api.done("rsign"); s.msg = api.T("和 270° 圆弧吻合。", "Matches the 270° arc."); } else s.msg = s.res.errors.length ? api.T(`第 ${s.res.errors[0].ln} 行：${s.res.errors[0].zh}`, `line ${s.res.errors[0].ln}: ${s.res.errors[0].en}`) : api.T("走的不是这段圆弧。", "That is not the required arc."); }
    if (id === "run" && sc === "life") { s.las = laser_M75(p.code); s.res = s.las.res; if (s.las.ok) { api.done("laser"); s.msg = api.T("四角和直边一样深。", "Corners now match the straight edges."); } else s.msg = s.las.mode !== 4 ? api.T("拐角仍然烧黑。", "The corners still burn.") : api.T("功率不是 60%。", "Power is not 60%."); }
    if (id === "sub" && sc === "robot") { const a = p.post === KUKA_M75, b = Math.abs(p.vel / VEL_M75 - 1) <= 0.01; if (a && b) { api.done("post"); s.msg = api.T(`对了：KRL，$VEL.CP = ${VEL_M75.toFixed(3)} m/s。`, `Correct: KRL, $VEL.CP = ${VEL_M75.toFixed(3)} m/s.`); } else s.msg = api.T(`程序${a ? "对" : "不对"}，速度${b ? "对" : "不对"}`, `program ${a ? "right" : "wrong"}, speed ${b ? "right" : "wrong"}`); }
  },
  results(api, s) { const o = {}; if (s && s.res) { o.e = String(s.res.errors.length); o.w = String(s.res.warns.length); } return o; },
  readouts(api, s) {
    const rows = [], sc = api.scene;
    if (sc !== "robot") { if (s.res) { rows.push([["报警", "Alarms"], s.res.errors.length ? s.res.errors.slice(0, 3).map((e) => api.T(`第 ${e.ln} 行 ${e.zh}`, `L${e.ln} ${e.en}`)).join("；") : api.T("无", "none")], [["提醒", "Warnings"], s.res.warns.length ? s.res.warns.slice(0, 3).map((e) => api.T(`第 ${e.ln} 行 ${e.zh}`, `L${e.ln} ${e.en}`)).join("；") : api.T("无", "none")]);
      if (sc === "arc" && s.chk) rows.push([["与 270° 圆弧的最大偏差", "Max deviation from the 270° arc"], isFinite(s.chk.worst) ? `${api.fmt(s.chk.worst, 3)} mm` : "—"]);
      if (sc === "life" && s.las) rows.push([["拐角 / 直边的烧蚀深度比", "Corner / edge burn ratio"], api.fmt(s.las.ratio, 2)], [["功率", "Power"], `${api.fmt(s.las.S / 10, 0)} %`]); }
      else rows.push([["状态", "State"], api.T("按“运行校验 / 仿真”", "press Check / simulate")]); }
    else rows.push([["你选的", "Your choice"], "ABCD"[api.p.post]], [["CAM 进给", "CAM feed"], "F1200 mm/min"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene, c = api.ctx;
    if (sc === "robot") { const cw = w / 4; POSTS_M75.forEach((q, i) => { const x0 = i * cw + 6; api.rect(x0, h * 0.06, cw - 12, h * 0.88, api.p.post === i ? "#e3f2fd" : "#fafafa", css("--line"), 4); api.label("ABCD"[i], x0 + 8, h * 0.06 + 18, css("--accent"), 14);
      q.text.forEach((t, j) => api.label(t, x0 + 6, h * 0.06 + 40 + j * 16, css("--ink"), cw > 230 ? 10 : 8.5)); }); return; }
    const life = sc === "life", span = life ? 50 : 100, k = Math.min(w, h) * 0.85 / span, X = (x) => w / 2 + (x - (life ? 20 : 0)) * k, Y = (y) => h / 2 - (y - (life ? 10 : 0)) * k;
    if (sc === "arc") { c.beginPath(); ARC_M75.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.strokeStyle = css("--line"); c.lineWidth = 6; c.stroke(); api.label(api.T("灰：要铣的 270° 圆弧", "grey: the required 270° arc"), w * 0.03, h * 0.06, css("--muted"), 11); }
    if (sc === "bench") { c.beginPath(); for (let t = 0; t <= 360; t += 2) { const th = t * Math.PI / 180, sx = Math.sign(Math.cos(th)) * 20, sy = Math.sign(Math.sin(th)) * 20; c.lineTo(X(sx + 10 * Math.cos(th)), Y(sy + 10 * Math.sin(th))); } c.closePath(); c.fillStyle = "#eceff1"; c.fill(); }
    if (!s || !s.res) return;
    s.res.moves.forEach((m) => { const burn = life && m.kind === "feed"; for (let i = 1; i < m.pts.length; i++) { const a = m.pts[i - 1], b = m.pts[i]; api.line(X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), m.kind === "rapid" ? css("--accent") : burn ? "#6d4c41" : css("--red"), burn ? 4 : m.kind === "rapid" ? 1 : 2); } });
    if (life && s.las) [[0, 0], [40, 0], [40, 20], [0, 20]].forEach(([x, y]) => api.circle(X(x), Y(y), 3 + 3 * s.las.ratio, s.las.ratio > 1.2 ? "#212121" : "#6d4c41"));
  },
});
