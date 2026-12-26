// M7-4 加工仿真与碰撞检查（综合性，第 207 轮新写）。对标 CAM 仿真软件：在侧视（XZ）里走一遍程序，边走边切材料，检查快移撞工件、刀柄撞工件、刀撞夹具，算最小间隙。
// 刀具：刃部半径 r、刃长 Lf；刀柄（夹头）半径 Rh，从刀尖往上伸出长度 L 处开始。要求快移、刀柄与工件和夹具的间隙都不小于 2 mm（示例规矩）。
// 3D 打印的喷嘴按半径 1.5 mm、加热块半径 12 mm（离喷嘴尖 8 mm 起）处理（示例尺寸）。
// —— G 代码解释器（第 207 轮 M7 各项共用的同一份，按项加后缀）——
// 支持：G00/G01/G02/G03（I/J/K 或 R，R 为负表示大于 180° 的圆弧）、G17/G18、G90/G91、G21（G20 报错，只用公制）、
//   G40/G41/G42 + D（铣削刀具半径补偿，按交点法连接）、G81/G80（钻孔循环，G98 回初始平面、G99 回 R 平面）、
//   F、S、T、M03/M04/M05、M06、M08/M09、M30/M02，E（3D 打印挤出）。车床模式 X 为直径、F 为 mm/r（G99），铣床 F 为 mm/min。
function gcode_M74(text, cfg) {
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
    if (chain && st.comp === 40) { chain.end = moves.length - 1; offsetChain_M74(moves, chain); chain = null; }
    st.x = tgt.x; st.y = tgt.y; st.z = tgt.z; st.e = e1;
  });
  if (chain) { E(chain.ln, "刀补没有取消（G40）", "cutter compensation never cancelled (G40)"); chain.end = moves.length - 1; offsetChain_M74(moves, chain); }
  if (!st.end && !printer) W(lines.length, "没有程序结束 M30", "no program end M30");
  const rapid = cfg.rapid || 8000; let tf = 0, tr = 0, lf = 0, lr = 0;
  moves.forEach((m) => { if (m.kind === "rapid" || m.kind === "travel") { lr += m.len; tr += m.len / (m.kind === "travel" ? (m.F || rapid) : rapid); } else { lf += m.len; const v = lathe ? m.F * m.S : m.F; if (v > 0) tf += m.len / v; } });
  return { moves, errors, warns, lenFeed: lf, lenRapid: lr, tFeed: tf, tRapid: tr, end: st };
}
function offsetChain_M74(moves, ch) {          // 刀补：G41/G42 到 G40 之间的段按交点法偏移 r；直线平移，圆弧改半径；拐角取两条偏移线切线的交点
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
const SET_M74 = {
  bench: { stock: [-45, 45, -30, 0], obs: [{ x0: -55, x1: -45, z0: -30, z1: -5, zh: "虎钳钳口", en: "vise jaw" }, { x0: 45, x1: 55, z0: -30, z1: -5, zh: "虎钳钳口", en: "vise jaw" }], r: 5, Lf: 30, Rh: 20, L: 40 },
  deep: { stock: [-45, 45, -30, 0], obs: [{ x0: -55, x1: -45, z0: -30, z1: -5, zh: "虎钳钳口", en: "vise jaw" }, { x0: 45, x1: 55, z0: -30, z1: -5, zh: "虎钳钳口", en: "vise jaw" }], r: 5, Lf: 30, Rh: 20, L: null },
  robot: { stock: [-45, 45, -30, 0], obs: [{ x0: -55, x1: -45, z0: -30, z1: -5, zh: "虎钳钳口", en: "vise jaw" }, { x0: 45, x1: 55, z0: -30, z1: -5, zh: "虎钳钳口", en: "vise jaw" }, { x0: -8, x1: 8, z0: 0, z1: 12, zh: "压板", en: "strap clamp" }], r: 4, Lf: 25, Rh: 16, L: 40 },
  life: { stock: null, obs: [{ x0: 0, x1: 10, z0: 0, z1: 20, zh: "已打印的零件 A", en: "printed part A" }], r: 1.5, Lf: 8, Rh: 12, L: 8, printer: true, nm: [["喷嘴", "nozzle"], ["加热块", "heater block"]] },
};
const PROG_M74 = {
  bench: "G17 G90 G21\nT1 M06 ( Φ10 立铣刀 )\nM03 S3000\nG00 X0 Z20\nG00 Z-5\nG01 X20 F400\nX-20\nX0\nZ-10 F100\nX20 F400\nX-20\nG00 Z20\nM05 M30",
  deep: "G17 G90 G21\nT1 M06 ( Φ10 立铣刀，刀柄 Φ40 )\nM03 S3000\nG00 X0 Z20\nZ2\n" + [5, 10, 15, 20, 25].map((d) => `G01 Z-${d} F100\nX20 F400\nX-20\nX0`).join("\n") + "\nG00 Z20\nM05 M30",
  robot: "G17 G90 G21\nT1 M06 ( Φ8 立铣刀 )\nM03 S2500\nG00 X-35 Z5\nG01 Z-3 F100\nX-15 F400\nG00 Z5\nX15\nG01 Z-3 F100\nX35 F400\nG00 Z50\nM05 M30",
  life: "G21 G90\nM82\nG0 X30 F6000\nG0 Z0.2\nG1 X40 E0.5 F1200\nG0 X-40\nG1 X-30 E1.0",
};
const FIX_M74 = {
  bench: PROG_M74.bench.replace("G00 Z-5\n", "G00 Z2\nG01 Z-5 F100\n"),
  robot: PROG_M74.robot.replace(/G00 X-35 Z5/, "G00 X-35 Z20").replace("G00 Z5\nX15", "G00 Z20\nX15"),
  life: PROG_M74.life.replace("G0 X-40\n", "G0 Z25\nG0 X-40\nG0 Z0.2\n"),
};
function sim_M74(sc, code, Lp) {
  const S = SET_M74[sc], NM = S.nm || [["刀", "cutter"], ["刀柄", "holder"]], L = S.L == null ? Lp : S.L, Lf = Math.min(S.Lf, L), res = gcode_M74(code, { mode: S.printer ? "printer" : "mill", start: { x: 0, y: 0, z: 50 } });
  const X0 = -60, DX = 0.25, N = Math.round(120 / DX), hm = new Float64Array(N).fill(-Infinity); if (S.stock) for (let i = 0; i < N; i++) { const x = X0 + (i + 0.5) * DX; if (x >= S.stock[0] && x <= S.stock[1]) hm[i] = S.stock[3]; }
  const hits = [], seen = new Set(); let clrH = Infinity, clrO = Infinity, clrR = Infinity;
  const hit = (ln, zh, en) => { const k = ln + zh; if (!seen.has(k)) { seen.add(k); hits.push({ ln, zh, en }); } };
  const cols = (x, rad) => { const a = Math.max(0, Math.floor((x - rad - X0) / DX)), b = Math.min(N - 1, Math.ceil((x + rad - X0) / DX)); const out = []; for (let i = a; i <= b; i++) { const xc = X0 + (i + 0.5) * DX; if (Math.abs(xc - x) < rad) out.push(i); } return out; };
  const snaps = [];
  res.moves.forEach((m) => { const rapid = m.kind === "rapid" || m.kind === "travel"; for (let j = 1; j < m.pts.length; j++) { const a = m.pts[j - 1], b = m.pts[j], Lg = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(Lg / 0.25));
    for (let t = 1; t <= n; t++) { const x = a[0] + (b[0] - a[0]) * t / n, z = a[2] + (b[2] - a[2]) * t / n;
      const fc = cols(x, S.r), hc = cols(x, S.Rh);
      let top = -Infinity; fc.forEach((i) => { if (hm[i] > top) top = hm[i]; });
      if (top > z + 0.01) { if (rapid) hit(m.ln, "快移撞进工件", "rapid move into the workpiece"); else if (top > z + Lf + 1e-6) hit(m.ln, "切深超过刃长，刀杆蹭工件", "cut deeper than the flute length"); }
      if (rapid && isFinite(top)) clrR = Math.min(clrR, z - top);
      if (!rapid) fc.forEach((i) => { if (hm[i] > z) hm[i] = z; });
      let htop = -Infinity; hc.forEach((i) => { if (hm[i] > htop) htop = hm[i]; }); if (isFinite(htop)) { clrH = Math.min(clrH, z + L - htop); if (z + L < htop - 1e-6) hit(m.ln, `${NM[1][0]}撞到工件`, `${NM[1][1]} hits the workpiece`); }
      S.obs.forEach((o) => { const ovF = x + S.r > o.x0 && x - S.r < o.x1, ovH = x + S.Rh > o.x0 && x - S.Rh < o.x1;
        if (ovF) { clrO = Math.min(clrO, z - o.z1); if (z < o.z1 - 1e-6 && z + Lf > o.z0) hit(m.ln, `${NM[0][0]}撞到${o.zh}`, `${NM[0][1]} hits the ${o.en}`); }
        if (ovH) { clrO = Math.min(clrO, z + L - o.z1); if (z + L < o.z1 - 1e-6) hit(m.ln, `${NM[1][0]}撞到${o.zh}`, `${NM[1][1]} hits the ${o.en}`); } });
    } } snaps.push({ ln: m.ln }); });
  return { res, hits, clrH, clrO, clrR, hm, X0, DX, L, ok: res.errors.length === 0 && hits.length === 0 };
}
const LMIN_M74 = (() => { for (let L = 20; L <= 60; L++) { const r = sim_M74("deep", PROG_M74.deep, L); if (r.ok && r.clrH >= 2 - 1e-9) return L; } return null; })();
const ok_M74 = {};

WQ.lab({
  title: ["M7-4 加工仿真与碰撞检查（综合）", "M7-4 Machining simulation and collision checking (integrated)"],
  goal: ["在仿真里边走程序边切材料，找出快移撞工件、刀柄撞工件、刀撞夹具；定最短的刀具伸出长度和安全高度；3D 打印机空走也会撞件。",
         "Run programs in a simulator that removes material as it goes; find rapids into the work, holder strikes and fixture hits; set the shortest tool stick-out and a safe height; a 3D printer's travel moves can crash too."],
  scenes: [
    { id: "bench", name: ["型腔程序（找撞刀）", "Pocket program (find the crash)"], hide: ["L"], params: { code: { value: PROG_M74.bench } },
      problem: { title: ["实验台：这段程序一开就撞刀", "Test rig: this program crashes at once"],
                 text: ["工件 90 × 30 夹在虎钳里，上表面 Z0。用 Φ10 立铣刀铣一个两层的槽。运行仿真找出撞刀的那一行，改好。", "A 90 × 30 block sits in a vise with its top at Z0. A Φ10 end mill cuts a two-level slot. Run the simulation, find the line that crashes and fix it."] } },
    { id: "deep", name: ["深型腔（刀具伸出）", "Deep pocket (tool stick-out)"], params: { code: { value: PROG_M74.deep } },
      problem: { title: ["实验台：铣 25 mm 深的槽，刀装多长", "Test rig: how far to stick the tool out for a 25 mm deep slot"],
                 text: ["刀柄（夹头）直径 40。刀伸出越长越容易振、越不准，但太短刀柄会碰到槽壁上方的工件。找出刀柄离工件至少留 2 mm 时最短的伸出长度。", "The holder is Φ40. A longer stick-out chatters and loses accuracy, but too short and the holder strikes the work beside the slot. Find the shortest stick-out leaving at least 2 mm between holder and work."] } },
    { id: "robot", robot: true, name: ["夹爪手指（压板）", "Gripper finger (strap clamp)"], hide: ["L"], params: { code: { value: PROG_M74.robot } },
      problem: { title: ["机器人问题：铣夹爪手指时撞了压板", "Robot problem: machining a gripper finger hit the clamp"],
                 text: ["机器人夹爪的手指毛坯用一块高 12 mm 的压板压在中间。程序在两条槽之间快移，安全高度只有 Z5。改安全高度，让刀从压板上方过去、至少留 2 mm。", "The gripper-finger blank is held by a 12 mm high strap clamp in the middle. The program rapids between two slots at only Z5. Raise the safe height so the cutter passes over the clamp with at least 2 mm to spare."] } },
    { id: "life", name: ["3D 打印机空走撞件", "A 3D printer's travel crash"], hide: ["L"], params: { code: { value: PROG_M74.life } },
      problem: { title: ["生活中的例子：喷头把打好的零件撞倒了", "Everyday example: the nozzle knocks over a finished part"],
                 text: ["逐个打印：零件 A（高 20 mm）已经打完，喷头要到另一边打零件 B，却贴着打印床直接走过去。加上抬升（Z hop），让喷头从 A 上方至少 2 mm 过去。", "Printing one at a time: part A (20 mm tall) is done and the nozzle heads across to start part B, travelling right at bed level. Add a Z hop so it clears A by at least 2 mm."] } },
  ],
  params: [
    { id: "code", type: "code", rows: 14, name: ["数控程序", "NC program"], value: PROG_M74.bench },
    { id: "L", name: ["刀具伸出长度 L", "Tool stick-out L"], min: 20, max: 60, step: 1, value: 50, unit: "mm", digits: 0 },
  ],
  buttons: [{ id: "run", name: ["运行仿真", "Run simulation"], primary: true }, { id: "sub", name: ["就用这个长度（提交）", "Use this length (submit)"] }],
  tasks: [
    { id: "crash", text: ["型腔程序：运行，找出撞刀的那一行，改成先快移到工件上方再进给下刀，运行到无碰撞。", "Pocket program: run it, find the crashing line, change it to rapid above the work and then feed down, and run until there is no collision."],
      demo: { scene: "bench", set: { code: FIX_M74.bench }, press: ["run"], wait: 1 } },
    { id: "stick", text: ["深型腔：调伸出长度，找出刀柄离工件不少于 2 mm 时最短的长度，提交（不比它长 1 mm 以上）。", "Deep pocket: adjust the stick-out and submit the shortest length that keeps the holder 2 mm from the work (no more than 1 mm longer)."],
      demo: { scene: "deep", set: { L: LMIN_M74 }, press: ["run", "sub"], wait: 1 } },
    { id: "clamp", robot: true, text: ["夹爪手指：把安全高度改够，运行到无碰撞、刀离压板至少 2 mm。", "Gripper finger: raise the safe height and run until there is no collision and the cutter clears the clamp by 2 mm."],
      demo: { scene: "robot", set: { code: FIX_M74.robot }, press: ["run"], wait: 1 } },
    { id: "hop", text: ["3D 打印：加抬升，运行到喷头不撞零件 A、至少留 2 mm。", "3D printer: add a Z hop and run until the nozzle clears part A by 2 mm."],
      demo: { scene: "life", set: { code: FIX_M74.life }, press: ["run"], wait: 1 } },
  ],
  think: ["为什么下刀要先快移到工件上方一点、再用进给切进去？刀具伸出长度对加工精度有什么影响？仿真软件为什么要连夹具一起建模？", "Why rapid to just above the work and then feed in? How does stick-out affect accuracy? Why must simulation software model the fixtures too?"],

  reset(api, s) { s.sim = null; s.prog = 0; s.msg = s.msg || ""; },
  change(api, s) { s.sim = null; s.msg = ""; },
  action(id, api, s) {
    const sc = api.scene, p = api.p;
    if (id === "run" || id === "sub") { s.sim = sim_M74(sc, p.code, p.L); s.prog = id === "run" ? 0 : s.sim.res.moves.reduce((q, m) => q + m.len, 0); api.running = id === "run"; }
    if (id === "run") {
      const r = s.sim, okO = sc === "robot" || sc === "life" ? r.clrO >= 2 - 1e-9 : true;
      if (r.ok && okO) { ok_M74[sc] = true; if (sc === "bench") api.done("crash"); if (sc === "robot") api.done("clamp"); if (sc === "life") api.done("hop"); s.msg = api.T("没有碰撞。", "No collision."); }
      else s.msg = r.res.errors.length ? api.T(`第 ${r.res.errors[0].ln} 行：${r.res.errors[0].zh}`, `line ${r.res.errors[0].ln}: ${r.res.errors[0].en}`) : r.hits.length ? api.T(`第 ${r.hits[0].ln} 行：${r.hits[0].zh}`, `line ${r.hits[0].ln}: ${r.hits[0].en}`) : api.T(`没撞，但离夹具只有 ${r.clrO.toFixed(1)} mm`, `no crash, but only ${r.clrO.toFixed(1)} mm from the fixture`);
    }
    if (id === "sub" && sc === "deep") { const r = s.sim; if (r.ok && r.clrH >= 2 - 1e-9 && p.L <= LMIN_M74 + 1) { api.done("stick"); s.msg = api.T(`对了：最短 ${LMIN_M74} mm。`, `Correct: ${LMIN_M74} mm at the shortest.`); } else s.msg = !r.ok || r.clrH < 2 ? api.T("刀柄离工件不到 2 mm 或撞了。", "The holder is closer than 2 mm or hits.") : api.T("还能再短。", "It can be shorter."); }
  },
  update(dt, api, s) { if (!s.sim) { api.stop(); return; } s.prog += dt * 150; const tot = s.sim.res.moves.reduce((a, m) => a + m.len, 0); if (s.prog >= tot) { s.prog = tot; api.stop(); } },
  results(api, s) { const o = {}; if (s && s.sim) { o.cH = isFinite(s.sim.clrH) ? s.sim.clrH.toFixed(1) : "—"; o.cO = isFinite(s.sim.clrO) ? s.sim.clrO.toFixed(1) : "—"; o.n = String(s.sim.hits.length); o.L = String(s.sim.L); } return o; },
  readouts(api, s) {
    const f = api.fmt, rows = [];
    if (s.sim) { const r = s.sim; rows.push([["碰撞", "Collisions"], r.hits.length ? r.hits.slice(0, 3).map((e) => api.T(`第 ${e.ln} 行 ${e.zh}`, `L${e.ln} ${e.en}`)).join("；") : api.T("无", "none")]);
      if (r.res.errors.length) rows.push([["报警", "Alarms"], r.res.errors.slice(0, 2).map((e) => api.T(`第 ${e.ln} 行 ${e.zh}`, `L${e.ln} ${e.en}`)).join("；")]);
      rows.push([["刀柄离工件最小间隙", "Least holder–work clearance"], isFinite(r.clrH) ? `${f(r.clrH, 1)} mm` : "—"], [["刀具离夹具最小间隙", "Least tool–fixture clearance"], isFinite(r.clrO) ? `${f(r.clrO, 1)} mm` : "—"]); }
    else rows.push([["状态", "State"], api.T("改好程序后按“运行仿真”", "edit the program, then Run")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene, S = SET_M74[sc], p = api.p, L = S.L == null ? p.L : S.L, zlo = -35, zhi = sc === "life" ? 40 : 60;
    const k = Math.min(w * 0.94 / 120, h * 0.9 / (zhi - zlo)), X = (x) => w / 2 + x * k, Y = (z) => h * 0.95 - (z - zlo) * k, c = api.ctx;
    if (S.stock) { const hm = s && s.sim ? s.sim.hm : null, X0 = -60, DX = 0.25; c.beginPath(); c.moveTo(X(S.stock[0]), Y(S.stock[2]));
      for (let x = S.stock[0]; x <= S.stock[1] + 1e-9; x += DX) { const i = Math.round((x - X0) / DX - 0.5), top = hm && isFinite(hm[i]) ? Math.min(hm[i], s && s.sim ? cutTo_M74(s, x) : 0) : S.stock[3]; c.lineTo(X(x), Y(top)); }
      c.lineTo(X(S.stock[1]), Y(S.stock[2])); c.closePath(); c.fillStyle = "#cfd8dc"; c.fill(); c.strokeStyle = css("--ink"); c.lineWidth = 1; c.stroke(); }
    S.obs.forEach((o) => { api.rect(X(o.x0), Y(o.z1), (o.x1 - o.x0) * k, (o.z1 - o.z0) * k, "#a1887f", css("--ink"), 0); api.label(api.T(o.zh, o.en), X((o.x0 + o.x1) / 2), Y(o.z1) - 4, css("--muted"), 10, "center"); });
    if (!s || !s.sim) { drawTool_M74(api, X, Y, k, 0, 50, S, L); return; }
    let left = s.prog, tip = [0, 0, 50];
    s.sim.res.moves.forEach((m) => { if (left <= 0) return; for (let j = 1; j < m.pts.length; j++) { const a = m.pts[j - 1], b = m.pts[j], Lg = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1e-9, fr = Math.min(1, left / Lg), e = a.map((v, q) => v + (b[q] - v) * fr);
      api.line(X(a[0]), Y(a[2]), X(e[0]), Y(e[2]), m.kind === "rapid" || m.kind === "travel" ? css("--accent") : m.kind === "extrude" ? "#ef6c00" : css("--red"), m.kind === "rapid" || m.kind === "travel" ? 1 : 2); tip = e; left -= Lg; if (left <= 0) break; } });
    drawTool_M74(api, X, Y, k, tip[0], tip[2], S, L);
  },
});
function cutTo_M74(s, x) { const hm = s.sim.hm, i = Math.round((x - s.sim.X0) / s.sim.DX - 0.5); return isFinite(hm[i]) ? hm[i] : 0; }
function drawTool_M74(api, X, Y, k, x, z, S, L) { const css = api.css, Lf = Math.min(S.Lf, L);
  api.rect(X(x - S.r), Y(z + Lf), 2 * S.r * k, Lf * k, "rgba(255,183,77,0.7)", api.css("--ink"), 0);
  if (L > Lf) api.rect(X(x - Math.min(S.r, 4)), Y(z + L), 2 * Math.min(S.r, 4) * k, (L - Lf) * k, "rgba(176,190,197,0.9)", css("--ink"), 0);
  api.rect(X(x - S.Rh), Y(z + L + 30), 2 * S.Rh * k, 30 * k, "rgba(120,144,156,0.85)", css("--ink"), 2); }
