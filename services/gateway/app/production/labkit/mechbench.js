// WenQuest mechanics and heat bench (第 218 轮，J1 大学物理·力学热学): the instruments of a university mechanics lab,
// drawn like the real ones and read by the student — a vernier caliper (0.02 mm) with a magnifier over the vernier, a
// micrometer (0.01 mm, read to 0.001 mm; each has its own zero error; ratchet), a travelling microscope (drum 0.01 mm,
// with backlash), an equal-arm physical balance (levelling feet, balance nut, beam arrest, weights and rider; the arms
// are not quite equal) and an electronic balance (tare).
// The readings the student types are checked against what the instrument really showed at that moment. Sample sizes,
// zero errors, the arm ratio and the backlash carry this student's spread (示例值).
//
//   const M = WQMECH.make(B, mods)   M.step(dt), M.mod(id), M.cal(m), M.mic(m), M.scopeX(m), M.bal(m)
(function (root) {
"use strict";
const K = {
  CAL: { RES: 0.02, MAG: 60, WIN: 7 },                        // vernier 0.02 mm; magnifier 60 px/mm, 7 divisions in view
  MIC: { RES: 0.01, LIMIT: 0.004, SQUEEZE: 0.005 },             // micrometer: limit of error 0.004 mm (0–25 mm, grade 1)
  MICRO: { RES: 0.01, BACK: 0.03, FIELD: 0.45 },                // travelling microscope: drum 0.01 mm, backlash, field ±0.45 mm
  BAL: { S: 0.02, RIDER: 1.0, W: 2 * Math.PI * 0.35, Z: 0.18, LIMIT: 0.05 },   // physical balance: 0.02 g/div, rider 0–1 g
  EBAL: { RES: 0.01, PAPER: 0.35 },
  // the sample set (示例值): a brass hollow cylinder, a steel ball, a fine wire
  CYL: { OD: 30.0, ID: 20.0, H: 40.0, RHO: 8.47 }, BALL: { D: 7.938, RHO: 7.85 }, WIRE: { D: 0.30 },
};
const TYPES = {
  caliper: { label: "游标卡尺（0.02 mm）", w: 480, h: 220 },
  micrometer: { label: "螺旋测微器（千分尺，0.01 mm）", w: 330, h: 220 },
  microscope: { label: "读数显微镜（测微鼓轮 0.01 mm）", w: 330, h: 250 },
  balance: { label: "物理天平（感量 0.02 g）", w: 480, h: 250 },
  ebalance: { label: "电子天平（0.01 g）", w: 330, h: 250 },
};
// further apparatus (labkit/mechdyn.js …) register here: { type: { label, w, h, init(M, m, r), step(M, m, dt), draw(D, g, m, x, y, w, h), snap(M, m, inst, auto) } }
const EXT = () => root.WQMECHEXT || {};
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r2 = (x, q) => Math.round(x / q) * q;
const WEIGHTS = [100, 50, 20, 20, 10, 5, 2, 2, 1];               // the weight box (g); below 1 g the rider on the beam

class MechBench {
  constructor(B, mods) {
    this.B = B; this.rnd = mulberry32(((B.seed || 1) * 2654435761) ^ 0x2218);
    const r = this.rnd;
    // this student's samples: the cylinder slightly tapered and out of round, the ball not quite a sphere
    const od = r2(K.CYL.OD + (r() - 0.5) * 0.6, 0.001), id = r2(K.CYL.ID + (r() - 0.5) * 0.6, 0.001), h = r2(K.CYL.H + (r() - 0.5) * 0.8, 0.001);
    const ball = r2(K.BALL.D + (r() - 0.5) * 0.004, 0.0001), wire = r2(K.WIRE.D + (r() - 0.5) * 0.1, 0.0001);
    const spread = (x, s) => [0, 1, 2].map(() => r2(x + (r() - 0.5) * s, 0.001));
    this.sample = { od: spread(od, 0.03), id: spread(id, 0.03), h: spread(h, 0.03), ball: [0, 1, 2].map(() => r2(ball + (r() - 0.5) * 0.002, 0.0001)), wire: [0, 1, 2].map(() => r2(wire + (r() - 0.5) * 0.004, 0.0001)) };
    const vol = Math.PI / 4 * (od * od - id * id) * h / 1000;        // cm³
    this.sample.mass = r2(vol * K.CYL.RHO * (1 + (r() - 0.5) * 0.01), 0.001);
    this.sample.wc = r2(20 + 10 * r(), 0.001);                       // where the wire lies under the microscope (mm)
    { const q = mulberry32(((B.seed || 1) * 2654435761) ^ 0x2184a), yd = r2(0.600 + (q() - 0.5) * 0.02, 0.0001); this.sample.yw = [0, 1, 2].map(() => r2(yd + (q() - 0.5) * 0.004, 0.0001));
      this.sample.sb = [2, 3, 4].map((dn) => { const c = r2(dn + (q() - 0.5) * 0.01, 0.0001); return [0, 1, 2].map(() => r2(c + (q() - 0.5) * 0.003, 0.0001)); }); }   // the falling-ball steel balls (J1-6)   // the Young's-modulus wire (J1-4)
    this.mods = mods.map((m) => ({ ...m, st: this.init(m) }));
    if (!B.events) B.events = [];
    this.t = 0;
  }
  init(m) {
    const r = this.rnd;
    switch (m.type) {
      case "caliper": return { where: "od", pos: 0, clamp: false, view: 0 };
      case "micrometer": return { zero: r2((r() < 0.4 ? -1 : 1) * (0.004 + r() * 0.008), 0.001), mode: "open", ratchet: true, pos: 0, squeezed: false };
      case "microscope": return { r: 18, x: 18 - K.MICRO.BACK, dir: 1, pos: 0, back: r2(K.MICRO.BACK * (0.8 + 0.4 * r()), 0.001) };
      case "balance": return { tilt: (r() < 0.5 ? -1 : 1) * (2 + Math.floor(r() * 3)), nut: r2((r() - 0.5) * 0.3, 0.001), rel: false, obj: null, w: WEIGHTS.map(() => 0), rider: 0,
        th: 0, om: 0, k: 1 + (r() - 0.5) * 4e-4, knocks: 0 };
      case "ebalance": return { paper: false, obj: false, tare: 0, on: true };
      default: { const X = EXT()[m.type]; return X ? X.init(this, m, r) : {}; }
    }
  }
  mod(id) { return this.mods.find((m) => m.id === id); }
  ofType(t) { return this.mods.filter((m) => m.type === t); }
  ev(kind, text) { this.B.events.push({ t: this.t, kind, text }); }
  // ------------------------------------------------------------------ what each instrument shows
  cal(m) {                                  // caliper reading (mm), or null when the jaws are open
    const s = m.st; if (!s.clamp) return null;
    return this.sample[s.where][s.pos];
  }
  micR(m) {                                 // micrometer reading (mm)
    const s = m.st; if (s.mode === "open") return 12.5;
    const vb = () => { const v = this.ofType("viscometer")[0]; return v ? v.st.ball : 0; };
    const obj = s.mode === "ball" ? (m.obj === "sball" ? this.sample.sb[vb()] : this.sample[m.obj === "wire" ? "yw" : "ball"])[s.pos] : 0;
    return obj + s.zero - (s.mode === "ball" && !s.ratchet ? K.MIC.SQUEEZE : 0);
  }
  edges(m) { const d = this.sample.wire[m.st.pos], c = this.sample.wc; return [c - d / 2, c + d / 2]; }
  moveMicro(m, d) {                         // turn the drum by d mm: the crosshair follows, taking up the backlash on a reversal
    const s = m.st; s.r = r2(Math.max(0, Math.min(50, s.r + d)), 0.001);
    if (d > 0) { s.x = Math.max(s.x, s.r - s.back); s.dir = 1; } else if (d < 0) { s.x = Math.min(s.x, s.r); s.dir = -1; }
    s.x = r2(s.x, 0.0001);
  }
  // the balance: weights on the right pan; pointer divisions ≈ (left torque − right torque) / sensitivity
  wsum(m) { return m.st.w.reduce((a, n, i) => a + n * WEIGHTS[i], 0) + m.st.rider; }
  balTarget(m) {
    const s = m.st, L = 1, R = s.k, mass = this.sample.mass;
    const left = s.obj === "L" ? mass : 0, right = s.obj === "R" ? mass : 0, w = this.wsum(m);
    const wl = left + (s.obj === "R" ? w : 0), wr = right + (s.obj === "R" ? 0 : w);
    const torque = wl * L - wr * R + s.nut + s.tilt * 0.01;          // the nut and an unlevelled base shift the zero
    return Math.max(-12, Math.min(12, torque / K.BAL.S));
  }
  ebal(m) {
    const s = m.st; if (!s.on) return null;
    return (s.paper ? K.EBAL.PAPER : 0) + (s.obj ? this.sample.mass : 0) - s.tare;
  }
  step(dt) {
    this.t += dt;
    for (const m of this.mods) { const X = EXT()[m.type]; if (X && X.step) X.step(this, m, dt); }
    for (const m of this.ofType("balance")) {
      const s = m.st, tg = s.rel ? this.balTarget(m) : 0, W = K.BAL.W, z = K.BAL.Z;
      const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n;
      for (let i = 0; i < n; i++) { const a = W * W * (tg - s.th) - 2 * z * W * s.om; s.om += a * h; s.th += s.om * h; }
      if (!s.rel) { s.th *= Math.exp(-dt * 8); s.om *= Math.exp(-dt * 8); }
    }
  }
}

// ================================================================ the page
function mount(o) {
  const { B, S, deskEl, act } = o, el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const M = new MechBench(B, S.panel); B.mech = M; o.M = M;
  o.S = S;
  const NS = "http://www.w3.org/2000/svg", sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const txt = (g, x, y, s, size, fill, anchor, weight) => { const t = sv("text", { x, y, "font-size": size || 10, fill: fill || "#333", "text-anchor": anchor || "start" }); if (weight) t.setAttribute("font-weight", weight); t.textContent = s; g.appendChild(t); return t; };
  const line = (g, x1, y1, x2, y2, stroke, w) => g.appendChild(sv("line", { x1, y1, x2, y2, stroke: stroke || "#222", "stroke-width": w || 1 }));
  const wrap = el("div", "pw-wrap"), H = S.panelH || 560, svg = sv("svg", { viewBox: `0 0 1000 ${H}`, class: "pw-svg" });
  const hint = el("div", "bb-hint"); hint.textContent = S.hint || "照实物读数：游标读到 0.02 mm，千分尺和显微镜估读到 0.001 mm";
  wrap.append(svg, hint); if (!S.real3d) deskEl.appendChild(wrap);      // 第 219 轮: a real-lab page shows the 3D room instead
  const TY = (t) => TYPES[t] || EXT()[t];
  for (const m of M.mods) { const T = TY(m.type); m.box = { x: m.x, y: m.y, w: m.w || T.w, h: m.h || T.h }; }
  function ctl(g, x, y, text, on, f, cls) {
    const b = sv("g", { class: "pw-btn" + (cls ? " " + cls : "") }); b.appendChild(sv("rect", { x, y, width: Math.max(18, [...text].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e80 ? 10 : 6), 0) + 8), height: 15, rx: 3, fill: on ? "#f2c94c" : "#e3e7ea", stroke: "#7a8590" }));
    txt(b, x + 4, y + 11, text, 9.5, "#222"); b.addEventListener("click", (e) => { e.stopPropagation(); f(); draw(); }); g.appendChild(b);
    return b;
  }
  const NAMES = { od: "外径", id: "内径", h: "高度" };
  function drawCaliper(g, m, x, y, w) {
    const s = m.st, R = M.cal(m);
    // the whole caliper, small: beam, fixed jaw, sliding jaw at the reading
    const bx = x + 14, by = y + 30, px = 5.2, open = R != null ? R : 46;
    g.appendChild(sv("rect", { x: bx, y: by, width: 300, height: 14, fill: "#c9ccd1", stroke: "#555" }));
    for (let k = 0; k <= 55; k++) line(g, bx + 8 + k * px, by, bx + 8 + k * px, by + (k % 10 ? (k % 5 ? 4 : 6) : 8), "#333", 0.6);
    g.appendChild(sv("path", { d: `M${bx} ${by + 14} h8 v32 h-8 z M${bx} ${by} h8 v-16 h-6 z`, fill: "#b9bcc2", stroke: "#555" }));
    const jx = bx + 8 + open * px;
    g.appendChild(sv("path", { d: `M${jx} ${by - 4} h34 v22 h-34 z M${jx} ${by + 18} h6 v28 h-6 z M${jx} ${by - 4} h4 v-12 h-3 z`, fill: "#a9adb4", stroke: "#444" }));
    if (R != null) {                         // the sample between the jaws
      const name = NAMES[s.where];
      g.appendChild(sv("rect", { x: bx + 8, y: by + 50, width: open * px, height: 12, fill: "#d4a94a", stroke: "#8a6a20", rx: 2 }));
      txt(g, bx + 8 + open * px / 2, by + 60, `空心圆柱 · ${name} · 第 ${s.pos + 1} 处`, 8.5, "#3a2a00", "middle");
    } else txt(g, bx + 40, by + 60, "量爪松开", 9, "#555");
    // the magnifier over the vernier: main scale above, vernier below, 60 px/mm, 7 vernier divisions in view
    const mx = x + 10, my = y + 112, mw = w - 20, mh = 66, P = K.CAL.MAG;
    g.appendChild(sv("rect", { x: mx, y: my, width: mw, height: mh, rx: 6, fill: "#f7f5ea", stroke: "#8a8"}));
    txt(g, mx + 4, my + 10, "放大镜（游标）", 8, "#575");
    if (R != null) {
      const v0 = s.view, zero = Math.floor(R);               // vernier division v at x = R + v·0.98 mm; left edge of the view
      const left = R + v0 * 0.98 - 0.4, sx = (mm) => mx + (mm - left) * P;
      const cp = sv("clipPath", { id: "cal" + m.id }), cr = sv("rect", { x: mx + 2, y: my + 2, width: mw - 4, height: mh - 4 }); cp.appendChild(cr); g.appendChild(cp);
      const gg = sv("g", { "clip-path": `url(#cal${m.id})` }); g.appendChild(gg);
      for (let k = Math.floor(left); k <= left + mw / P + 1; k++) {
        const X = sx(k); line(gg, X, my + 14, X, my + 14 + (k % 10 ? (k % 5 ? 12 : 17) : 22), "#222", 1);
        if (k % 10 === 0) txt(gg, X, my + 48 - 14, String(k / 10), 9, "#111", "middle");
      }
      line(gg, mx, my + 34, mx + mw, my + 34, "#888", 0.6);
      for (let v = 0; v <= 50; v++) {
        const X = sx(R + v * 0.98); if (X < mx - 5 || X > mx + mw + 5) continue;
        line(gg, X, my + 35, X, my + 35 + (v % 5 ? 10 : 16), "#1a3d7c", 1);
        if (v % 5 === 0) txt(gg, X, my + 62, String(v / 5), 9, "#1a3d7c", "middle");
      }
      void zero;
      ctl(g, x + w - 116, y + 92, "◀ 游标", false, () => { s.view = Math.max(0, s.view - 3); act("calview", s.view); });
      ctl(g, x + w - 60, y + 92, "游标 ▶", false, () => { s.view = Math.min(44, s.view + 3); act("calview", s.view); });
    } else txt(g, mx + mw / 2, my + 40, "夹上再读", 10, "#888", "middle");
    const bb = y + 190;
    ["od", "id", "h"].forEach((k, i) => ctl(g, x + 10 + i * 48, bb, NAMES[k], s.where === k, () => { s.where = k; s.clamp = false; act("calwhere", k); }));
    ctl(g, x + 162, bb, "换一处", false, () => { s.pos = (s.pos + 1) % 3; s.clamp = false; act("calpos", s.pos); });
    ctl(g, x + 232, bb, s.clamp ? "松开" : "夹上", s.clamp, () => { s.clamp = !s.clamp; s.view = 0; act("calclamp", s.clamp); });
  }
  function drawMic(g, m, x, y, w) {
    const s = m.st, R = M.micR(m), N = m.obj === "wire" ? "钢丝" : "钢球", P2 = m.obj === "wire" ? "处" : "个方向";
    // sleeve (main scale 0.5 mm: whole mm above the line, halves below) and thimble scale (50 divisions) beside the line
    const sx0 = x + 30, ly = y + 90, P = 16, show = 16;
    g.appendChild(sv("rect", { x: sx0 - 6, y: ly - 26, width: show * P + 12, height: 52, fill: "#d9dce0", stroke: "#666" }));
    line(g, sx0 - 6, ly, sx0 + show * P, ly, "#111", 1.1);
    for (let k = 0; k <= show * 2; k++) { const X = sx0 + k * P / 2, up = k % 2 === 0; line(g, X, ly, X, ly + (up ? -10 : 8), "#111", 0.9); if (up && k % 10 === 0) txt(g, X, ly - 13, String(k / 2), 9, "#111", "middle"); }
    const edge = sx0 + Math.max(-0.2, R) * P;
    g.appendChild(sv("rect", { x: edge, y: ly - 44, width: x + w - 20 - edge, height: 88, fill: "#c6cace", stroke: "#555" }));
    const f = ((R % 0.5) + 0.5) % 0.5 / 0.01, D = 9;             // thimble divisions at the reference line
    for (let k = Math.floor(f) - 4; k <= Math.floor(f) + 5; k++) {
      const Y = ly + (f - k) * D; if (Y < ly - 42 || Y > ly + 42) continue;
      const kk = ((k % 50) + 50) % 50; line(g, edge, Y, edge + (kk % 5 ? 9 : 15), Y, "#111", 0.9);
      if (kk % 5 === 0) txt(g, edge + 18, Y + 3, String(kk), 8.5, "#111");
    }
    txt(g, x + 10, y + 154, { open: "测杆退开", zero: "测砧、测杆直接闭合（读零点）", ball: `夹住${N} · 第 ${s.pos + 1} ${P2}` }[s.mode], 9, "#333");
    const bb = y + 166;
    ctl(g, x + 10, bb, "退开", s.mode === "open", () => { s.mode = "open"; act("mic", "open"); });
    ctl(g, x + 54, bb, "闭合读零点（棘轮）", s.mode === "zero", () => { s.mode = "zero"; s.ratchet = true; act("mic", "zero"); });
    ctl(g, x + 10, bb + 20, `夹${N}（棘轮）`, s.mode === "ball" && s.ratchet, () => { s.mode = "ball"; s.ratchet = true; act("mic", "ball"); });
    ctl(g, x + 136, bb + 20, `夹${N}（直接拧）`, s.mode === "ball" && !s.ratchet, () => { s.mode = "ball"; s.ratchet = false; s.squeezed = true; M.ev("warn", `没用棘轮直接拧：测杆把${N}压紧了，读数偏小几微米`); act("mic", "squeeze"); });
    ctl(g, x + 10, bb + 40, m.obj === "wire" ? "换一处（上、中、下）" : "转钢球换方向", false, () => { s.pos = (s.pos + 1) % 3; if (s.mode === "ball") s.mode = "open"; act("micpos", s.pos); });
  }
  function drawMicro(g, m, x, y, w) {
    const s = m.st, [e1, e2] = M.edges(m);
    // the eyepiece: the wire as a dark band, the crosshair fixed at the centre (the stage moves)
    const cx = x + 80, cy = y + 100, rad = 62, P = rad / K.MICRO.FIELD;
    const cp = sv("clipPath", { id: "eye" + m.id }); cp.appendChild(sv("circle", { cx, cy, r: rad })); g.appendChild(cp);
    const gg = sv("g", { "clip-path": `url(#eye${m.id})` }); g.appendChild(gg);
    gg.appendChild(sv("circle", { cx, cy, r: rad, fill: "#f4f1dc" }));
    gg.appendChild(sv("rect", { x: cx + (e1 - s.x) * P, y: cy - rad, width: (e2 - e1) * P, height: 2 * rad, fill: "#3b3a36" }));
    line(gg, cx, cy - rad, cx, cy + rad, "#c0392b", 1); line(gg, cx - rad, cy, cx + rad, cy, "#c0392b", 0.6);
    g.appendChild(sv("circle", { cx, cy, r: rad, fill: "none", stroke: "#333", "stroke-width": 3 }));
    txt(g, cx, cy + rad + 14, `细丝 · 第 ${s.pos + 1} 处`, 8.5, "#333", "middle");
    // the main scale (mm) and the drum (100 divisions = 1 mm)
    const mx = x + 160, my = y + 50;
    g.appendChild(sv("rect", { x: mx, y: my - 18, width: 150, height: 34, fill: "#e8e6dc", stroke: "#666" }));
    const mm = Math.floor(s.r);
    for (let k = mm - 3; k <= mm + 4; k++) { const X = mx + 75 + (k - s.r) * 18; if (X < mx + 2 || X > mx + 148) continue; line(g, X, my - 2, X, my + (k % 5 ? 8 : 12), "#111", 0.9); if (k % 5 === 0) txt(g, X, my - 6, String(k), 8.5, "#111", "middle"); }
    g.appendChild(sv("path", { d: `M${mx + 75} ${my + 16} l-4 -6 h8 z`, fill: "#c0392b" })); txt(g, mx + 4, my - 8, "主尺 mm", 7.5, "#555");
    const dx = mx, dy = y + 120, f = (s.r % 1) / 0.01, D = 10;
    g.appendChild(sv("rect", { x: dx, y: dy - 28, width: 150, height: 56, fill: "#d2d5d9", stroke: "#555", rx: 4 }));
    for (let k = Math.floor(f) - 7; k <= Math.floor(f) + 8; k++) { const X = dx + 75 + (k - f) * D; if (X < dx + 2 || X > dx + 148) continue; const kk = ((k % 100) + 100) % 100; line(g, X, dy - 10, X, dy + (kk % 5 ? 2 : 8), "#111", 0.9); if (kk % 10 === 0) txt(g, X, dy + 20, String(kk), 8.5, "#111", "middle"); }
    line(g, dx + 75, dy - 26, dx + 75, dy - 8, "#c0392b", 1.5); txt(g, dx + 4, dy - 18, "鼓轮", 7.5, "#555");
    const bb = y + 190;
    [["◀◀", -0.1], ["◀", -0.01], ["‹", -0.002], ["›", 0.002], ["▶", 0.01], ["▶▶", 0.1]].forEach(([t, d], i) => ctl(g, x + 10 + i * 34, bb, t, false, () => { M.moveMicro(m, d); act("micro", s.r); }, "mi-" + i));
    ctl(g, x + 220, bb, "换一处", false, () => { s.pos = (s.pos + 1) % 3; act("micropos", s.pos); });
    txt(g, x + 10, bb + 32, "同一根细丝两条边要朝同一方向转鼓轮去对准", 8.5, "#555");
  }
  function drawBalance(g, m, x, y, w) {
    const s = m.st, cx = x + 170, cy = y + 60, tilt = s.th * 0.006;
    // levelling bubble
    g.appendChild(sv("circle", { cx: x + 30, cy: y + 210, r: 12, fill: "#e8f4e8", stroke: "#575" })); g.appendChild(sv("circle", { cx: x + 30, cy: y + 210, r: 4, fill: "none", stroke: "#575" }));
    g.appendChild(sv("circle", { cx: x + 30 + s.tilt * 2.2, cy: y + 210, r: 3.2, fill: "#9cc" }));
    txt(g, x + 48, y + 214, "水准泡", 8, "#555");
    // pillar, beam (tilted by the pointer), pans
    g.appendChild(sv("rect", { x: cx - 5, y: cy, width: 10, height: 120, fill: "#888" }));
    const bl = 120, ex = bl * Math.cos(tilt), ey = bl * Math.sin(tilt);
    line(g, cx - ex, cy + ey, cx + ex, cy - ey, "#333", 4);
    for (let k = 0; k <= 50; k++) { const f = k / 50, X = cx + 10 + f * 100 * Math.cos(tilt), Y = cy - 10 * Math.sin(tilt) - f * 100 * Math.sin(tilt); line(g, X, Y, X, Y - (k % 5 ? 3 : 6), "#111", 0.6); }
    const rx = cx + 10 + s.rider / K.BAL.RIDER * 100 * Math.cos(tilt), ry = cy - 10 * Math.sin(tilt) - s.rider / K.BAL.RIDER * 100 * Math.sin(tilt);
    g.appendChild(sv("path", { d: `M${rx - 3} ${ry - 9} h6 l-3 8 z`, fill: "#b7950b" }));
    for (const [sx, sy, side] of [[cx - ex, cy + ey, "L"], [cx + ex, cy - ey, "R"]]) {
      line(g, sx, sy, sx, sy + 70, "#555", 1); g.appendChild(sv("path", { d: `M${sx - 32} ${sy + 70} q32 14 64 0`, fill: "#d9d9d9", stroke: "#555" }));
      if (s.obj === side) g.appendChild(sv("rect", { x: sx - 12, y: sy + 52, width: 24, height: 18, fill: "#d4a94a", stroke: "#8a6a20", rx: 3 }));
      if ((s.obj === "R" ? "L" : "R") === side) { let k = 0; s.w.forEach((n, i) => { for (let j = 0; j < n; j++) { const h = 6 + Math.log10(WEIGHTS[i] + 1) * 6; g.appendChild(sv("rect", { x: sx - 28 + (k % 4) * 14, y: sy + 66 - h - Math.floor(k / 4) * 20, width: 12, height: h, fill: "#c9a227", stroke: "#7d6608" })); txt(g, sx - 22 + (k % 4) * 14, sy + 64 - Math.floor(k / 4) * 20, String(WEIGHTS[i]), 6.5, "#222", "middle"); k++; } }); }
    }
    // pointer and its scale at the foot of the pillar
    const py = cy + 125, pa = s.th * 0.045;
    for (let k = -10; k <= 10; k++) { const X = cx + k * 4; line(g, X, py, X, py + (k % 5 ? 4 : 8), "#111", 0.7); if (k % 5 === 0) txt(g, X, py + 17, String(k), 7.5, "#111", "middle"); }
    line(g, cx, cy, cx + 120 * Math.sin(pa), cy + 122 * Math.cos(pa), "#c0392b", 1.2);
    txt(g, cx + 50, py + 15, s.rel ? "横梁已释放" : "横梁止动", 8.5, s.rel ? "#1e7a3c" : "#555");
    // controls
    const bx = x + 320;
    txt(g, bx, y + 30, "底脚螺钉", 8.5, "#333"); ctl(g, bx + 52, y + 20, "◀", false, () => { s.tilt -= 1; act("tilt", s.tilt); }); ctl(g, bx + 76, y + 20, "▶", false, () => { s.tilt += 1; act("tilt", s.tilt); });
    txt(g, bx, y + 52, "平衡螺母", 8.5, "#333"); ctl(g, bx + 52, y + 42, "◀", false, () => { s.nut = r2(s.nut - 0.01, 0.001); act("nut", s.nut); }); ctl(g, bx + 76, y + 42, "▶", false, () => { s.nut = r2(s.nut + 0.01, 0.001); act("nut", s.nut); });
    ctl(g, bx + 104, y + 42, "‹", false, () => { s.nut = r2(s.nut - 0.002, 0.001); act("nut", s.nut); }); ctl(g, bx + 126, y + 42, "›", false, () => { s.nut = r2(s.nut + 0.002, 0.001); act("nut", s.nut); });
    ctl(g, bx, y + 64, s.rel ? "止动横梁" : "释放横梁", s.rel, () => { s.rel = !s.rel; act("rel", s.rel); });
    const guard = (f) => () => { if (s.rel) { s.knocks++; M.ev("warn", "横梁没止动就放取物体、加减砝码：刀口受冲击（记一次）"); } f(); };
    ctl(g, bx, y + 86, "样品放左盘", s.obj === "L", guard(() => { s.obj = "L"; act("obj", "L"); }));
    ctl(g, bx, y + 106, "样品放右盘", s.obj === "R", guard(() => { s.obj = "R"; act("obj", "R"); }));
    ctl(g, bx + 96, y + 86, "取下样品", false, guard(() => { s.obj = null; act("obj", null); }));
    txt(g, bx, y + 138, "砝码（放另一盘）", 8.5, "#333");
    [100, 50, 20, 10, 5, 2, 1].forEach((v, i) => ctl(g, bx + (i % 4) * 36, y + 144 + Math.floor(i / 4) * 18, "+" + v, false, guard(() => { const j = WEIGHTS.findIndex((x2, k) => x2 === v && s.w[k] === 0); if (j >= 0) { s.w[j] = 1; act("w+", v); } })));
    [100, 50, 20, 10, 5, 2, 1].forEach((v, i) => ctl(g, bx + (i % 4) * 36, y + 184 + Math.floor(i / 4) * 18, "−" + v, false, guard(() => { let j = -1; WEIGHTS.forEach((x2, k) => { if (x2 === v && s.w[k]) j = k; }); if (j >= 0) { s.w[j] = 0; act("w-", v); } })));
    txt(g, bx, y + 234, `游码 ${s.rider.toFixed(2)} g`, 8.5, "#333");
    ctl(g, bx + 70, y + 224, "◀", false, () => { s.rider = r2(Math.max(0, s.rider - 0.1), 0.01); act("rider", s.rider); }); ctl(g, bx + 92, y + 224, "‹", false, () => { s.rider = r2(Math.max(0, s.rider - 0.02), 0.01); act("rider", s.rider); });
    ctl(g, bx + 114, y + 224, "›", false, () => { s.rider = r2(Math.min(1, s.rider + 0.02), 0.01); act("rider", s.rider); }); ctl(g, bx + 136, y + 224, "▶", false, () => { s.rider = r2(Math.min(1, s.rider + 0.1), 0.01); act("rider", s.rider); });
  }
  function drawEbal(g, m, x, y, w) {
    const s = m.st, v = M.ebal(m);
    g.appendChild(sv("rect", { x: x + 40, y: y + 40, width: 250, height: 120, rx: 10, fill: "#dfe3e6", stroke: "#555" }));
    g.appendChild(sv("ellipse", { cx: x + 165, cy: y + 62, rx: 80, ry: 12, fill: "#eceff1", stroke: "#777" }));
    if (s.paper) g.appendChild(sv("rect", { x: x + 125, y: y + 52, width: 80, height: 6, fill: "#fff", stroke: "#aaa" }));
    if (s.obj) g.appendChild(sv("rect", { x: x + 150, y: y + 34, width: 30, height: 20, fill: "#d4a94a", stroke: "#8a6a20", rx: 3 }));
    g.appendChild(sv("rect", { x: x + 95, y: y + 100, width: 140, height: 34, rx: 4, fill: "#15261c" }));
    txt(g, x + 228, y + 124, v == null ? "" : (v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + " g", 18, "#7CFC6E", "end", 600);
    const bb = y + 180;
    ctl(g, x + 10, bb, s.paper ? "取下称量纸" : "放称量纸", s.paper, () => { s.paper = !s.paper; act("paper", s.paper); });
    ctl(g, x + 104, bb, s.obj ? "取下样品" : "放样品", s.obj, () => { s.obj = !s.obj; act("eobj", s.obj); });
    ctl(g, x + 184, bb, "去皮 TARE", false, () => { s.tare = (s.paper ? K.EBAL.PAPER : 0) + (s.obj ? M.sample.mass : 0); act("tare"); });
  }
  const DRAW = { caliper: drawCaliper, micrometer: drawMic, microscope: drawMicro, balance: drawBalance, ebalance: drawEbal };
  function draw() {
    svg.innerHTML = "";
    svg.appendChild(sv("rect", { x: 0, y: 0, width: 1000, height: H, rx: 10, fill: "#5a4632" }));
    for (const m of M.mods) {
      const T = TY(m.type), { x, y, w, h } = m.box, g = sv("g", {});
      g.appendChild(sv("rect", { x, y, width: w, height: h, rx: 6, fill: "#eef0ea", stroke: "#1f2622" }));
      txt(g, x + 8, y + 14, m.name || T.label, 10.5, "#223", "start", 600);
      if (DRAW[m.type]) DRAW[m.type](g, m, x, y, w, h); else T.draw(D, g, m, x, y, w, h);
      svg.appendChild(g);
    }
  }
  const D = { M, K, sv, txt, line, ctl, act, el, r2 };
  o.draw = draw;
  B.snap = () => {
    const inst = {}, auto = {};
    for (const m of M.ofType("caliper")) { const R = M.cal(m); if (R != null) inst["mc.cal"] = { v: R, tol: 0.011, how: "游标读到 0.02 mm" }; auto["mc.cw"] = `${NAMES[m.st.where]} · 第 ${m.st.pos + 1} 处`; }
    for (const m of M.ofType("micrometer")) { if (m.st.mode !== "open") inst["mc.mic"] = { v: M.micR(m), tol: 0.0016, how: "千分尺估读到 0.001 mm" }; auto["mc.mw"] = { open: "退开", zero: "零点", ball: m.obj === "wire" ? `钢丝 · 第 ${m.st.pos + 1} 处` : `钢球 · 方向 ${m.st.pos + 1}` }[m.st.mode]; }
    for (const m of M.ofType("microscope")) { inst["mc.mi"] = { v: m.st.r, tol: 0.0016, how: "鼓轮估读到 0.001 mm" }; auto["mc.mp"] = `第 ${m.st.pos + 1} 处`; }
    for (const m of M.ofType("balance")) { inst["mc.w"] = { v: M.wsum(m), tol: 0.006, how: "砝码加游码" }; auto["mc.side"] = { L: "样品在左盘", R: "样品在右盘" }[m.st.obj] || "空盘"; }
    for (const m of M.ofType("ebalance")) { const v = M.ebal(m); if (v != null) inst["mc.e"] = { v, tol: 0.006, how: "显示值" }; }
    for (const m of M.mods) { const X = EXT()[m.type]; if (X && X.snap) X.snap(M, m, inst, auto); }
    return { inst, auto };
  };
  draw();
  return o;
}
const PLUGIN = {
  mount(o) { if (!o.INST.includes("mech")) return; this.o = mount(o); },
  frame(dt) { const o = this.o; if (!o) return; o.M.step(Math.min(dt, 0.1)); if (!o.S.real3d) o.draw(); },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQMECH = { K, TYPES, WEIGHTS, MechBench, r2, mulberry32, make: (B, mods) => new MechBench(B, mods), PLUGIN };
if (typeof module !== "undefined" && module.exports) module.exports = root.WQMECH;
})(typeof window !== "undefined" ? window : globalThis);
