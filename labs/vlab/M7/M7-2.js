// M7-2 数控铣编程（第 207 轮新写）。对标加工中心 + 仿真软件：钻孔循环 G81、刀具半径补偿 G41/G42、按实测调刀补值。
// 坐标：工件上表面中心为 X0 Y0 Z0。判定：孔位离图纸 ≤ 0.01 mm、孔深到 Z−10；外轮廓按刀心轨迹到图纸轮廓的距离 = 刀具半径（差 ≤ 0.01）且不过切；
//   3D 打印也读 G 代码：G1 带 E 才挤出，每毫米挤出量 0.05（示例值）。
// —— G 代码解释器（第 207 轮 M7 各项共用的同一份，按项加后缀）——
// 支持：G00/G01/G02/G03（I/J/K 或 R，R 为负表示大于 180° 的圆弧）、G17/G18、G90/G91、G21（G20 报错，只用公制）、
//   G40/G41/G42 + D（铣削刀具半径补偿，按交点法连接）、G81/G80（钻孔循环，G98 回初始平面、G99 回 R 平面）、
//   F、S、T、M03/M04/M05、M06、M08/M09、M30/M02，E（3D 打印挤出）。车床模式 X 为直径、F 为 mm/r（G99），铣床 F 为 mm/min。
function gcode_M72(text, cfg) {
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
    if (chain && st.comp === 40) { chain.end = moves.length - 1; offsetChain_M72(moves, chain); chain = null; }
    st.x = tgt.x; st.y = tgt.y; st.z = tgt.z; st.e = e1;
  });
  if (chain) { E(chain.ln, "刀补没有取消（G40）", "cutter compensation never cancelled (G40)"); chain.end = moves.length - 1; offsetChain_M72(moves, chain); }
  if (!st.end && !printer) W(lines.length, "没有程序结束 M30", "no program end M30");
  const rapid = cfg.rapid || 8000; let tf = 0, tr = 0, lf = 0, lr = 0;
  moves.forEach((m) => { if (m.kind === "rapid" || m.kind === "travel") { lr += m.len; tr += m.len / (m.kind === "travel" ? (m.F || rapid) : rapid); } else { lf += m.len; const v = lathe ? m.F * m.S : m.F; if (v > 0) tf += m.len / v; } });
  return { moves, errors, warns, lenFeed: lf, lenRapid: lr, tFeed: tf, tRapid: tr, end: st };
}
function offsetChain_M72(moves, ch) {          // 刀补：G41/G42 到 G40 之间的段按交点法偏移 r；直线平移，圆弧改半径；拐角取两条偏移线切线的交点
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
const HOLES_M72 = [45, 135, 225, 315].map((a) => [20 * Math.cos(a * Math.PI / 180), 20 * Math.sin(a * Math.PI / 180)]);
const RR_M72 = { a: 30, R: 10 };                                         // 60 × 60 外形、四角 R10
function inside_M72(x, y) { const a = RR_M72.a, R = RR_M72.R, qx = Math.abs(x) - (a - R), qy = Math.abs(y) - (a - R); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R; }   // <0 在里面
const BND_M72 = (() => { const out = [], a = RR_M72.a, R = RR_M72.R; for (let t = 0; t < 360; t += 0.5) { const th = t * Math.PI / 180, c = [Math.cos(th), Math.sin(th)];
  const cx = Math.sign(c[0]) * (a - R), cy = Math.sign(c[1]) * (a - R); out.push([cx + R * Math.cos(th), cy + R * Math.sin(th)]); }
  for (let s = -(a - R); s <= a - R; s += 0.2) out.push([s, a], [s, -a], [a, s], [-a, s]); return out; })();
const PROG_M72 = {
  bench: "G17 G90 G21\nT2 M06 ( Φ6 钻头 )\nM03 S1500\nG00 X0 Y0 Z20\nG81 G98 X14.142 Y14.142 Z-10 R2 F120\n( 在下面写另外三个孔的坐标 )\n\nG80\nG00 Z50\nM05 M30",
  robot: "G17 G90 G21\nT1 M06 ( Φ10 立铣刀，刀补号 D1 )\nM03 S3000\nG00 X-45 Y-45 Z5\nG01 Z-5 F300\n( 用 G41 D1 写外轮廓，顺铣绕一圈，写完用 G40 退出 )\n\nG00 Z50\nM05 M30",
  life: "G21 G90\nM82\nM104 S200\nG0 X0 Y0 Z0.2 F3000\nG1 X20 Y0 E1.0 F1200\nG1 X20 Y20 E2.0\nG1 X0 Y20 F1200\nG1 X0 Y0 E4.0\nM107",
};
const ANS_M72 = {
  bench: PROG_M72.bench.replace("( 在下面写另外三个孔的坐标 )\n", "X-14.142 Y14.142\nX-14.142 Y-14.142\nX14.142 Y-14.142\n"),
  robot: "G17 G90 G21\nT1 M06\nM03 S3000\nG00 X-45 Y-45 Z5\nG01 Z-5 F300\nG41 D1 G01 X-30 Y-35\nG01 Y20\nG02 X-20 Y30 R10\nG01 X20\nG02 X30 Y20 R10\nG01 Y-20\nG02 X20 Y-30 R10\nG01 X-20\nG02 X-30 Y-20 R10\nG01 Y-15\nG40 G01 X-45 Y-15\nG00 Z50\nM05 M30",
};
const RACT_M72 = 4.98;                                                    // 新刀实测直径 9.96
const run_M72 = (sc, code, D) => gcode_M72(code, { mode: sc === "life" ? "printer" : "mill", tools: { 1: D }, start: { x: 0, y: 0, z: 50 } });
function holes_M72(res) { const hs = res.moves.filter((m) => m.hole).map((m) => ({ x: m.to[0], y: m.to[1], z: m.to[2] }));
  const hit = HOLES_M72.map(([x, y]) => hs.some((q) => Math.hypot(q.x - x, q.y - y) <= 0.01 && Math.abs(q.z + 10) <= 0.01)); return { hs, hit, ok: res.errors.length === 0 && hs.length === 4 && hit.every(Boolean) }; }
function contour_M72(res, r) {
  const cut = res.moves.filter((m) => m.kind === "feed" && m.pts.some((q) => q[2] < -0.001)), segs = []; cut.forEach((m) => { for (let i = 1; i < m.pts.length; i++) segs.push([m.pts[i - 1], m.pts[i], m.ln]); });
  const dseg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  let worst = 0; const miss = []; BND_M72.forEach((p) => { let d = Infinity; segs.forEach(([a, b]) => { d = Math.min(d, dseg(p, a, b)); }); const e = Math.abs(d - r); if (e > worst) worst = e; if (d > r + 0.01) miss.push(p); });
  const gouge = []; segs.forEach(([a, b, ln]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.2)); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; if (inside_M72(x, y) < r - 0.005) gouge.push([[x, y], ln]); } });
  return { worst: segs.length ? worst : Infinity, miss, gouge, ok: segs.length > 0 && !miss.length && !gouge.length && res.errors.length === 0 };
}
function print_M72(res) { const ex = res.moves.filter((m) => m.kind === "extrude"); const sides = [[[0, 0], [20, 0]], [[20, 0], [20, 20]], [[20, 20], [0, 20]], [[0, 20], [0, 0]]];
  const per = []; let e0 = 0; res.moves.forEach((m) => { if (m.kind === "extrude") per.push({ m }); }); void e0;
  const covered = sides.map(([a, b]) => ex.some((m) => Math.hypot(m.from[0] - a[0], m.from[1] - a[1]) < 0.01 && Math.hypot(m.to[0] - b[0], m.to[1] - b[1]) < 0.01 && Math.abs(m.de / m.len / 0.05 - 1) <= 0.05));
  return { covered, ok: covered.every(Boolean) }; }
const ok_M72 = {};

WQ.lab({
  title: ["M7-2 数控铣编程", "M7-2 CNC milling programming"],
  goal: ["用钻孔循环 G81 钻孔系、用刀具半径补偿 G41/G42 铣外轮廓、按实测尺寸调刀补值；看 3D 打印机读的也是 G 代码。",
         "Drill a hole pattern with the G81 cycle, mill an outer contour with cutter compensation G41/G42, adjust the offset from a measurement, and see that a 3D printer reads G-code too."],
  scenes: [
    { id: "bench", name: ["法兰孔系（G81）", "Flange holes (G81)"], hide: ["D"], params: { code: { value: PROG_M72.bench } },
      problem: { title: ["实验台：4 个孔均布在 Φ40 圆上", "Test rig: four holes on a Φ40 circle"],
                 text: ["图纸：4×Φ6 通孔，均布在 Φ40 节圆上，第一个孔在 45°，孔深到 Z−10。程序已经写好第一个孔，算出另外三个孔的坐标补上。", "Drawing: 4 × Φ6 holes equally spaced on a Φ40 pitch circle, the first at 45°, depth to Z−10. The first hole is programmed; compute and add the other three."] } },
    { id: "robot", robot: true, name: ["关节法兰外形（G41）", "Joint flange contour (G41)"], params: { code: { value: PROG_M72.robot } },
      problem: { title: ["机器人问题：关节法兰的外形", "Robot problem: the joint flange outline"],
                 text: ["图纸：60 × 60 方形法兰，四角 R10，铣深 5。用 Φ10 立铣刀（刀补号 D1），按图纸轮廓编程，靠 G41 让刀具自动偏开半径。后来换了新刀，实测直径 9.96，零件铣大了——改刀补值把尺寸拉回来。", "Drawing: a 60 × 60 square flange with R10 corners, 5 deep. With a Φ10 end mill (offset D1), program the drawn outline and let G41 shift the tool by its radius. A new cutter measures Φ9.96 and the part comes out large — fix it with the offset value."] } },
    { id: "life", name: ["3D 打印机也读 G 代码", "A 3D printer reads G-code too"], hide: ["D"], params: { code: { value: PROG_M72.life } },
      problem: { title: ["生活中的例子：打印的方框缺了一条边", "Everyday example: a printed square is missing a side"],
                 text: ["这段切片程序打印 20 × 20 方框的第一层。打出来第三条边是空的。G1 后面带 E 才挤出塑料（这里用绝对 E，每毫米挤出 0.05）。找出问题改好。", "This sliced program prints the first layer of a 20 × 20 square, but the third side comes out empty. G1 extrudes only with E (absolute E here, 0.05 per mm). Find and fix it."] } },
  ],
  params: [
    { id: "code", type: "code", rows: 14, name: ["数控程序", "NC program"], value: PROG_M72.bench },
    { id: "D", name: ["刀补值 D1（半径）", "Offset D1 (radius)"], min: 4.9, max: 5.1, step: 0.005, value: 5, unit: "mm", digits: 3 },
  ],
  buttons: [{ id: "run", name: ["运行仿真", "Run simulation"], primary: true }, { id: "meas", name: ["用新刀铣并测量", "Cut with the new cutter and measure"] }],
  tasks: [
    { id: "holes", text: ["孔系：算出另外三个孔的坐标补进程序，运行到 4 个孔都对。", "Holes: add the other three coordinates and run until all four are right."],
      demo: { scene: "bench", set: { code: ANS_M72.bench }, press: ["run"], wait: 1 } },
    { id: "g41", robot: true, text: ["法兰：用 G41 D1 按图纸轮廓写完外形（D1 = 5.000），运行到轮廓吻合、不过切。", "Flange: write the outline with G41 D1 on the drawn contour (D1 = 5.000) and run until it matches without gouging."],
      demo: { scene: "robot", set: { code: ANS_M72.robot, D: 5 }, press: ["run"], wait: 1 } },
    { id: "wear", robot: true, text: ["法兰：换上实测 Φ9.96 的新刀后“铣并测量”，调 D1 直到实测外形 60.000 ± 0.005，程序一个字不改。", "Flange: after the Φ9.96 cutter goes in, cut and measure, then adjust D1 until the part measures 60.000 ± 0.005 without changing a single line of program."],
      demo: { scene: "robot", set: { code: ANS_M72.robot, D: 4.98 }, press: ["run", "meas"], wait: 1 } },
    { id: "print", text: ["3D 打印：找出没挤出的那条边改好（每毫米挤出 0.05），运行到四条边都打出来。", "3D printer: fix the side that does not extrude (0.05 per mm) and run until all four sides print."],
      demo: { scene: "life", set: { code: PROG_M72.life.replace("G1 X0 Y20 F1200", "G1 X0 Y20 E3.0") }, press: ["run"], wait: 1 } },
  ],
  think: ["为什么用刀补按图纸轮廓编程，而不是直接编刀心轨迹？G41 和 G42 分别对应顺铣还是逆铣？粗加工时把 D 故意设大一点有什么用？", "Why program the drawn contour with compensation rather than the tool-centre path? Do G41 and G42 give climb or conventional milling here? Why set D slightly large for roughing?"],

  reset(api, s) { s.res = null; s.chk = null; s.prog = 0; s.msg = s.msg || ""; },
  change(api, s, pid) { if (pid === "code" || pid === "D") { s.res = null; s.chk = null; } s.msg = ""; },
  action(id, api, s) {
    const sc = api.scene, p = api.p;
    if (id === "run") { s.res = run_M72(sc, p.code, p.D); s.prog = 0; api.running = true;
      if (sc === "bench") { s.chk = holes_M72(s.res); if (s.chk.ok) { api.done("holes"); s.msg = api.T("4 个孔都对。", "All four holes are right."); } else s.msg = s.res.errors.length ? api.T(`第 ${s.res.errors[0].ln} 行：${s.res.errors[0].zh}`, `line ${s.res.errors[0].ln}: ${s.res.errors[0].en}`) : api.T(`对上 ${s.chk.hit.filter(Boolean).length} / 4 个孔，钻了 ${s.chk.hs.length} 个`, `${s.chk.hit.filter(Boolean).length} / 4 right, ${s.chk.hs.length} drilled`); }
      if (sc === "robot") { s.chk = contour_M72(s.res, p.D); if (s.chk.ok) { ok_M72.robot = true; if (Math.abs(p.D - 5) < 1e-9) api.done("g41"); s.msg = api.T("轮廓吻合。", "The contour matches."); } else s.msg = s.res.errors.length ? api.T(`第 ${s.res.errors[0].ln} 行：${s.res.errors[0].zh}`, `line ${s.res.errors[0].ln}: ${s.res.errors[0].en}`) : s.chk.gouge.length ? api.T(`过切：第 ${s.chk.gouge[0][1]} 行`, `gouge at line ${s.chk.gouge[0][1]}`) : api.T("有地方没铣到（橙点）。", "Some of the outline is not cut (orange)."); }
      if (sc === "life") { s.chk = print_M72(s.res); if (s.chk.ok && s.res.errors.length === 0) { api.done("print"); s.msg = api.T("四条边都打出来了。", "All four sides print."); } else s.msg = api.T(`挤出量正确的边 ${s.chk.covered.filter(Boolean).length} / 4 条`, `${s.chk.covered.filter(Boolean).length} / 4 sides extrude correctly`); }
    }
    if (id === "meas" && sc === "robot") { if (!s.chk || !s.chk.ok) { s.msg = api.T("先让程序运行到轮廓吻合。", "First run the program to a matching contour."); return; }
      const W = 60 + 2 * (p.D - RACT_M72); s.width = W; if (Math.abs(W - 60) <= 0.005) { api.done("wear"); s.msg = api.T(`实测 ${W.toFixed(3)} mm，合格。`, `measured ${W.toFixed(3)} mm: in tolerance.`); } else s.msg = api.T(`实测外形 ${W.toFixed(3)} × ${W.toFixed(3)} mm`, `measured ${W.toFixed(3)} × ${W.toFixed(3)} mm`); }
  },
  update(dt, api, s) { if (!s.res) { api.stop(); return; } s.prog += dt * 120; const tot = s.res.moves.reduce((a, m) => a + m.len, 0); if (s.prog >= tot) { s.prog = tot; api.stop(); } },
  results(api, s) { const o = {}; if (s && s.res) { o.lf = s.res.lenFeed.toFixed(1); o.tf = (s.res.tFeed * 60).toFixed(1); } if (s && s.width) o.W = s.width.toFixed(3); return o; },
  readouts(api, s) {
    const f = api.fmt, rows = [];
    if (s.res) { rows.push([["报警", "Alarms"], s.res.errors.length ? s.res.errors.slice(0, 3).map((e) => api.T(`第 ${e.ln} 行 ${e.zh}`, `L${e.ln} ${e.en}`)).join("；") : api.T("无", "none")]);
      if (s.res.warns.length) rows.push([["提醒", "Warnings"], s.res.warns.slice(0, 2).map((e) => api.T(`第 ${e.ln} 行 ${e.zh}`, `L${e.ln} ${e.en}`)).join("；")]);
      if (api.scene === "robot" && s.chk) rows.push([["轮廓误差 / 过切 / 漏切", "Contour error / gouges / misses"], `${isFinite(s.chk.worst) ? f(s.chk.worst, 3) : "—"} mm / ${s.chk.gouge.length} / ${s.chk.miss.length}`]);
      rows.push([["进给路程 / 时间", "Feed length / time"], `${f(s.res.lenFeed, 1)} mm / ${f(s.res.tFeed * 60, 1)} s`]); }
    else rows.push([["状态", "State"], api.T("改好程序后按“运行仿真”", "edit the program, then Run")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene, life = sc === "life", span = life ? 30 : 100, cx0 = life ? -5 : -50, cy0 = life ? -5 : -50;
    const k = Math.min(w * 0.86, h * 0.86) / span, X = (x) => w * 0.5 - span * k / 2 + (x - cx0) * k, Y = (y) => h * 0.5 + span * k / 2 - (y - cy0) * k, c = api.ctx;
    if (sc === "bench") { api.circle(X(0), Y(0), 35 * k, "#cfd8dc", css("--ink")); api.circle(X(0), Y(0), 20 * k, null, css("--line")); HOLES_M72.forEach(([x, y]) => api.circle(X(x), Y(y), 3 * k, "#eceff1", css("--ink"))); }
    if (sc === "robot") { c.beginPath(); BND_M72.slice(0, 720).forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.closePath(); c.fillStyle = "#cfd8dc"; c.fill(); c.strokeStyle = css("--ink"); c.stroke(); }
    if (life) { api.rect(X(0), Y(20), 20 * k, 20 * k, null, css("--line"), 0); }
    if (!s || !s.res) return;
    let left = s.prog, tip = null;
    s.res.moves.forEach((m) => { if (left <= 0) return; for (let i = 1; i < m.pts.length; i++) { const a = m.pts[i - 1], b = m.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0)) || 1e-9, fr = Math.min(1, left / L), e = a.map((v, j) => v + (b[j] - v) * fr);
      const col = m.kind === "extrude" ? "#ef6c00" : m.kind === "rapid" || m.kind === "travel" ? css("--accent") : css("--red"), wd = m.kind === "extrude" ? 4 : m.kind === "feed" ? 2 : 1;
      if (m.hole) api.circle(X(b[0]), Y(b[1]), 3 * k, "rgba(198,40,40,0.4)", css("--red")); else api.line(X(a[0]), Y(a[1]), X(e[0]), Y(e[1]), col, wd); tip = e; left -= L; if (left <= 0) break; } });
    if (sc === "robot" && s.chk) { s.chk.miss.forEach((q) => api.circle(X(q[0]), Y(q[1]), 2, "#ef6c00")); s.chk.gouge.slice(0, 200).forEach(([q]) => api.circle(X(q[0]), Y(q[1]), 2, css("--red"))); }
    if (tip && !life) api.circle(X(tip[0]), Y(tip[1]), (sc === "robot" ? api.p.D : 3) * k, "rgba(255,183,77,0.5)", css("--ink"));
    api.label(life ? api.T("橙：挤出　蓝：空走", "orange: extrude  blue: travel") : api.T("红：切削（刀心）　蓝：快移", "red: cutting (tool centre)  blue: rapid"), w * 0.03, h * 0.05, css("--muted"), 11);
  },
});
