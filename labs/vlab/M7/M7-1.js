// M7-1 数控车编程（第 207 轮新写）。对标数控车床 + 仿真软件：写精车轮廓程序，在仿真里走一遍，和图纸轮廓比对（偏差、过切、漏切）。
// 坐标：Z 向右为正、工件右端面为 Z0；X 为直径。按后置刀架（X 向上）判断顺逆：从 Y 正向看 ZX 平面，顺时针 G02、逆时针 G03。
// 判定：图纸轮廓每隔 0.1 mm 取点，都要有进给刀路离它 ≤ 0.01 mm（不漏切）；进给刀路上的点不得进入零件实体 0.005 mm 以上（不过切）；程序不能有错误。
// —— G 代码解释器（第 207 轮 M7 各项共用的同一份，按项加后缀）——
// 支持：G00/G01/G02/G03（I/J/K 或 R，R 为负表示大于 180° 的圆弧）、G17/G18、G90/G91、G21（G20 报错，只用公制）、
//   G40/G41/G42 + D（铣削刀具半径补偿，按交点法连接）、G81/G80（钻孔循环，G98 回初始平面、G99 回 R 平面）、
//   F、S、T、M03/M04/M05、M06、M08/M09、M30/M02，E（3D 打印挤出）。车床模式 X 为直径、F 为 mm/r（G99），铣床 F 为 mm/min。
function gcode_M71(text, cfg) {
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
    if (chain && st.comp === 40) { chain.end = moves.length - 1; offsetChain_M71(moves, chain); chain = null; }
    st.x = tgt.x; st.y = tgt.y; st.z = tgt.z; st.e = e1;
  });
  if (chain) { E(chain.ln, "刀补没有取消（G40）", "cutter compensation never cancelled (G40)"); chain.end = moves.length - 1; offsetChain_M71(moves, chain); }
  if (!st.end && !printer) W(lines.length, "没有程序结束 M30", "no program end M30");
  const rapid = cfg.rapid || 8000; let tf = 0, tr = 0, lf = 0, lr = 0;
  moves.forEach((m) => { if (m.kind === "rapid" || m.kind === "travel") { lr += m.len; tr += m.len / (m.kind === "travel" ? (m.F || rapid) : rapid); } else { lf += m.len; const v = lathe ? m.F * m.S : m.F; if (v > 0) tf += m.len / v; } });
  return { moves, errors, warns, lenFeed: lf, lenRapid: lr, tFeed: tf, tRapid: tr, end: st };
}
function offsetChain_M71(moves, ch) {          // 刀补：G41/G42 到 G40 之间的段按交点法偏移 r；直线平移，圆弧改半径；拐角取两条偏移线切线的交点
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
const PARTS_M71 = {
  bench: { stock: 20, segs: [["l", [0, 0], [0, 9]], ["l", [0, 9], [-1, 10]], ["l", [-1, 10], [-20, 10]], ["l", [-20, 10], [-20, 15]], ["l", [-20, 15], [-35, 15]], ["l", [-35, 15], [-35, 20]]] },
  robot: { stock: 16, segs: [["l", [0, 0], [0, 8]], ["l", [0, 8], [-1, 9]], ["l", [-1, 9], [-23, 9]], ["a", [-23, 9], [-25, 11], [-23, 11], true], ["l", [-25, 11], [-25, 14]], ["l", [-25, 14], [-26, 15]], ["l", [-26, 15], [-40, 15]]] },
  life: { stock: 13, segs: [["a", [0, 0], [-8, 8], [-8, 0], false], ["l", [-8, 8], [-12, 5]], ["l", [-12, 5], [-16, 12]], ["l", [-16, 12], [-24, 12]]] },
};
function samp_M71(segs, ds) { const out = []; segs.forEach(([t, a, b, c, cw]) => { if (t === "l") { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / ds)); for (let k = 0; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  else { const R = Math.hypot(a[0] - c[0], a[1] - c[1]); let t0 = Math.atan2(a[1] - c[1], a[0] - c[0]), t1 = Math.atan2(b[1] - c[1], b[0] - c[0]); if (cw) { while (t1 >= t0) t1 -= 2 * Math.PI; } else { while (t1 <= t0) t1 += 2 * Math.PI; }
    const n = Math.max(4, Math.ceil(R * Math.abs(t1 - t0) / ds)); for (let k = 0; k <= n; k++) { const t = t0 + (t1 - t0) * k / n; out.push([c[0] + R * Math.cos(t), c[1] + R * Math.sin(t)]); } } }); return out; }
const BND_M71 = Object.fromEntries(Object.entries(PARTS_M71).map(([k, v]) => [k, samp_M71(v.segs, 0.1)]));
function rt_M71(sc, z) {                                    // 零件在 z 处的半径（实体外形），轮廓外返回 -1
  const pts = BND_M71[sc], zs = pts.map((q) => q[0]); if (z > Math.max(...zs) + 1e-9 || z < Math.min(...zs) - 1e-9) return -1;
  let best = -1; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]);
    if (hi - lo < 1e-9) continue; if (z >= lo - 1e-9 && z <= hi + 1e-9) { const r = a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]); if (best < 0 || r < best) best = r; } } return best; }
function check_M71(sc, res) {
  const feeds = res.moves.filter((m) => m.kind === "feed"), segs = []; feeds.forEach((m) => { for (let i = 1; i < m.pts.length; i++) segs.push([m.pts[i - 1], m.pts[i], m.ln]); });
  const dseg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  let worst = 0; const miss = []; BND_M71[sc].forEach((p) => { let d = Infinity; segs.forEach(([a, b]) => { const e = dseg(p, a, b); if (e < d) d = e; }); if (d > worst) worst = d; if (d > 0.01) miss.push(p); });
  const gouge = []; segs.forEach(([a, b, ln]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.1)); for (let k = 0; k <= n; k++) { const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
    const r1 = rt_M71(sc, p[0] - 0.005), r2 = rt_M71(sc, p[0] + 0.005); if (r1 >= 0 && r2 >= 0 && p[1] < Math.min(r1, r2) - 0.005) gouge.push([p, ln]); } });
  return { worst: segs.length ? worst : Infinity, miss, gouge, ok: segs.length > 0 && miss.length === 0 && gouge.length === 0 && res.errors.length === 0 };
}
const PROG_M71 = {
  bench: "G18 G90 G21\nT0101 M03 S1000\nG00 X0 Z2\nG01 Z0\nX18\nX10 Z-1\nZ-25\nX30\nZ-35\nX40\nG00 X50\nZ2\nM05 M30",
  robot: "G18 G90 G21\nT0101 M03 S1200\nG00 X0 Z2\nG01 Z0 F0.1\n( 从这里往下写精车轮廓，写到 Z-40 后退刀 )\n\nG00 X40\nZ2\nM05 M30",
  life: "G18 G90 G21\nT0101 M03 S800\nG00 X0 Z2\nG01 Z0 F0.08\nG02 X16 Z-8 R8\nG01 X10 Z-12\nX24 Z-16\nZ-24\nG00 X30\nZ2\nM05 M30",
};
const ANS_M71 = "G18 G90 G21\nT0101 M03 S1200\nG00 X0 Z2\nG01 Z0 F0.1\nX16\nX18 Z-1\nZ-23\nG02 X22 Z-25 R2\nG01 X28\nX30 Z-26\nZ-40\nG00 X40\nZ2\nM05 M30";
const run_M71 = (sc, code) => gcode_M71(code, { mode: "lathe", start: { x: PARTS_M71[sc].stock + 10, z: 5 } });
const TANS_M71 = (() => { const r = run_M71("robot", ANS_M71); return r.tFeed * 60; })();
const ok_M71 = {};

WQ.lab({
  title: ["M7-1 数控车编程", "M7-1 CNC lathe programming"],
  goal: ["按图纸写精车轮廓程序（G00、G01、G02/G03、F、S），在仿真里走刀，和图纸轮廓比对偏差、过切和漏切；算加工时间。",
         "Write a finishing-contour program from a drawing (G00, G01, G02/G03, F, S), run it in the simulator, compare with the drawn profile for deviation, gouges and misses, and work out the machining time."],
  scenes: [
    { id: "bench", name: ["台阶轴（改错）", "Stepped shaft (fix the bugs)"], hide: ["tin"], params: { code: { value: PROG_M71.bench } },
      problem: { title: ["实验台：这段程序有 3 处错", "Test rig: this program has three mistakes"],
                 text: ["图纸：右端倒角 C1、Φ20 长 20，台阶到 Φ30、长 15，再到 Φ40 毛坯。下面的精车程序有 3 处错（一个报警、一处把半径当直径、一处长度写错）。先运行看提示，改好后再运行。", "Drawing: chamfer C1 at the right end, Φ20 for 20 mm, step to Φ30 for 15 mm, then the Φ40 stock. The finishing program has three mistakes (an alarm, a radius written as a diameter, a wrong length). Run it, read the messages, fix it and run again."] } },
    { id: "robot", robot: true, name: ["关节输出轴（自己写）", "Joint output shaft (write it)"], params: { code: { value: PROG_M71.robot } },
      problem: { title: ["机器人问题：关节输出轴的精车程序", "Robot problem: finishing program for a joint output shaft"],
                 text: ["图纸：右端面 Z0；倒角 C1 到 Φ18；Φ18 到 Z−23，接 R2 凹圆角到 Z−25、Φ22；端面台阶到 Φ28；倒角 C1 到 Φ30；Φ30 到 Z−40。毛坯 Φ32。S1200、F0.1 mm/r。把精车轮廓写完整。", "Drawing: right face at Z0; chamfer C1 to Φ18; Φ18 to Z−23, then an R2 concave fillet to Z−25, Φ22; face up to Φ28; chamfer C1 to Φ30; Φ30 to Z−40. Stock Φ32. S1200, F0.1 mm/r. Complete the finishing contour."] } },
    { id: "life", name: ["象棋“兵”（顺逆圆弧）", "Chess pawn (CW or CCW arc)"], hide: ["tin"], params: { code: { value: PROG_M71.life } },
      problem: { title: ["生活中的例子：车一个木头象棋子", "Everyday example: turning a wooden chess piece"],
                 text: ["棋子顶部是 R8 的半球（Z0 到 Z−8，凸圆弧），然后收到颈部 Φ10、再放大到底座 Φ24。程序里有一处圆弧方向写反了，车出来顶部是凹的。找出来改好。", "The top is an R8 dome (Z0 to Z−8, convex), narrowing to a Φ10 neck and widening to a Φ24 base. One arc runs the wrong way, so the top comes out dished. Find and fix it."] } },
  ],
  params: [
    { id: "code", type: "code", rows: 14, name: ["数控程序", "NC program"], value: PROG_M71.bench },
    { id: "tin", name: ["你算出的精车时间", "Your finishing time"], min: 0, max: 120, step: 0.1, value: 0, unit: "s", digits: 1 },
  ],
  buttons: [{ id: "run", name: ["运行仿真", "Run simulation"], primary: true }, { id: "tsub", name: ["提交时间", "Submit time"] }],
  tasks: [
    { id: "fix", text: ["台阶轴：运行，按提示改掉 3 处错，直到轮廓吻合（无报警、无过切、无漏切）。", "Stepped shaft: run, fix the three mistakes from the messages until the profile matches (no alarms, gouges or misses)."],
      demo: { scene: "bench", set: { code: "G18 G90 G21\nT0101 M03 S1000\nG00 X0 Z2\nG01 Z0 F0.1\nX18\nX20 Z-1\nZ-20\nX30\nZ-35\nX40\nG00 X50\nZ2\nM05 M30" }, press: ["run"], wait: 1 } },
    { id: "write", robot: true, text: ["关节输出轴：把精车轮廓写完整（凹圆角用 G02 还是 G03 自己判断），运行到轮廓吻合。", "Joint shaft: complete the finishing contour (decide G02 or G03 for the concave fillet) and run until it matches."],
      demo: { scene: "robot", set: { code: ANS_M71 }, press: ["run"], wait: 1 } },
    { id: "time", robot: true, text: ["关节输出轴：由进给路程、F 和 S 算精车时间（秒），提交（相差 3% 以内）。", "Joint shaft: from the feed length, F and S compute the finishing time in seconds and submit (within 3%)."],
      demo: { scene: "robot", set: { code: ANS_M71, tin: +TANS_M71.toFixed(1) }, press: ["run", "tsub"], wait: 1 } },
    { id: "pawn", text: ["象棋子：找出方向写反的圆弧，改好运行到吻合。", "Chess pawn: find the arc that runs the wrong way, fix it and run until it matches."],
      demo: { scene: "life", set: { code: PROG_M71.life.replace("G02 X16", "G03 X16") }, press: ["run"], wait: 1 } },
  ],
  think: ["X 为什么用直径编程？凹圆角和凸圆角的 G02/G03 为什么相反？换成前置刀架，顺逆会变吗？精车为什么要从右往左一刀走完？", "Why is X programmed as a diameter? Why do concave and convex fillets take opposite G02/G03? Would a front tool post change that? Why is the finishing pass made in one sweep from right to left?"],

  reset(api, s) { s.res = null; s.chk = null; s.prog = 0; s.msg = s.msg || ""; },
  change(api, s, pid) { if (pid === "code") { s.res = null; s.chk = null; } s.msg = ""; },
  action(id, api, s) {
    const sc = api.scene;
    if (id === "run") { s.res = run_M71(sc, api.p.code); s.chk = check_M71(sc, s.res); s.prog = 0; api.running = true;
      if (s.chk.ok) { ok_M71[sc] = s.res; api.done(sc === "bench" ? "fix" : sc === "robot" ? "write" : "pawn"); s.msg = api.T("轮廓吻合。", "The profile matches."); }
      else s.msg = s.res.errors.length ? api.T(`第 ${s.res.errors[0].ln} 行：${s.res.errors[0].zh}`, `line ${s.res.errors[0].ln}: ${s.res.errors[0].en}`) : s.chk.gouge.length ? api.T(`过切：第 ${s.chk.gouge[0][1]} 行`, `gouge at line ${s.chk.gouge[0][1]}`) : api.T("有地方没车到（橙点）。", "Some of the profile is not cut (orange)."); }
    if (id === "tsub" && sc === "robot") { if (!ok_M71.robot) { s.msg = api.T("先把程序写对。", "Get the program right first."); return; }
      const t = ok_M71.robot.tFeed * 60; if (Math.abs(api.p.tin / t - 1) <= 0.03) { api.done("time"); s.msg = api.T(`对了：约 ${t.toFixed(1)} s。`, `Correct: about ${t.toFixed(1)} s.`); } else s.msg = api.T("不对：t = L/(F·S)。", "Not quite: t = L/(F·S)."); }
  },
  update(dt, api, s) { if (!s.res) { api.stop(); return; } s.prog += dt * 40; const tot = s.res.moves.reduce((a, m) => a + m.len, 0); if (s.prog >= tot) { s.prog = tot; api.stop(); } },
  results(api) { const o = {}, r = ok_M71[api.scene]; if (r) { o.lf = r.lenFeed.toFixed(2); o.lr = r.lenRapid.toFixed(2); o.tf = (r.tFeed * 60).toFixed(1); } return o; },
  readouts(api, s) {
    const f = api.fmt, rows = [];
    if (s.res) { rows.push([["报警", "Alarms"], s.res.errors.length ? s.res.errors.slice(0, 3).map((e) => api.T(`第 ${e.ln} 行 ${e.zh}`, `L${e.ln} ${e.en}`)).join("；") : api.T("无", "none")]);
      if (s.res.warns.length) rows.push([["提醒", "Warnings"], s.res.warns.slice(0, 2).map((e) => api.T(`第 ${e.ln} 行 ${e.zh}`, `L${e.ln} ${e.en}`)).join("；")]);
      rows.push([["最大偏差", "Max deviation"], isFinite(s.chk.worst) ? `${f(s.chk.worst, 3)} mm` : "—"], [["过切 / 漏切点", "Gouge / missed points"], `${s.chk.gouge.length} / ${s.chk.miss.length}`], [["进给 / 快移路程", "Feed / rapid length"], `${f(s.res.lenFeed, 2)} / ${f(s.res.lenRapid, 2)} mm`]); }
    else rows.push([["状态", "State"], api.T("改好程序后按“运行仿真”", "edit the program, then Run")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene, P = PARTS_M71[sc], zmin = Math.min(...BND_M71[sc].map((q) => q[0])) - 6, zmax = 6, rmax = P.stock + 6;
    const k = Math.min(w * 0.9 / (zmax - zmin), h * 0.8 / rmax), X = (z) => w * 0.05 + (z - zmin) * k, Y = (r) => h * 0.9 - r * k;
    api.line(X(zmin), Y(0), X(zmax), Y(0), css("--muted"), 1); api.label(api.T("轴线", "axis"), X(zmax) - 30, Y(0) + 14, css("--muted"), 10);
    api.rect(X(zmin + 3), Y(P.stock), (0 - zmin - 3) * k, P.stock * k, "rgba(176,190,197,0.25)", css("--line"), 0);
    const c = api.ctx; c.beginPath(); c.moveTo(X(BND_M71[sc][0][0]), Y(0)); BND_M71[sc].forEach((q) => c.lineTo(X(q[0]), Y(q[1]))); c.lineTo(X(BND_M71[sc][BND_M71[sc].length - 1][0]), Y(0)); c.closePath(); c.fillStyle = "#cfd8dc"; c.fill(); c.strokeStyle = css("--ink"); c.lineWidth = 1.5; c.stroke();
    if (!s || !s.res) return;
    let left = s.prog, tip = null;
    s.res.moves.forEach((m) => { if (left <= 0) return; let acc = 0; for (let i = 1; i < m.pts.length; i++) { const a = m.pts[i - 1], b = m.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const fr = Math.min(1, left / (L || 1e-9)), e = [a[0] + (b[0] - a[0]) * fr, a[1] + (b[1] - a[1]) * fr]; api.line(X(a[0]), Y(a[1]), X(e[0]), Y(e[1]), m.kind === "rapid" ? css("--accent") : css("--red"), m.kind === "rapid" ? 1 : 2); tip = e; left -= L; acc += L; if (left <= 0) break; } });
    s.chk.miss.forEach((p) => api.circle(X(p[0]), Y(p[1]), 2.5, "#ef6c00")); s.chk.gouge.slice(0, 200).forEach(([p]) => api.circle(X(p[0]), Y(p[1]), 2.5, css("--red")));
    if (tip) { const tx = X(tip[0]), ty = Y(tip[1]); c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx + 10, ty - 18); c.lineTo(tx + 22, ty - 10); c.closePath(); c.fillStyle = "#ffb74d"; c.fill(); c.strokeStyle = css("--ink"); c.stroke(); }
    api.label(api.T("红：进给　蓝：快移　橙点：没车到　红点：过切", "red: feed  blue: rapid  orange: missed  red dots: gouge"), w * 0.05, h * 0.06, css("--muted"), 11);
  },
});
