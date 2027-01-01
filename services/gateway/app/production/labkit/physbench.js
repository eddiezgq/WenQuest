// WenQuest physics electrical bench (第 217 轮，J2 大学物理·电磁学): the boxed instruments of a university physics lab,
// drawn like the real ones and wired post to post — a DC supply, dial resistance boxes (six decades, class 0.1), a slide
// rheostat, a 100 µA moving-coil meter, a centre-zero galvanometer with its "电计 / 短路" keys, a UJ31-type potentiometer
// (standard cell, working-current knobs, measuring dials, ×1 / ×10), a 4½-digit multimeter, switches, a reversing switch,
// fixed and thermistor resistors, and a conducting-paper field tray with a probe.
// The circuit is solved as DC nodal analysis. The pointers are moving coils: second-order dynamics (overshoot, damping,
// settling), a pointer driven far past its stop bends (zero shifted), a meter held at 1.5× full scale burns out.
// Readings come from the simulated instruments; part values carry this student's spread (示例值).
//
//   const P = WQPHYS.make(B, mods)   P.wire(a, b), P.solve(), P.step(dt), P.read(), P.field(x, y)
(function (root) {
"use strict";
const K = {
  DIALS: [10000, 1000, 100, 10, 1, 0.1], RB_RES: 0.02, RB_A: 0.001, RB_B: 0.002,
  PS_R: 0.05, PS_IMAX: 1.0,
  METER: { FS: 100e-6, DIV: 100, W: 2 * Math.PI * 1.1, Z: 0.65 },
  GALV: { CI: 1e-6, RG: 50, DIV: 30, W: 2 * Math.PI * 0.55, Z: 0.22, ZS: 3.5 },
  DVM: { RIN: 1e7, RMA: 10 },
  POT: { ES: 1.01860, RS: 101.86, RFIX: 240, RSTD: 600, RX: 500, RX10: 10000, RCOARSE: 1e4, I0: 0.01 },
  THERM: { R25: 10000, B: 3950, TAU: 8 },
  PAPER: { RS: 2000, W: 200, H: 150, H_MM: 1, RP: 3000, A: 8, B: 60 },
  // 第 217 轮 magnetics (示例值 unless noted): a GaAs Hall element (n-type) in an electromagnet's gap
  HALL: { D: 0.2e-3, N: 6.2e21, R0: 2.0, RIN: 500, ROUT: 300, KB: 0.30, BSAT: 0.62, VN: 0.08e-3, VRL: 0.03e-3, VE: 0.015, NOISE: 25e-6, ISMAX: 10e-3, ISBURN: 15e-3, RM: 5, HALF: 18, EDGE: 7 },
  E: 1.602176634e-19, MU0: 4e-7 * Math.PI,
  // Helmholtz pair (R = 100 mm, 200 turns each) and the horizontal field and inclination of two places, near the WMM
  // model values (示例值)
  HELM: { R: 0.1, N: 200, RC: 12 },
  LOC: { sh: { name: "上海", H: 33.5e-6, I: 47.0 }, gv: { name: "盖恩斯维尔", H: 23.9e-6, I: 58.9 } },
  // hysteresis: a toroid N1 = 100, N2 = 150, mean path 75 mm, section 1.2 cm², R1 = 2 Ω, integrator R2 = 50 kΩ, 50 Hz
  HYST: { N1: 100, N2: 150, L: 0.075, S: 1.2e-4, R1: 2, R2: 5e4, F: 50, MAT: { si: { name: "硅钢片", Bs: 1.55, Hc: 42, a: 65 }, fe: { name: "锰锌铁氧体", Bs: 0.42, Hc: 16, a: 22 } } },
  // NMR: γ/2π of the proton and of 19F (CODATA / public tables); the permanent magnet ≈ 0.47 T (示例值, each magnet differs)
  NMR: { GP: 42.577478, GF: 40.078, B0: 0.47, SWEEP: 0.5e-3, F: 50, NS: 3000 },
};
const TYPES = {
  ps: { label: "直流稳压电源 0–30 V", terms: ["+", "-"], w: 170 },
  rbox: { label: "电阻箱 ZX21（0.1 级）", terms: ["0", "99999.9"], w: 250 },
  rheo: { label: "滑线变阻器", terms: ["A", "C", "B"], w: 200 },
  meter: { label: "微安表头 100 µA", terms: ["+", "-"], w: 170, h: 150 },
  galv: { label: "检流计 AC5", terms: ["+", "-"], w: 170, h: 150 },
  dvm: { label: "数字万用表 4½ 位", terms: ["V", "mA", "COM"], w: 180 },
  pot: { label: "箱式电位差计 UJ31", terms: ["E+", "E-", "X+", "X-", "G+", "G-"], w: 330, h: 140 },
  sw: { label: "开关 K", terms: ["a", "b"], w: 100 },
  rev: { label: "换向开关", terms: ["a", "b", "c", "d"], w: 140 },
  rx: { label: "待测电阻", terms: ["a", "b"], w: 110 },
  therm: { label: "热敏电阻（恒温槽）", terms: ["a", "b"], w: 170 },
  paper: { label: "导电纸电场描绘仪", terms: ["A", "B", "P"], w: 250, h: 210 },
  hallsrc: { label: "霍尔效应实验仪（双路恒流源）", terms: ["Is+", "Is-", "IM+", "IM-"], w: 250, h: 120 },
  hallmag: { label: "电磁铁 + 霍尔元件（GaAs）", terms: ["I+", "I-", "H+", "H-", "M+", "M-"], w: 300, h: 150 },
  lockin: { label: "锁相放大器", terms: ["A", "B"], w: 200, h: 110 },
  helm: { label: "亥姆霍兹线圈 + 罗盘", terms: ["I+", "I-"], w: 260, h: 210 },
  dip: { label: "磁倾针", terms: [], w: 170, h: 170 },
  hyst: { label: "磁滞回线实验仪", terms: ["X", "Y", "G"], w: 230, h: 130 },
  nmr: { label: "核磁共振仪（边限振荡器）", terms: ["X", "Y", "G"], w: 280, h: 140 },
  scope: { label: "示波器（两通道）", terms: ["X", "Y", "G"], w: 320, h: 250 },
};
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(r) { let u = 0; for (let i = 0; i < 6; i++) u += r(); return u - 3; }
function solveLin(A, b) {
  const n = b.length;
  for (let k = 0; k < n; k++) {
    let p = k, best = Math.abs(A[k][k]); for (let i = k + 1; i < n; i++) { const v = Math.abs(A[i][k]); if (v > best) { best = v; p = i; } }
    if (best < 1e-300) return null;
    if (p !== k) { [A[k], A[p]] = [A[p], A[k]]; [b[k], b[p]] = [b[p], b[k]]; }
    for (let i = k + 1; i < n; i++) { const f = A[i][k] / A[k][k]; if (!f) continue; for (let j = k; j < n; j++) A[i][j] -= f * A[k][j]; b[i] -= f * b[k]; }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
  return x;
}
const rbNominal = (s) => s.d.reduce((a, d, i) => a + d * K.DIALS[i], 0);
const rbLimit = (R) => K.RB_A * R + K.RB_B * K.DIALS.length;           // ZX21 class 0.1: Δ = 0.1 % R + 0.002 Ω × 6 dials

class PhysBench {
  constructor(B, mods) {
    this.B = B; this.rnd = mulberry32(((B.seed || 1) * 2654435761) ^ 0x2217);
    this.mods = mods.map((m) => ({ ...m, st: this.init(m) })); this.wires = []; this.nextW = 1; this.res = null;
    if (!B.events) B.events = [];
    this.flags = {}; this.t = 0;
  }
  init(m) {
    const r = this.rnd;
    switch (m.type) {
      case "ps": return { v: 0, on: false, trip: false };
      case "rbox": return { d: (m.d || [0, 0, 0, 0, 0, 0]).slice(), eps: K.DIALS.map(() => (r() - 0.5) * 0.001) };
      case "rheo": return { r: m.r || 200, pos: m.pos != null ? m.pos : 0.5 };
      case "meter": return { rg: m.rg || Math.round(1500 + 1000 * r()), th: 0, om: 0, over: 0, burnt: false, bent: 0 };
      case "galv": return { rg: K.GALV.RG, th: 0, om: 0, key: false, short: false, slam: 0, bent: 0 };
      case "dvm": return { mode: "V" };
      case "pot": return { c: 5, m: 5, f: 10, k2: "off", k1: 1, g: "off", d1: 0, d2: 0, d3: 0 };
      case "sw": return { on: false };
      case "rev": return { s: 0 };
      case "rx": return { r: (m.r || 470) * (1 + (r() - 0.5) * 0.08) };
      case "therm": return { set: 25, T: 25 };
      case "paper": return { shape: m.shape || "coax", loose: m.loose !== false, px: null, py: null, marks: [], grid: null };
      case "hallsrc": return { is: 0, im: 0, ac: false };
      case "hallmag": return { x: 0, T: 0, burnt: false, n: 0, kb: K.HALL.KB * (1 + (r() - 0.5) * 0.04), r0: K.HALL.R0 * (0.7 + 0.6 * r()) };
      case "lockin": return { tau: 1, x: 0 };
      case "helm": return { alpha: m.alpha != null ? m.alpha : 70, loc: m.loc || "sh", phone: false, th: 0, om: 0 };
      case "dip": return { beta: m.beta != null ? m.beta : 35, th: 0, om: 0 };
      case "hyst": return { mat: "si", u: 0, c: 10e-6, demag: false };
      case "nmr": return { f: 19.00, amp: 5, rf: 4, sample: "cu", b0: K.NMR.B0 * (1 + (r() - 0.5) * 0.04) };
      case "scope": return { mode: m.mode || "xy", vx: m.vx || 0.1, vy: m.vy || 0.02, cx: 0, cy: 0 };
      default: return {};
    }
  }
  mod(id) { return this.mods.find((m) => m.id === id); }
  ofType(t) { return this.mods.filter((m) => m.type === t); }
  ev(kind, text, part) { this.B.events.push({ t: Date.now(), kind, text, part }); }
  wire(a, b) {
    for (const t of [a, b]) { const [m, k] = [t.slice(0, t.indexOf(".")), t.slice(t.indexOf(".") + 1)]; if (!this.mod(m) || !TYPES[this.mod(m).type].terms.includes(k)) throw new Error(`没有接线柱 ${t}`); }
    if (a === b) throw new Error("同一个接线柱");
    const w = { id: "w" + this.nextW++, a, b }; this.wires.push(w); this.res = null; return w;
  }
  unwire(id) { this.wires = this.wires.filter((w) => w.id !== id); this.res = null; }
  nets() {
    const par = {}, find = (x) => { if (par[x] === undefined) par[x] = x; while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (const w of this.wires) { const a = find(w.a), b = find(w.b); if (a !== b) par[b] = a; }
    return find;
  }
  // ---------------------------------------------------------------- the resistance of each part
  rboxR(m) { const s = m.st; return s.d.reduce((a, d, i) => a + d * K.DIALS[i] * (1 + s.eps[i]), 0) + K.RB_RES; }
  thermR(m) { const T = m.st.T + 273.15; return K.THERM.R25 * Math.exp(K.THERM.B * (1 / T - 1 / 298.15)); }
  paperR(m) {
    const P = K.PAPER, s = m.st.shape;
    if (s === "coax") return P.RS / (2 * Math.PI) * Math.log(P.B / P.A);
    if (s === "plates") return P.RS * 120 / 80;
    return P.RS * 0.9;
  }
  potI0(m, V) { const s = m.st, rp = 10 * s.c + s.m + 0.05 * s.f; return V / (K.POT.RFIX + rp); }
  potReading(m) { const s = m.st; return s.k1 * (0.1 * s.d1 + 0.01 * s.d2 + 0.0001 * s.d3); }
  // ---------------------------------------------------------------- nodal analysis
  build(I0s) {
    const N = this.nets(), idx = new Map(), els = [], inj = [];
    const node = (t) => { const n = N(t); if (!idx.has(n)) idx.set(n, idx.size); return idx.get(n); };
    const inode = (name) => { if (!idx.has(name)) idx.set(name, idx.size); return idx.get(name); };
    const R = (a, b, r, key) => { els.push({ a, b, g: 1 / r, key }); };
    const S = (a, b, v, r, key) => { els.push({ a, b, g: 1 / r, key, v }); inj.push([a, b, v / r]); };   // a source v (a positive) behind r
    for (const m of this.mods) {
      const t = (k) => node(m.id + "." + k), s = m.st;
      switch (m.type) {
        case "ps": if (s.on && !s.trip) S(t("+"), t("-"), s.v, K.PS_R, m.id); break;
        case "rbox": R(t("0"), t("99999.9"), this.rboxR(m), m.id); break;
        case "rheo": { const ra = Math.max(0.05, s.r * s.pos), rb = Math.max(0.05, s.r * (1 - s.pos)); R(t("A"), t("C"), ra, m.id + ":ac"); R(t("C"), t("B"), rb, m.id + ":cb"); break; }
        case "meter": if (!s.burnt) R(t("+"), t("-"), s.rg, m.id); break;
        case "galv": if (s.short) R(t("+"), t("-"), 0.5, m.id + ":short"); if (s.key) R(t("+"), t("-"), s.rg, m.id); break;
        case "dvm": if (s.mode === "V") R(t("V"), t("COM"), K.DVM.RIN, m.id + ":v"); else R(t("mA"), t("COM"), K.DVM.RMA, m.id + ":ma"); break;
        case "sw": if (s.on) R(t("a"), t("b"), 0.01, m.id); break;
        case "rev": if (s.s === 1) { R(t("a"), t("c"), 0.01, m.id + ":1"); R(t("b"), t("d"), 0.01, m.id + ":2"); } else if (s.s === -1) { R(t("a"), t("d"), 0.01, m.id + ":1"); R(t("b"), t("c"), 0.01, m.id + ":2"); } break;
        case "rx": R(t("a"), t("b"), s.r, m.id); break;
        case "therm": R(t("a"), t("b"), this.thermR(m), m.id); break;
        case "hallmag": {
          if (!s.burnt) R(t("I+"), t("I-"), K.HALL.RIN, m.id + ":in");
          R(t("M+"), t("M-"), K.HALL.RM, m.id + ":coil");
          const h = this.hall(m); S(t("H+"), t("H-"), h.dc + s.n, K.HALL.ROUT, m.id + ":out");
          break;
        }
        case "lockin": R(t("A"), t("B"), 1e7, m.id); break;
        case "helm": R(t("I+"), t("I-"), K.HELM.RC, m.id); break;
        case "paper": {
          R(t("A"), t("B"), this.paperR(m), m.id);
          if (s.px != null) {                                   // the probe touches the paper: P sits at the field's potential there
            const phi = this.phi(m, s.px, s.py); if (phi != null) { const w = inode(m.id + ":w"); R(t("A"), w, this.paperR(m) * 50 * Math.max(1e-4, 1 - phi), m.id + ":pa"); R(w, t("B"), this.paperR(m) * 50 * Math.max(1e-4, phi), m.id + ":pb"); R(w, t("P"), K.PAPER.RP, m.id + ":p"); }
          }
          break;
        }
        case "pot": {
          const I0 = I0s.get(m.id) || 0, rp = 10 * s.c + s.m + 0.05 * s.f;
          R(t("E+"), t("E-"), K.POT.RFIX + rp, m.id + ":work");
          const rg = s.g === "coarse" ? K.POT.RCOARSE : 0;
          if (s.g !== "off" && s.k2 === "std") S(t("G+"), t("G-"), K.POT.ES - I0 * K.POT.RS, K.POT.RSTD + rg, m.id + ":std");
          if (s.g !== "off" && s.k2 === "x") { R(t("X-"), t("G-"), 0.01, m.id + ":xl"); S(t("X+"), t("G+"), s.k1 * I0 * (this.potReading(m) / s.k1) / K.POT.I0, (s.k1 === 10 ? K.POT.RX10 : K.POT.RX) + rg, m.id + ":x"); }
          break;
        }
        default: break;
      }
    }
    return { idx, els, inj, node };
  }
  solve() {
    const pots = this.ofType("pot"), I0s = new Map();
    let out = null;
    for (let it = 0; it < (pots.length ? 4 : 1); it++) {
      const ck = this.build(I0s), n = ck.idx.size;
      const A = [...Array(n)].map(() => new Array(n).fill(0)), b = new Array(n).fill(0);
      for (let i = 0; i < n; i++) A[i][i] = 1e-12;
      for (const e of ck.els) { A[e.a][e.a] += e.g; A[e.b][e.b] += e.g; A[e.a][e.b] -= e.g; A[e.b][e.a] -= e.g; }
      for (const [p, q, cur] of ck.inj) { b[p] += cur; b[q] -= cur; }
      const v = solveLin(A, b) || new Array(n).fill(0);
      const V = (k) => v[k] || 0;
      out = { ck, V, I: (e) => (V(e.a) - V(e.b) - (e.v || 0)) * e.g };
      for (const m of pots) I0s.set(m.id, this.potI0(m, V(ck.node(m.id + ".E+")) - V(ck.node(m.id + ".E-"))));
    }
    out.I0 = I0s; this.res = out; return out;
  }
  v(t) { const r = this.res || this.solve(); const N = this.nets()(t); return r.ck.idx.has(N) ? r.V(r.ck.idx.get(N)) : 0; }
  vb(a, b) { return this.v(a) - this.v(b); }
  iOf(key) { const r = this.res || this.solve(); const e = r.ck.els.find((x) => x.key === key); return e ? r.I(e) : 0; }
  // ---------------------------------------------------------------- magnetics
  // the current a constant-current output drives round a loop, through wires and closed switches only: +I, −I or 0
  loopI(src, a, b, I) {
    const par = {}, find = (x) => { if (par[x] === undefined) par[x] = x; while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const uni = (x, y) => { x = find(x); y = find(y); if (x !== y) par[y] = x; };
    for (const w of this.wires) uni(w.a, w.b);
    for (const m of this.mods) {
      if (m.type === "rev" && m.st.s === 1) { uni(m.id + ".a", m.id + ".c"); uni(m.id + ".b", m.id + ".d"); }
      if (m.type === "rev" && m.st.s === -1) { uni(m.id + ".a", m.id + ".d"); uni(m.id + ".b", m.id + ".c"); }
      if (m.type === "sw" && m.st.on) uni(m.id + ".a", m.id + ".b");
    }
    const [p, q] = src;
    if (find(p) === find(a) && find(q) === find(b)) return I;
    if (find(p) === find(b) && find(q) === find(a)) return -I;
    return 0;
  }
  hallCurrents(m) {
    const src = this.ofType("hallsrc")[0]; if (!src) return { is: 0, im: 0, ac: false };
    const s = src.st, id = src.id;
    const is = m.st.burnt ? 0 : this.loopI([id + ".Is+", id + ".Is-"], m.id + ".I+", m.id + ".I-", s.is);
    const im = this.loopI([id + ".IM+", id + ".IM-"], m.id + ".M+", m.id + ".M-", s.im);
    return { is, im, ac: s.ac };
  }
  gapB(m, im) {                              // the gap field at the element's position: tanh saturation, flat middle, soft edges
    const H = K.HALL, s = m.st, b0 = H.BSAT * Math.tanh(s.kb * im / H.BSAT);
    const prof = 1 / (1 + Math.exp((Math.abs(s.x) - H.HALF) / (H.EDGE / 4)));
    return b0 * (0.02 + 0.98 * prof);
  }
  hall(m) {                                  // {dc, ac}: what the output shows at DC, and its amplitude at the Is modulation
    const H = K.HALL, c = this.hallCurrents(m), B = this.gapB(m, c.im), RH = -1 / (H.N * K.E);
    const heat = 1 + 0.02 * m.st.T, vh = RH * c.is * B / H.D, v0 = m.st.r0 * heat * c.is, ve = H.VE * c.is * B;
    const vn = H.VN * B / 0.3 + H.VRL * B / 0.3;          // Nernst and Righi–Leduc: follow B only
    if (c.ac) return { dc: vn, ac: vh + v0 + ve, B, is: c.is, im: c.im };
    return { dc: vh + v0 + ve + vn, ac: 0, B, is: c.is, im: c.im };
  }
  helmB(m, I) { return 0.7155 * K.MU0 * K.HELM.N * I / K.HELM.R; }   // (4/5)^(3/2) μ0 N I / R at the centre
  compassTarget(m) {                          // the needle's angle from north (deg): Earth's horizontal field + the coils + a phone
    const s = m.st, loc = K.LOC[s.loc], I = this.iOf(m.id), Bc = this.helmB(m, I), a = s.alpha * Math.PI / 180;
    let bn = loc.H + Bc * Math.cos(a), be = Bc * Math.sin(a);
    if (s.phone) { bn += 6e-6; be += 10e-6; }
    return Math.atan2(be, bn) * 180 / Math.PI;
  }
  dipTarget(m) {                              // the dip needle in a frame turned β from the magnetic meridian
    const loc = K.LOC[(this.ofType("helm")[0] || { st: { loc: "sh" } }).st.loc], I = loc.I * Math.PI / 180, b = m.st.beta * Math.PI / 180;
    return Math.atan(Math.tan(I) / Math.cos(b)) * 180 / Math.PI;
  }
  // hysteresis: branches B±(H) = Bs[tanh((H ∓ Hc)/a) ± δ] closing at ±Hm (δ makes them meet at the tip); a magnetised ring
  // that was not demagnetised shows a loop shifted up by a remanent bias
  loopAt(m, H, up) {
    const s = m.st, M = K.HYST.MAT[s.mat], Hm = this.hystHm(m);
    const t1 = Math.tanh((Hm + M.Hc) / M.a), t2 = Math.tanh((Hm - M.Hc) / M.a), d = (t1 - t2) / 2;
    const b = up ? M.Bs * (Math.tanh((H - M.Hc) / M.a) + d) : M.Bs * (Math.tanh((H + M.Hc) / M.a) - d);
    return b + K.MU0 * H + (s.demag ? 0 : 0.12 * M.Bs);
  }
  hystHm(m) { return K.HYST.N1 * (m.st.u / 50) / K.HYST.L; }        // excitation: peak current U/50 A
  hystWave(m) {                              // one period of X = i R1 and Y = the integrator's output (finite R2·C)
    const Hy = K.HYST, s = m.st, n = 2000, T = 1 / Hy.F, dt = T / n, Hm = this.hystHm(m), x = [], y = [], B = [];
    for (let k = 0; k < n; k++) { const ph = 2 * Math.PI * k / n, H = Hm * Math.sin(ph), up = Math.cos(ph) >= 0; B.push(this.loopAt(m, H, up)); x.push(Hm * Math.sin(ph) * Hy.L / Hy.N1 * Hy.R1); }
    let uc = 0; const tau = Hy.R2 * s.c;
    for (let rep = 0; rep < 4; rep++) for (let k = 0; k < n; k++) {
      const dB = (B[(k + 1) % n] - B[k]) / dt, e = Hy.N2 * Hy.S * dB;           // the secondary's EMF
      uc += (e - uc) / tau * dt;                                                // RC integrator: duc/dt = (e − uc)/(R2 C)
      if (rep === 3) y.push(uc);
    }
    // the integrator only sees changes of B: its level is set by history — centred after demagnetising, shifted by the
    // remanent bias when the ring was left magnetised
    const mean = y.reduce((a, v) => a + v, 0) / n, bm = B.reduce((a, v) => a + v, 0) / n, k = Hy.N2 * Hy.S / (Hy.R2 * s.c);
    return { x, y: y.map((v) => v - mean + k * bm), B, Hm };
  }
  nmrWave(m) {                               // one sweep period: X = the sweep voltage, Y = the absorption signal
    const N = K.NMR, s = m.st, n = N.NS, sw = N.SWEEP * s.amp / 5, g = s.sample === "f" ? N.GF : N.GP, br = s.f / g;   // resonance field for this frequency (T)
    const width = s.sample === "pure" ? 0.015e-3 : s.sample === "f" ? 0.05e-3 : 0.03e-3;      // the magnet's inhomogeneity and T2
    const sat = s.sample === "pure" ? 0.25 : 0.05, strength = s.sample === "pure" ? 0.25 : s.sample === "f" ? 0.5 : 1;
    const amp = strength * s.rf / (1 + sat * s.rf * s.rf) * 0.2;                 // RF level: more signal, then saturation
    const x = [], y = [];
    for (let k = 0; k < n; k++) { const ph = 2 * Math.PI * k / n, B = s.b0 + sw * Math.sin(ph); x.push(Math.sin(ph) * s.amp / 5); y.push(amp / (1 + ((B - br) / width) ** 2)); }
    return { x, y, br, sw };
  }
  // the waveform an instrument terminal carries, for the scope: {x:[], y:[]} per module, picked by which terminal is wired
  wave(term) {
    const id = term.slice(0, term.indexOf(".")), k = term.slice(term.indexOf(".") + 1), m = this.mod(id); if (!m) return null;
    const w = m.type === "hyst" ? this.hystWave(m) : m.type === "nmr" ? this.nmrWave(m) : null; if (!w) return null;
    return k === "X" ? w.x : k === "Y" ? w.y : null;
  }
  scopeIn(sc, ch) {                           // what is wired to a scope input (and its ground to the same module's G)
    const N = this.nets(); if (N(sc.id + ".G") === sc.id + ".G" && !this.wires.some((w) => w.a === sc.id + ".G" || w.b === sc.id + ".G")) return null;
    for (const m of this.mods) if ((m.type === "hyst" || m.type === "nmr") && N(m.id + ".G") === N(sc.id + ".G")) for (const k of ["X", "Y"]) if (N(m.id + "." + k) === N(sc.id + "." + ch)) return this.wave(m.id + "." + k);
    return null;
  }
  // ---------------------------------------------------------------- the conducting paper: Laplace on a 1 mm grid
  inPaper(shape, x, y) {
    const P = K.PAPER;
    if (shape === "coax") return Math.hypot(x - 100, y - 75) <= P.B;
    return x >= 0 && x <= P.W && y >= 0 && y <= P.H;
  }
  electrode(shape, x, y, loose) {            // 1 = A, 0 = B, null = paper
    const P = K.PAPER;
    if (shape === "coax") {
      const r = Math.hypot(x - 100, y - 75);
      if (r <= P.A) { if (!loose) return 1; const a = Math.atan2(y - 75, x - 100); return Math.abs(a) < Math.PI / 3 ? 1 : null; }   // a loose screw: only one side touches
      if (r >= P.B - 0.01) return 0;
      return null;
    }
    if (shape === "plates") { if (y >= 35 && y <= 115) { if (Math.abs(x - 40) <= 2) return loose && y > 75 ? null : 1; if (Math.abs(x - 160) <= 2) return 0; } return null; }
    if (Math.hypot(x - 60, y - 75) <= 2.5) return 1;
    if (Math.abs(x - 160) <= 2 && y >= 20 && y <= 130) return 0;
    return null;
  }
  grid(m) {
    const s = m.st, key = s.shape + (s.loose ? "L" : "T");
    if (s.grid && s.grid.key === key) return s.grid;
    const h = K.PAPER.H_MM, nx = K.PAPER.W / h + 1, ny = K.PAPER.H / h + 1, u = new Float64Array(nx * ny), fix = new Int8Array(nx * ny), inside = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = i * h, y = j * h, k = j * nx + i; inside[k] = this.inPaper(s.shape, x, y) || this.electrode(s.shape, x, y, false) === 0 ? 1 : 0;
      const e = this.electrode(s.shape, x, y, s.loose); if (e != null && inside[k]) { fix[k] = 1; u[k] = e; } else if (inside[k]) { fix[k] = 0; u[k] = 0.5; }
      if (s.shape === "coax" && Math.hypot(x - 100, y - 75) >= K.PAPER.B - 0.01) { inside[k] = 1; fix[k] = 1; u[k] = 0; }
      if (s.shape === "coax" && s.loose && Math.hypot(x - 100, y - 75) <= K.PAPER.A && !fix[k]) inside[k] = 0;      // the disc under a loose screw is not in contact
    }
    const om = 1.96;
    for (let it = 0; it < 4000; it++) {
      let dmax = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i; if (!inside[k] || fix[k]) continue;
        let sum = 0, c = 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const kk = jj * nx + ii; if (!inside[kk]) continue; sum += u[kk]; c++; }   // the paper's edge: no current out (Neumann)
        if (!c) continue;
        const nv = u[k] + om * (sum / c - u[k]); dmax = Math.max(dmax, Math.abs(nv - u[k])); u[k] = nv;
      }
      if (dmax < 2e-6) break;
    }
    s.grid = { key, nx, ny, u, inside }; return s.grid;
  }
  phi(m, x, y) {                              // relative potential (A = 1, B = 0) at (x, y) mm; null off the paper
    if (!this.inPaper(m.st.shape, x, y)) return null;
    const g = this.grid(m), h = K.PAPER.H_MM, fi = x / h, fj = y / h, i = Math.min(g.nx - 2, Math.floor(fi)), j = Math.min(g.ny - 2, Math.floor(fj)), a = fi - i, b = fj - j;
    const at = (ii, jj) => g.u[jj * g.nx + ii];
    return at(i, j) * (1 - a) * (1 - b) + at(i + 1, j) * a * (1 - b) + at(i, j + 1) * (1 - a) * b + at(i + 1, j + 1) * a * b;
  }
  // ---------------------------------------------------------------- the pointers and slow things
  targets() {
    const out = new Map();
    for (const m of this.ofType("meter")) out.set(m.id, m.st.burnt ? 0 : this.iOf(m.id) / K.METER.FS * K.METER.DIV);
    for (const m of this.ofType("galv")) out.set(m.id, m.st.key && !m.st.short ? this.iOf(m.id) / K.GALV.CI : 0);
    return out;
  }
  step(dt) {
    this.t += dt;
    for (const m of this.ofType("therm")) { const s = m.st; s.T += (s.set - s.T) * Math.min(1, dt / K.THERM.TAU); this.res = null; }
    const r = this.solve();
    for (const m of this.ofType("ps")) {
      const s = m.st; if (!s.on || s.trip) continue; const i = Math.abs(this.iOf(m.id));
      if (i > K.PS_IMAX) { s.trip = true; this.ev("trip", `电源过流保护：输出电流 ${i.toFixed(2)} A，电源关断。查接线有没有短路，再按“复位”`); this.solve(); }
    }
    for (const m of this.ofType("hallmag")) {
      const st = m.st, c = this.hallCurrents(m), H = K.HALL, a = Math.abs(c.is);
      st.T += ((a > H.ISMAX ? ((a / H.ISMAX) ** 2 - 1) * 40 : 0) - st.T) * Math.min(1, dt / 4);       // self-heating above 10 mA
      if (!st.burnt && a > H.ISBURN) { st.over = (st.over || 0) + dt; if (st.over > 3) { st.burnt = true; this.ev("burn", `霍尔元件烧了：工作电流 ${(a * 1000).toFixed(1)} mA，超过额定 10 mA（先发热、读数漂移，再烧断）`); } } else st.over = 0;
      if (!st.warned && a > H.ISMAX) { st.warned = true; this.ev("hot", `工作电流 ${(a * 1000).toFixed(1)} mA 超过霍尔元件额定 10 mA：元件发热，不等位电势在漂`); }
      st.n = gauss(this.rnd) * H.NOISE; this.res = null;
    }
    for (const m of this.ofType("lockin")) {                 // the lock-in: the in-phase amplitude at the Is modulation, averaged over τ
      const hm = this.ofType("hallmag")[0], N = this.nets();
      let sig = 0;
      if (hm && N(m.id + ".A") === N(hm.id + ".H+") && N(m.id + ".B") === N(hm.id + ".H-")) sig = this.hall(hm).ac / Math.SQRT2;
      else if (hm && N(m.id + ".A") === N(hm.id + ".H-") && N(m.id + ".B") === N(hm.id + ".H+")) sig = -this.hall(hm).ac / Math.SQRT2;
      const target = sig + gauss(this.rnd) * K.HALL.NOISE * 0.05 / Math.sqrt(m.st.tau);
      m.st.x += (target - m.st.x) * Math.min(1, dt / m.st.tau);
    }
    for (const m of this.ofType("helm")) this.needle(m.st, this.compassTarget(m), 2 * Math.PI * 0.8, 0.18, -90, 90, dt);
    for (const m of this.ofType("dip")) this.needle(m.st, this.dipTarget(m), 2 * Math.PI * 0.6, 0.15, -90, 90, dt);
    const tg = this.targets();
    for (const m of this.ofType("meter")) {
      const s = m.st, T = tg.get(m.id), M = K.METER;
      if (!s.burnt && T > 1.5 * M.DIV) { s.over += dt; if (s.over > 0.5) { s.burnt = true; this.ev("burn", `${m.name || "微安表头"}烧了：电流 ${(T / M.DIV * 100).toFixed(0)} µA，超过满偏 1.5 倍——表头前面要先串足够大的保护电阻`); this.res = null; } }
      else s.over = Math.max(0, s.over - dt);
      if (T < -0.5 * M.DIV && !s.bent) { s.bent = 3; this.ev("bent", `${m.name || "微安表头"}接反了，指针反打到头、打弯了（零点偏了 3 格）`); }
      this.needle(s, T + s.bent, M.W, M.Z, 0, M.DIV * 1.08, dt);
    }
    for (const m of this.ofType("galv")) {
      const s = m.st, T = tg.get(m.id), G = K.GALV;
      if (Math.abs(T) > 8 * G.DIV && !s.bent) { s.slam += dt; if (s.slam > 0.12) { s.bent = 2.5 * Math.sign(T); this.ev("bent", `检流计打表！电流 ${(Math.abs(T) * G.CI * 1e6).toFixed(0)} µA，指针撞到头打弯了（零点偏 ${Math.abs(s.bent)} 格）。先用“粗”或串保护电阻、点按“电计”找大致平衡，再细调`); } }
      else s.slam = 0;
      this.needle(s, T + s.bent, G.W, s.short ? G.ZS : G.Z, -G.DIV * 1.1, G.DIV * 1.1, dt);
    }
    void r;
  }
  needle(s, target, w, z, lo, hi, dt) {
    const n = Math.max(1, Math.ceil(dt / 0.005)), h = dt / n;
    for (let k = 0; k < n; k++) {
      const a = w * w * (target - s.th) - 2 * z * w * s.om; s.om += a * h; s.th += s.om * h;
      if (s.th > hi) { s.th = hi; s.om = 0; } if (s.th < lo) { s.th = lo; s.om = 0; }
    }
  }
  replace(id) {                              // a new meter or galvanometer from the cupboard (logged)
    const m = this.mod(id); if (!m) return;
    if (m.type === "meter") { m.st.burnt = false; m.st.bent = 0; m.st.over = 0; }
    if (m.type === "galv") { m.st.bent = 0; m.st.slam = 0; }
    this.res = null; this.ev("info", `换了一只新的${m.name || TYPES[m.type].label}（记进实验记录）`);
    this.B.replaced = (this.B.replaced || 0) + 1;
  }
  // ---------------------------------------------------------------- instruments
  dvm(m) {
    const s = m.st;
    if (s.mode === "V") {
      const u = this.vb(m.id + ".V", m.id + ".COM"), a = Math.abs(u), rng = a < 0.199995 ? 0.2 : a < 1.99995 ? 2 : a < 19.9995 ? 20 : 200, res = rng / 20000;
      const shown = Math.round(u / res) * res;
      if (rng === 0.2) return { v: shown, text: (shown * 1000).toFixed(2) + " mV", tol: 0.0005 * a + 2 * res, res, unit: "V" };
      return { v: shown, text: a >= 200 ? "OL" : shown.toFixed(rng === 2 ? 4 : rng === 20 ? 3 : 2) + " V", tol: 0.0005 * a + 2 * res, res, unit: "V" };
    }
    const i = this.iOf(m.id + ":ma"), a = Math.abs(i), rng = a < 0.0199995 ? 0.02 : 0.2, res = rng / 20000, shown = Math.round(i / res) * res;
    return { v: shown, text: a >= 0.2 ? "OL" : (shown * 1000).toFixed(rng === 0.02 ? 3 : 2) + " mA", tol: 0.002 * a + 2 * res, res, unit: "A" };
  }
  read() {
    const out = {};
    for (const m of this.ofType("meter")) out["m:" + m.id] = m.st.th;
    for (const m of this.ofType("galv")) out["g:" + m.id] = m.st.th;
    for (const m of this.ofType("dvm")) out["d:" + m.id] = this.dvm(m);
    return out;
  }
}

// ================================================================ the page
function mount(o) {
  const { B, S, shelf, deskEl, act, ui } = o, el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const P = new PhysBench(B, S.panel); B.ph = P; o.P = P;
  const NS = "http://www.w3.org/2000/svg", sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const txt = (g, x, y, s, size, fill, anchor, weight) => { const t = sv("text", { x, y, "font-size": size || 10, fill: fill || "#333", "text-anchor": anchor || "start" }); if (weight) t.setAttribute("font-weight", weight); t.textContent = s; g.appendChild(t); return t; };
  void shelf;
  const tool = { first: null, sel: null };
  const wrap = el("div", "pw-wrap"), bar = el("div", "pw-bar"), H = S.panelH || 560, svg = sv("svg", { viewBox: `0 0 1000 ${H}`, class: "pw-svg" });
  const hint = el("div", "bb-hint"); hint.textContent = "点一个接线柱，再点另一个，就接上一根线";
  wrap.append(bar, svg, hint); deskEl.appendChild(wrap);
  bar.innerHTML = `<button id="phDel">拆掉选中的导线</button><button id="phCancel">取消</button>`;
  bar.querySelector("#phDel").onclick = () => { if (tool.sel) { P.unwire(tool.sel); act("unwire", tool.sel); tool.sel = null; draw(); } };
  bar.querySelector("#phCancel").onclick = () => { tool.first = null; tool.sel = null; hint.textContent = "点一个接线柱，再点另一个，就接上一根线"; draw(); };
  const pos = {}, WCOL = ["#c0392b", "#2c3e50", "#d4ac0d", "#16a085", "#8e44ad", "#2980b9", "#d35400"];
  for (const m of P.mods) {
    const T = TYPES[m.type], w = m.w || T.w || 120, h = m.h || T.h || 100; m.box = { x: m.x, y: m.y, w, h };
    T.terms.forEach((k, i) => { pos[m.id + "." + k] = [m.x + (w / (T.terms.length + 1)) * (i + 1), m.y + h - 13]; });
  }
  function ctl(g, x, y, text, on, f, cls) {
    const b = sv("g", { class: "pw-btn" + (cls ? " " + cls : "") }); b.appendChild(sv("rect", { x, y, width: Math.max(18, text.length * 8.5 + 8), height: 15, rx: 3, fill: on ? "#f2c94c" : "#e3e7ea", stroke: "#7a8590" }));
    txt(b, x + 4, y + 11, text, 9.5, "#222"); b.addEventListener("click", (e) => { e.stopPropagation(); f(); P.res = null; draw(); }); g.appendChild(b);
    return b;
  }
  function scale(g, cx, cy, r, lo, hi, val, major, label) {       // a moving-coil dial: arc, ticks, numbers, pointer
    const ang = (v) => Math.PI * (1.15 - 1.3 * (v - lo) / (hi - lo));
    g.appendChild(sv("path", { d: `M${cx + r * Math.cos(ang(lo))} ${cy - r * Math.sin(ang(lo))} A ${r} ${r} 0 0 1 ${cx + r * Math.cos(ang(hi))} ${cy - r * Math.sin(ang(hi))}`, fill: "none", stroke: "#333", "stroke-width": 1 }));
    const step = (hi - lo) / 50;
    for (let k = 0; k <= 50; k++) { const v = lo + k * step, a = ang(v), big = Math.abs(v / major - Math.round(v / major)) < 1e-6, l = big ? 8 : 4; g.appendChild(sv("line", { x1: cx + r * Math.cos(a), y1: cy - r * Math.sin(a), x2: cx + (r - l) * Math.cos(a), y2: cy - (r - l) * Math.sin(a), stroke: "#333", "stroke-width": big ? 1.2 : 0.7 })); if (big) txt(g, cx + (r - 16) * Math.cos(a), cy - (r - 16) * Math.sin(a) + 3, String(Math.round(v)), 8, "#333", "middle"); }
    const a = ang(Math.max(lo - (hi - lo) * 0.08, Math.min(hi + (hi - lo) * 0.08, val)));
    g.appendChild(sv("line", { x1: cx, y1: cy, x2: cx + (r + 4) * Math.cos(a), y2: cy - (r + 4) * Math.sin(a), stroke: "#b22", "stroke-width": 1.6 }));
    g.appendChild(sv("circle", { cx, cy, r: 3, fill: "#333" }));
    if (label) txt(g, cx, cy + 14, label, 8.5, "#555", "middle");
  }
  function draw() {
    svg.innerHTML = "";
    svg.appendChild(sv("rect", { x: 0, y: 0, width: 1000, height: H, rx: 10, fill: "#5a4632" }));          // a wooden bench top
    for (const m of P.mods) {
      const T = TYPES[m.type], { x, y, w, h } = m.box, s = m.st, g = sv("g", {});
      g.appendChild(sv("rect", { x, y, width: w, height: h, rx: 6, fill: m.type === "pot" || m.type === "rbox" ? "#2f3a33" : "#eef0ea", stroke: "#1f2622" }));
      const dark = m.type === "pot" || m.type === "rbox";
      txt(g, x + 8, y + 14, m.name || T.label, 10.5, dark ? "#f0f0e8" : "#223", "start", 600);
      if (m.type === "ps") {
        ctl(g, x + 8, y + 22, s.on ? "输出 ON" : "输出 OFF", s.on && !s.trip, () => { s.on = !s.on; act("ps", s.on); });
        if (s.trip) ctl(g, x + 86, y + 22, "复位", false, () => { s.trip = false; act("psreset"); });
        g.appendChild(sv("rect", { x: x + 8, y: y + 42, width: 70, height: 22, rx: 3, fill: "#1b2a1b" })); txt(g, x + 74, y + 58, (s.on && !s.trip ? s.v : 0).toFixed(2) + " V", 13, "#7CFC6E", "end");
        [["▲1", 1], ["▲.1", 0.1], ["▼.1", -0.1], ["▼1", -1]].forEach(([t, d], i) => ctl(g, x + 84 + (i % 2) * 38, y + 42 + Math.floor(i / 2) * 17, t, false, () => { s.v = Math.max(0, Math.min(30, Math.round((s.v + d) * 10) / 10)); act("psv", s.v); }));
      }
      if (m.type === "rbox") {
        K.DIALS.forEach((mult, i) => {
          const cx = x + 22 + i * 38;
          g.appendChild(sv("circle", { cx, cy: y + 46, r: 15, fill: "#1a1a1a", stroke: "#888" }));
          txt(g, cx, y + 51, String(s.d[i]), 13, "#fff", "middle", 700);
          txt(g, cx, y + 72, "×" + (mult >= 1 ? mult : "0.1"), 8, "#ddd", "middle");
          ctl(g, cx - 17, y + 20, "▲", false, () => { s.d[i] = (s.d[i] + 1) % 10; act("rbox", m.id, i, s.d[i]); }, "rb-up").setAttribute("data-k", m.id + ":" + i);
          ctl(g, cx + 1, y + 20, "▼", false, () => { s.d[i] = (s.d[i] + 9) % 10; act("rbox", m.id, i, s.d[i]); }, "rb-dn");
        });
        txt(g, x + w - 8, y + 14, rbNominal(s).toFixed(1) + " Ω", 10.5, "#f7dc6f", "end", 700);
      }
      if (m.type === "rheo") {
        g.appendChild(sv("rect", { x: x + 12, y: y + 34, width: w - 24, height: 10, rx: 5, fill: "#8d6e63" }));
        g.appendChild(sv("rect", { x: x + 12 + (w - 24) * s.pos - 5, y: y + 28, width: 10, height: 22, fill: "#455a64" }));
        [["◀◀", -0.1], ["◀", -0.01], ["‹", -0.002], ["›", 0.002], ["▶", 0.01], ["▶▶", 0.1]].forEach(([t, d], i) => ctl(g, x + 10 + i * 30, y + 54, t, false, () => { s.pos = Math.max(0, Math.min(1, Math.round((s.pos + d) * 1000) / 1000)); act("rheo", m.id, s.pos); }));
        txt(g, x + 8, y + 26, `全长 ${s.r} Ω · A–C ${(s.r * s.pos).toFixed(1)} Ω`, 9, "#444");
      }
      if (m.type === "meter") {
        scale(g, x + w / 2, y + 86, 56, 0, 100, s.th, 10, s.burnt ? "已烧坏" : "µA");
        if (s.burnt || s.bent) ctl(g, x + w - 56, y + 4 + 14, "换表头", false, () => { P.replace(m.id); act("replace", m.id); });
      }
      if (m.type === "galv") {
        scale(g, x + w / 2, y + 86, 56, -30, 30, s.th, 10, "");
        ctl(g, x + 8, y + 104, s.key ? "电计 按下" : "电计", s.key, () => { s.key = !s.key; act("gkey", s.key); }, "g-key");
        ctl(g, x + 96, y + 104, s.short ? "短路 按下" : "短路", s.short, () => { s.short = !s.short; act("gshort", s.short); }, "g-short");
        if (s.bent) ctl(g, x + w - 56, y + 18, "换一只", false, () => { P.replace(m.id); act("replace", m.id); });
      }
      if (m.type === "dvm") {
        const d = P.dvm(m); g.appendChild(sv("rect", { x: x + 8, y: y + 22, width: w - 16, height: 28, rx: 3, fill: "#b8c9a3" }));
        txt(g, x + w - 14, y + 43, d.text, 16, "#1d2a17", "end", 700);
        ctl(g, x + 8, y + 56, "V 档", s.mode === "V", () => { s.mode = "V"; act("dvm", "V"); }); ctl(g, x + 56, y + 56, "mA 档", s.mode === "mA", () => { s.mode = "mA"; act("dvm", "mA"); });
      }
      if (m.type === "pot") {
        const lab = (t, xx, yy) => txt(g, xx, yy, t, 8.5, "#ddd", "middle");
        [["c", "粗", 10], ["m", "中", 10], ["f", "细", 20]].forEach(([k, n, mx], i) => {
          const cx = x + 26 + i * 40; g.appendChild(sv("circle", { cx, cy: y + 44, r: 12, fill: "#111", stroke: "#888" })); txt(g, cx, y + 48, String(s[k]), 10, "#fff", "middle"); lab("Rp " + n, cx, y + 66);
          ctl(g, cx - 16, y + 20, "▲", false, () => { s[k] = Math.min(mx, s[k] + 1); act("pot", k, s[k]); }, "pt-" + k + "-up"); ctl(g, cx, y + 20, "▼", false, () => { s[k] = Math.max(0, s[k] - 1); act("pot", k, s[k]); }, "pt-" + k + "-dn");
        });
        [["d1", "×0.1 V", 15], ["d2", "×0.01 V", 10], ["d3", "×0.0001 V", 105]].forEach(([k, n, mx], i) => {
          const cx = x + 160 + i * 52; g.appendChild(sv("circle", { cx, cy: y + 44, r: 13, fill: "#111", stroke: "#c9a227" })); txt(g, cx, y + 48, String(s[k]), 10, "#fff", "middle"); lab(n, cx, y + 66);
          const st = k === "d3" ? 10 : 1;
          ctl(g, cx - 18, y + 20, "▲", false, () => { s[k] = Math.min(mx, s[k] + 1); act("pot", k, s[k]); }); ctl(g, cx + 2, y + 20, "▼", false, () => { s[k] = Math.max(0, s[k] - 1); act("pot", k, s[k]); });
          if (st > 1) { ctl(g, cx - 18, y + 72, "+10", false, () => { s[k] = Math.min(mx, s[k] + 10); act("pot", k, s[k]); }); ctl(g, cx + 8, y + 72, "−10", false, () => { s[k] = Math.max(0, s[k] - 10); act("pot", k, s[k]); }); }
        });
        ctl(g, x + 8, y + 76, "K1 ×" + s.k1, s.k1 === 10, () => { s.k1 = s.k1 === 1 ? 10 : 1; act("pot", "k1", s.k1); });
        ctl(g, x + 60, y + 76, "K2 " + { off: "断", std: "标准", x: "未知" }[s.k2], s.k2 !== "off", () => { s.k2 = { off: "std", std: "x", x: "off" }[s.k2]; act("pot", "k2", s.k2); }, "pt-k2");
        ctl(g, x + 8, y + 96, "G 粗", s.g === "coarse", () => { s.g = s.g === "coarse" ? "off" : "coarse"; act("pot", "g", s.g); }, "pt-gc");
        ctl(g, x + 52, y + 96, "G 细", s.g === "fine", () => { s.g = s.g === "fine" ? "off" : "fine"; act("pot", "g", s.g); }, "pt-gf");
        txt(g, x + w - 8, y + 14, `读数 ${P.potReading(m).toFixed(4)} V  ·  E_N = ${K.POT.ES.toFixed(5)} V`, 9.5, "#f7dc6f", "end");
      }
      if (m.type === "sw") ctl(g, x + 8, y + 24, s.on ? "合上" : "断开", s.on, () => { s.on = !s.on; act("sw", m.id, s.on); });
      if (m.type === "rev") [[1, "正向"], [0, "断"], [-1, "反向"]].forEach(([v, t], i) => ctl(g, x + 8 + i * 42, y + 24, t, s.s === v, () => { s.s = v; act("rev", m.id, v); }));
      if (m.type === "rx") txt(g, x + 8, y + 36, m.label || `标称 ${m.r} Ω`, 9.5, "#444");
      if (m.type === "therm") {
        txt(g, x + 8, y + 36, `恒温槽设定 ${s.set} °C · 实际 ${s.T.toFixed(1)} °C`, 9.5, "#444");
        ctl(g, x + 8, y + 44, "▲5 °C", false, () => { s.set = Math.min(90, s.set + 5); act("bath", s.set); }); ctl(g, x + 60, y + 44, "▼5 °C", false, () => { s.set = Math.max(10, s.set - 5); act("bath", s.set); });
      }
      if (m.type === "paper") {
        const ox = x + 25, oy = y + 20, sc = 1.0, gp = sv("g", { class: "ph-paper", "data-id": m.id });
        if (s.shape === "coax") gp.appendChild(sv("circle", { cx: ox + 100 * sc, cy: oy + 75 * sc, r: K.PAPER.B * sc, fill: "#1f1f1f" }));
        else gp.appendChild(sv("rect", { x: ox, y: oy, width: K.PAPER.W * sc, height: K.PAPER.H * sc, fill: "#1f1f1f" }));
        if (s.shape === "coax") { gp.appendChild(sv("circle", { cx: ox + 100, cy: oy + 75, r: K.PAPER.B, fill: "none", stroke: "#c0c0c0", "stroke-width": 3 })); gp.appendChild(sv("circle", { cx: ox + 100, cy: oy + 75, r: K.PAPER.A, fill: "#c0c0c0" })); }
        if (s.shape === "plates") { gp.appendChild(sv("rect", { x: ox + 38, y: oy + 35, width: 4, height: 80, fill: "#c0c0c0" })); gp.appendChild(sv("rect", { x: ox + 158, y: oy + 35, width: 4, height: 80, fill: "#c0c0c0" })); }
        if (s.shape === "tip") { gp.appendChild(sv("circle", { cx: ox + 60, cy: oy + 75, r: 2.5, fill: "#c0c0c0" })); gp.appendChild(sv("rect", { x: ox + 158, y: oy + 20, width: 4, height: 110, fill: "#c0c0c0" })); }
        for (const p of s.marks) gp.appendChild(sv("circle", { cx: ox + p.x, cy: oy + p.y, r: 1.8, fill: "#ffe066" }));
        if (s.px != null) { gp.appendChild(sv("circle", { cx: ox + s.px, cy: oy + s.py, r: 3.5, fill: "none", stroke: "#ff5252", "stroke-width": 1.5 })); }
        gp.addEventListener("click", (e) => {
          e.stopPropagation(); const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(svg.getScreenCTM().inverse());
          const px = Math.round((q.x - ox) * 5) / 5, py = Math.round((q.y - oy) * 5) / 5;          // the probe placed to 0.2 mm
          if (P.inPaper(s.shape, px, py)) { s.px = px; s.py = py; P.res = null; act("probe", px, py); draw(); }
        });
        g.appendChild(gp);
        if (s.loose) ctl(g, x + w - 64, y + 4 + 14, "拧紧螺钉", false, () => { s.loose = false; act("screw"); }); else txt(g, x + w - 10, y + 28, "螺钉已拧紧", 8.5, "#2e7d32", "end");
        [["coax", "同轴"], ["plates", "平行板"], ["tip", "尖端"]].forEach(([k, t], i) => ctl(g, x + w - 52, y + 60 + i * 20, t, s.shape === k, () => { s.shape = k; s.px = null; s.marks = []; act("shape", k); }));
        if (s.px != null) txt(g, x + 8, y + h - 26, `探针 (${s.px}, ${s.py}) mm`, 8.5, "#333");
      }
      if (m.type === "hallsrc") {
        g.appendChild(sv("rect", { x: x + 8, y: y + 22, width: 110, height: 24, rx: 3, fill: "#1b2a1b" })); txt(g, x + 112, y + 39, `I_s ${(s.is * 1000).toFixed(2)} mA`, 11.5, "#7CFC6E", "end");
        g.appendChild(sv("rect", { x: x + 130, y: y + 22, width: 112, height: 24, rx: 3, fill: "#1b2a1b" })); txt(g, x + 236, y + 39, `I_M ${(s.im * 1000).toFixed(0)} mA`, 11.5, "#7CFC6E", "end");
        [["▲1", 1e-3], ["▲.1", 1e-4], ["▼.1", -1e-4], ["▼1", -1e-3]].forEach(([t, d], i) => ctl(g, x + 8 + i * 28, y + 50, t, false, () => { s.is = Math.max(0, Math.min(0.02, Math.round((s.is + d) * 1e5) / 1e5)); act("is", s.is); }, "hs-is" + i));
        [["▲100", 0.1], ["▲10", 0.01], ["▼10", -0.01], ["▼100", -0.1]].forEach(([t, d], i) => ctl(g, x + 130 + i * 30, y + 50, t, false, () => { s.im = Math.max(0, Math.min(1, Math.round((s.im + d) * 1000) / 1000)); act("im", s.im); }, "hs-im" + i));
        ctl(g, x + 8, y + 72, s.ac ? "I_s 交流 1 kHz（锁相用）" : "I_s 直流", s.ac, () => { s.ac = !s.ac; act("ac", s.ac); });
      }
      if (m.type === "hallmag") {
        g.appendChild(sv("rect", { x: x + 20, y: y + 24, width: w - 40, height: 14, fill: "#6d4c41" })); g.appendChild(sv("rect", { x: x + 20, y: y + 62, width: w - 40, height: 14, fill: "#6d4c41" }));
        const cx = x + w / 2 + s.x * 2.2; g.appendChild(sv("rect", { x: cx - 7, y: y + 44, width: 14, height: 12, fill: s.burnt ? "#333" : "#d4af37", stroke: "#654" }));
        txt(g, x + 8, y + 96, `元件位置 x = ${s.x} mm（气隙中心 0）${s.burnt ? " · 元件已烧断" : ""}`, 9, s.burnt ? "#c00" : "#333");
        [["◀5", -5], ["◀1", -1], ["▶1", 1], ["▶5", 5]].forEach(([t, d], i) => ctl(g, x + 8 + i * 30, y + 102, t, false, () => { s.x = Math.max(-30, Math.min(30, s.x + d)); act("hx", s.x); }));
        txt(g, x + w - 8, y + 14, `铭牌：k = ${(s.kb * 1000).toFixed(1)} mT/A，d = ${K.HALL.D * 1000} mm`, 8.5, "#555", "end");
      }
      if (m.type === "lockin") {
        g.appendChild(sv("rect", { x: x + 8, y: y + 22, width: w - 16, height: 26, rx: 3, fill: "#1a2230" })); txt(g, x + w - 14, y + 41, `X ${(s.x * 1e6).toFixed(2)} µV`, 14, "#8fd3ff", "end", 700);
        [0.1, 1, 3].forEach((tv, i) => ctl(g, x + 8 + i * 48, y + 54, `τ ${tv} s`, s.tau === tv, () => { s.tau = tv; act("tau", tv); }));
      }
      if (m.type === "helm") {
        const cx = x + 90, cy = y + 110, a = s.alpha * Math.PI / 180;
        g.appendChild(sv("circle", { cx, cy, r: 62, fill: "#f7f3e8", stroke: "#888" }));
        for (const [d, t] of [[0, "N"], [90, "E"], [180, "S"], [270, "W"]]) { const r = d * Math.PI / 180; txt(g, cx + 52 * Math.sin(r), cy - 52 * Math.cos(r) + 4, t, 10, "#444", "middle", 700); }
        for (let d = 0; d < 360; d += 10) { const r = d * Math.PI / 180, l = d % 30 ? 4 : 8; g.appendChild(sv("line", { x1: cx + 62 * Math.sin(r), y1: cy - 62 * Math.cos(r), x2: cx + (62 - l) * Math.sin(r), y2: cy - (62 - l) * Math.cos(r), stroke: "#666", "stroke-width": 0.8 })); }
        const ax = Math.sin(a), ay = -Math.cos(a);                      // the coil axis
        g.appendChild(sv("line", { x1: cx - 72 * ax, y1: cy - 72 * ay, x2: cx + 72 * ax, y2: cy + 72 * ay, stroke: "#b87333", "stroke-width": 2, "stroke-dasharray": "5 3" }));
        const th = s.th * Math.PI / 180; g.appendChild(sv("line", { x1: cx - 44 * Math.sin(th), y1: cy + 44 * Math.cos(th), x2: cx + 44 * Math.sin(th), y2: cy - 44 * Math.cos(th), stroke: "#c0392b", "stroke-width": 3 }));
        g.appendChild(sv("circle", { cx, cy, r: 3, fill: "#333" }));
        txt(g, x + 166, y + 36, `线圈轴线 ${s.alpha}°`, 9, "#333"); ctl(g, x + 166, y + 42, "◀1°", false, () => { s.alpha = (s.alpha + 359) % 360; act("alpha", s.alpha); }); ctl(g, x + 206, y + 42, "▶1°", false, () => { s.alpha = (s.alpha + 1) % 360; act("alpha", s.alpha); });
        ctl(g, x + 166, y + 62, "◀10°", false, () => { s.alpha = (s.alpha + 350) % 360; act("alpha", s.alpha); }); ctl(g, x + 210, y + 62, "▶10°", false, () => { s.alpha = (s.alpha + 10) % 360; act("alpha", s.alpha); });
        ctl(g, x + 166, y + 88, "地点：" + K.LOC[s.loc].name, false, () => { s.loc = s.loc === "sh" ? "gv" : "sh"; act("loc", s.loc); });
        ctl(g, x + 166, y + 110, s.phone ? "手机在旁边" : "旁边没铁件", s.phone, () => { s.phone = !s.phone; act("phone", s.phone); });
        txt(g, x + 166, y + 140, `N = ${K.HELM.N} 匝 × 2`, 8.5, "#555"); txt(g, x + 166, y + 152, `R = ${K.HELM.R * 1000} mm`, 8.5, "#555");
      }
      if (m.type === "dip") {
        const cx = x + w / 2, cy = y + 88;
        g.appendChild(sv("path", { d: `M${cx - 60} ${cy} A60 60 0 0 1 ${cx + 60} ${cy}`, fill: "none", stroke: "#888" }));
        g.appendChild(sv("path", { d: `M${cx - 60} ${cy} A60 60 0 0 0 ${cx + 60} ${cy}`, fill: "none", stroke: "#888" }));
        for (let d = -90; d <= 90; d += 10) { const r = d * Math.PI / 180, l = d % 30 ? 4 : 8; g.appendChild(sv("line", { x1: cx + 60 * Math.cos(r), y1: cy + 60 * Math.sin(r), x2: cx + (60 - l) * Math.cos(r), y2: cy + (60 - l) * Math.sin(r), stroke: "#666", "stroke-width": 0.8 })); if (!(d % 30)) txt(g, cx + 72 * Math.cos(r), cy + 72 * Math.sin(r) + 3, String(Math.abs(d)), 7.5, "#555", "middle"); }
        const th = s.th * Math.PI / 180; g.appendChild(sv("line", { x1: cx - 50 * Math.cos(th), y1: cy - 50 * Math.sin(th), x2: cx + 50 * Math.cos(th), y2: cy + 50 * Math.sin(th), stroke: "#1f4f9a", "stroke-width": 3 }));
        txt(g, x + 8, y + h - 20, `竖直框架偏离磁子午面 ${s.beta}°`, 8.5, "#333");
        ctl(g, x + 8, y + h - 14, "◀1°", false, () => { s.beta -= 1; act("beta", s.beta); }); ctl(g, x + 46, y + h - 14, "▶1°", false, () => { s.beta += 1; act("beta", s.beta); }); ctl(g, x + 84, y + h - 14, "◀10°", false, () => { s.beta -= 10; act("beta", s.beta); }); ctl(g, x + 126, y + h - 14, "▶10°", false, () => { s.beta += 10; act("beta", s.beta); });
      }
      if (m.type === "hyst") {
        txt(g, x + 8, y + 32, `样品：${K.HYST.MAT[s.mat].name}`, 9.5, "#333");
        ctl(g, x + 130, y + 22, "换样品", false, () => { s.mat = s.mat === "si" ? "fe" : "si"; s.demag = false; act("mat", s.mat); });
        txt(g, x + 8, y + 52, `励磁 U = ${s.u.toFixed(1)}（峰值电流 ${(s.u / 50 * 1000).toFixed(0)} mA）`, 9.5, "#333");
        ctl(g, x + 8, y + 58, "▼1", false, () => { s.u = Math.max(0, s.u - 1); act("u", s.u); }); ctl(g, x + 40, y + 58, "▼.5", false, () => { s.u = Math.max(0, s.u - 0.5); act("u", s.u); });
        ctl(g, x + 78, y + 58, "▲.5", false, () => { s.u = Math.min(10, s.u + 0.5); act("u", s.u); }); ctl(g, x + 116, y + 58, "▲1", false, () => { s.u = Math.min(10, s.u + 1); act("u", s.u); });
        ctl(g, x + 8, y + 80, s.demag ? "已退磁" : "退磁", s.demag, () => { if (s.u < 9.9) { P.ev("warn", "退磁要先把励磁调到最大，再慢慢降到零"); return; } s.demag = true; P.ev("info", "退磁：励磁从最大缓慢降到零，样品回到原点"); act("demag"); });
        ctl(g, x + 80, y + 80, `积分电容 ${s.c >= 1e-6 ? s.c * 1e6 + " µF" : s.c * 1e9 + " nF"}`, false, () => { s.c = s.c >= 1e-6 ? 0.1e-6 : 10e-6; act("c", s.c); });
      }
      if (m.type === "nmr") {
        g.appendChild(sv("rect", { x: x + 8, y: y + 20, width: 112, height: 22, rx: 3, fill: "#1b2a1b" })); txt(g, x + 114, y + 36, `${s.f.toFixed(3)} MHz`, 12, "#7CFC6E", "end", 700);
        [["▲.1", 0.1], ["▼.1", -0.1], ["▲1k", 0.001], ["▼1k", -0.001]].forEach(([t, d], i) => ctl(g, x + 126 + i * 36, y + 24, t, false, () => { s.f = Math.round((s.f + d) * 1000) / 1000; act("nf", s.f); }, "nm-f" + i));
        txt(g, x + 8, y + 60, `扫场幅度 ${s.amp}`, 9.5, "#333"); ctl(g, x + 80, y + 50, "▼", false, () => { s.amp = Math.max(1, s.amp - 1); act("amp", s.amp); }); ctl(g, x + 100, y + 50, "▲", false, () => { s.amp = Math.min(10, s.amp + 1); act("amp", s.amp); });
        txt(g, x + 130, y + 60, `射频幅度 ${s.rf}`, 9.5, "#333"); ctl(g, x + 200, y + 50, "▼", false, () => { s.rf = Math.max(1, s.rf - 1); act("rf", s.rf); }); ctl(g, x + 220, y + 50, "▲", false, () => { s.rf = Math.min(10, s.rf + 1); act("rf", s.rf); });
        [["cu", "水 + CuSO₄"], ["pure", "纯水"], ["f", "聚四氟乙烯（¹⁹F）"]].forEach(([k, t], i) => ctl(g, x + 8 + i * 84, y + 74, t, s.sample === k, () => { s.sample = k; act("sample", k); }));
      }
      if (m.type === "scope") {
        const sx = x + 10, sy = y + 22, W = 200, Hh = 160, gx = W / 10, gy = Hh / 8;
        g.appendChild(sv("rect", { x: sx, y: sy, width: W, height: Hh, fill: "#0b1a12", stroke: "#444" }));
        for (let i = 1; i < 10; i++) g.appendChild(sv("line", { x1: sx + i * gx, y1: sy, x2: sx + i * gx, y2: sy + Hh, stroke: i === 5 ? "#2d5a44" : "#173326", "stroke-width": 0.7 }));
        for (let j = 1; j < 8; j++) g.appendChild(sv("line", { x1: sx, y1: sy + j * gy, x2: sx + W, y2: sy + j * gy, stroke: j === 4 ? "#2d5a44" : "#173326", "stroke-width": 0.7 }));
        const X = P.scopeIn(m, "X"), Y = P.scopeIn(m, "Y"), clampx = (v) => Math.max(sx, Math.min(sx + W, v)), clampy = (v) => Math.max(sy, Math.min(sy + Hh, v));
        if (s.mode === "xy" && X && Y) { let d = ""; X.forEach((v, i) => { d += (i ? "L" : "M") + clampx(sx + W / 2 + v / s.vx * gx).toFixed(1) + " " + clampy(sy + Hh / 2 - Y[i] / s.vy * gy).toFixed(1); }); g.appendChild(sv("path", { d: d + "Z", fill: "none", stroke: "#7CFC6E", "stroke-width": 1.2 })); }
        if (s.mode === "yt") for (const [arr, col, vd] of [[X, "#f4d03f", s.vx], [Y, "#7CFC6E", s.vy]]) if (arr) { let d = ""; arr.forEach((v, i) => { d += (i ? "L" : "M") + (sx + i / arr.length * W).toFixed(1) + " " + clampy(sy + Hh / 2 - v / vd * gy).toFixed(1); }); g.appendChild(sv("path", { d, fill: "none", stroke: col, "stroke-width": 1.2 })); }
        if (s.mode === "xy") { const px = sx + W / 2 + s.cx * gx, py = sy + Hh / 2 - s.cy * gy; g.appendChild(sv("line", { x1: px, y1: sy, x2: px, y2: sy + Hh, stroke: "#ff5252", "stroke-width": 0.8 })); g.appendChild(sv("line", { x1: sx, y1: py, x2: sx + W, y2: py, stroke: "#ff5252", "stroke-width": 0.8 })); }
        const bx = x + 218, VD = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2], vfmt = (v) => (v < 1 ? v * 1000 + " mV" : v + " V");
        ctl(g, bx, y + 22, s.mode === "xy" ? "X–Y" : "Y–T", true, () => { s.mode = s.mode === "xy" ? "yt" : "xy"; act("smode", s.mode); });
        txt(g, bx, y + 52, (s.mode === "xy" ? "X " : "CH1 ") + vfmt(s.vx) + "/格", 8.5, "#333");
        ctl(g, bx, y + 56, "−", false, () => { s.vx = VD[Math.max(0, VD.indexOf(s.vx) - 1)]; act("vx", s.vx); }); ctl(g, bx + 22, y + 56, "+", false, () => { s.vx = VD[Math.min(VD.length - 1, VD.indexOf(s.vx) + 1)]; act("vx", s.vx); });
        txt(g, bx, y + 86, (s.mode === "xy" ? "Y " : "CH2 ") + vfmt(s.vy) + "/格", 8.5, "#333");
        ctl(g, bx, y + 90, "−", false, () => { s.vy = VD[Math.max(0, VD.indexOf(s.vy) - 1)]; act("vy", s.vy); }); ctl(g, bx + 22, y + 90, "+", false, () => { s.vy = VD[Math.min(VD.length - 1, VD.indexOf(s.vy) + 1)]; act("vy", s.vy); });
        if (s.mode === "xy") {
          txt(g, bx, y + 122, "光标", 8.5, "#333");
          [["◀", -0.1, 0], ["▶", 0.1, 0], ["▲", 0, 0.1], ["▼", 0, -0.1], ["‹", -0.02, 0], ["›", 0.02, 0], ["˄", 0, 0.02], ["˅", 0, -0.02]].forEach(([t, dx, dy], i) => ctl(g, bx + (i % 4) * 22, y + 126 + Math.floor(i / 4) * 18, t, false, () => { s.cx = Math.round((s.cx + dx) * 100) / 100; s.cy = Math.round((s.cy + dy) * 100) / 100; act("cur", s.cx, s.cy); }));
          txt(g, x + 10, y + h - 24, `光标 X = ${(s.cx * s.vx * 1000).toFixed(1)} mV，Y = ${(s.cy * s.vy * 1000).toFixed(2)} mV`, 9, "#333");
        } else txt(g, x + 10, y + h - 24, "Y–T：横轴一个扫场周期 20 ms", 9, "#333");
      }
      for (const k of T.terms) {
        const [tx, ty] = pos[m.id + "." + k], tid = m.id + "." + k;
        g.appendChild(sv("circle", { cx: tx, cy: ty, r: 6.5, fill: /\+|^V$|^A$/.test(k) ? "#c0392b" : /-|COM|^B$/.test(k) ? "#222" : "#b9a26a", stroke: tool.first === tid ? "#ff9f1a" : "#111", "stroke-width": tool.first === tid ? 3 : 1, class: "pw-term", "data-t": tid }));
        txt(g, tx, ty + 17, k === "99999.9" ? "Σ" : k, 8.5, dark ? "#eee" : "#333", "middle");
      }
      svg.appendChild(g);
    }
    P.wires.forEach((wv, i) => {
      const [x1, y1] = pos[wv.a], [x2, y2] = pos[wv.b], sag = 26 + 9 * (i % 5);
      svg.appendChild(sv("path", { d: `M${x1} ${y1} C${x1} ${y1 + sag} ${x2} ${y2 + sag} ${x2} ${y2}`, fill: "none", stroke: tool.sel === wv.id ? "#ff9f1a" : WCOL[i % WCOL.length], "stroke-width": 2.8, "stroke-linecap": "round", class: "pw-wire", "data-id": wv.id }));
    });
  }
  svg.addEventListener("click", (e) => {
    const t = e.target.closest(".pw-term"), w = e.target.closest(".pw-wire");
    if (t) {
      const id = t.dataset.t;
      try {
        if (!tool.first) tool.first = id; else { P.wire(tool.first, id); act("wire", tool.first, id); tool.first = null; }
        hint.textContent = "点一个接线柱，再点另一个，就接上一根线"; hint.classList.remove("bad");
      } catch (err) { hint.textContent = err.message; hint.classList.add("bad"); tool.first = null; }
      return draw();
    }
    if (w) { tool.sel = w.dataset.id; hint.textContent = "选中了一根导线：按“拆掉选中的导线”"; draw(); }
  });
  o.draw = draw;
  B.snap = () => {
    const inst = {}, auto = {};
    for (const m of P.ofType("meter")) inst["ph.m"] = { v: m.st.th, tol: 0.25, how: "按指针停的位置（读到最小分度的 1/5）" };
    for (const m of P.ofType("galv")) inst["ph.g"] = { v: m.st.th, tol: 0.25, how: "按指针停的位置" };
    for (const m of P.ofType("dvm")) { const d = P.dvm(m); if (d.text !== "OL") inst["ph.dvm"] = { v: d.v, tol: d.tol, how: "按万用表的准确度" }; }
    for (const m of P.ofType("pot")) { inst["ph.pot"] = { v: P.potReading(m), tol: 2e-5 * m.st.k1, how: "电位差计测量盘读数" }; auto["ph.pot"] = P.potReading(m).toFixed(4) + " V"; }
    for (const m of P.ofType("rbox")) { inst["ph.rb." + m.id] = { v: rbNominal(m.st), tol: 0.01, how: "电阻箱示值" }; auto["ph.rb." + m.id] = rbNominal(m.st).toFixed(1) + " Ω"; }
    for (const m of P.ofType("therm")) auto["ph.T"] = m.st.T.toFixed(1) + " °C";
    for (const m of P.ofType("lockin")) inst["ph.li"] = { v: m.st.x, tol: 0.01e-6, how: "锁相放大器显示" };
    for (const m of P.ofType("hallsrc")) { auto["ph.is"] = (m.st.is * 1000).toFixed(2) + " mA"; auto["ph.im"] = (m.st.im * 1000).toFixed(0) + " mA"; }
    for (const m of P.ofType("hallmag")) auto["ph.x"] = m.st.x + " mm";
    for (const m of P.ofType("helm")) { inst["ph.cmp"] = { v: m.st.th, tol: 0.6, how: "罗盘刻度（读到 1°）" }; auto["ph.loc"] = K.LOC[m.st.loc].name; }
    for (const m of P.ofType("dip")) inst["ph.dip"] = { v: m.st.th, tol: 0.6, how: "磁倾针刻度（读到 1°）" };
    for (const m of P.ofType("scope")) { inst["ph.sx"] = { v: m.st.cx * m.st.vx, tol: 1e-9 + Math.abs(m.st.cx * m.st.vx) * 1e-6, how: "光标读数" }; inst["ph.sy"] = { v: m.st.cy * m.st.vy, tol: 1e-9 + Math.abs(m.st.cy * m.st.vy) * 1e-6, how: "光标读数" }; }
    for (const m of P.ofType("hyst")) auto["ph.u"] = `${K.HYST.MAT[m.st.mat].name} · U ${m.st.u.toFixed(1)}`;
    for (const m of P.ofType("nmr")) { inst["ph.nf"] = { v: m.st.f, tol: 1e-7, how: "频率计显示" }; auto["ph.smp"] = { cu: "水 + CuSO₄", pure: "纯水", f: "聚四氟乙烯" }[m.st.sample]; }
    for (const m of P.ofType("paper")) if (m.st.px != null) { inst["ph.x"] = { v: m.st.px, tol: 0.01 }; inst["ph.y"] = { v: m.st.py, tol: 0.01 }; auto["ph.xy"] = `(${m.st.px}, ${m.st.py}) mm`; }
    return { inst, auto };
  };
  draw();
  return o;
}
const PLUGIN = {
  mount(o) { if (!o.INST.includes("phys")) return; this.o = mount(o); },
  frame(dt) { const o = this.o; if (!o) return; o.P.step(Math.min(dt, 0.1)); o.draw(); },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQPHYS = { K, TYPES, PhysBench, make: (B, mods) => new PhysBench(B, mods), rbNominal, rbLimit, gauss, PLUGIN };
if (typeof module !== "undefined" && module.exports) module.exports = root.WQPHYS;
})(typeof window !== "undefined" ? window : globalThis);
