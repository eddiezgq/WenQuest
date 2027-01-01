// WenQuest electronics bench (第 213 轮，虚拟实验室样板三): breadboard, function generator, two-channel digital oscilloscope and
// digital multimeter. The circuit is whatever the student wired: the breadboard's connectivity gives the netlist, a complex
// modified-nodal-analysis solve gives the sinusoidal steady state (each harmonic of the generator's waveform on its own),
// and the instruments turn node voltages into what their screens show. The oscilloscope and the multimeter use the digital
// factory's instrument model (factory/digital/web/src/lib/sensors.json: 8 bits, 50 MHz, 0.02 div noise; 4½ digits).
//
// The oscilloscope's and the generator's grounds are both earth: a probe's ground clip on a node that is not ground shorts
// that node to earth, as on a real bench. Component values, inductor DC resistance and noise are example values (示例值).
//
//   const B = new WQBENCH.Bench({ seed })      B.place(...), B.wire(a, b), B.clip(term, hole), B.solve(f), B.scope.acquire(), ...
(function (root) {
"use strict";

// ---------------------------------------------------------------- instruments (the digital factory's parameters)
const SCOPE = { bw_hz: 5e7, bits: 8, points: 2000, noise_div: 0.02, divs_x: 10, divs_y: 8, gain_pct: 2 };
const DMM = { counts: 20000, ranges_v: [0.2, 2, 20, 200], dcv_pct: 0.05, dcv_dig: 2, acv_pct: 0.8, acv_dig: 5, noise_dig: 0.6, ranges_ohm: [200, 2e3, 2e4, 2e5, 2e6] };
const GEN = { rs: 50, maxF: 2e7, maxVpp: 20 };
const VDIVS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
const TDIVS = [1e-7, 2e-7, 5e-7, 1e-6, 2e-6, 5e-6, 1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 1e-2, 2e-2, 5e-2, 0.1, 0.2, 0.5, 1];

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gaussFrom(r) {
  let spare = null;
  return () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u = 0; while (u <= 1e-12) u = r();
    const v = r(), m = Math.sqrt(-2 * Math.log(u));
    spare = m * Math.sin(2 * Math.PI * v);
    return m * Math.cos(2 * Math.PI * v);
  };
}

// ---------------------------------------------------------------- complex numbers
const C = (re, im = 0) => ({ re, im });
const cadd = (a, b) => C(a.re + b.re, a.im + b.im);
const csub = (a, b) => C(a.re - b.re, a.im - b.im);
const cmul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const cdiv = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const cabs = (a) => Math.hypot(a.re, a.im);
const carg = (a) => Math.atan2(a.im, a.re);

function csolve(A, b) {                       // Gaussian elimination with partial pivoting, complex
  const n = b.length;
  for (let k = 0; k < n; k++) {
    let p = k, best = cabs(A[k][k]);
    for (let i = k + 1; i < n; i++) { const v = cabs(A[i][k]); if (v > best) { best = v; p = i; } }
    if (best < 1e-300) return null;
    if (p !== k) { [A[k], A[p]] = [A[p], A[k]]; [b[k], b[p]] = [b[p], b[k]]; }
    for (let i = k + 1; i < n; i++) {
      const f = cdiv(A[i][k], A[k][k]);
      if (f.re === 0 && f.im === 0) continue;
      for (let j = k; j < n; j++) A[i][j] = csub(A[i][j], cmul(f, A[k][j]));
      b[i] = csub(b[i], cmul(f, b[k]));
    }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let j = i + 1; j < n; j++) s = csub(s, cmul(A[i][j], x[j]));
    x[i] = cdiv(s, A[i][i]);
  }
  return x;
}

// ---------------------------------------------------------------- breadboard
// Half-size board: columns 1–30; rows a–e of a column are one strip ("T<col>"), rows f–j another ("B<col>"); four rails
// along the long edges: top − / +, bottom + / − ("RTN", "RTP", "RBP", "RBN"), holes named "TN3", "TP3", "BP3", "BN3".
const COLS = 30, ROWS = "abcdefghij";
function holeNode(h) {
  const m = /^([a-j])(\d{1,2})$/.exec(h);
  if (m) { const c = +m[2]; if (c < 1 || c > COLS) return null; return ("abcde".includes(m[1]) ? "T" : "B") + c; }
  const r = /^(TN|TP|BP|BN)(\d{1,2})$/.exec(h);
  if (r && +r[2] >= 1 && +r[2] <= COLS) return "R" + r[1];
  return null;
}
function allHoles() {
  const out = [];
  for (const r of ROWS) for (let c = 1; c <= COLS; c++) out.push(r + c);
  for (const r of ["TN", "TP", "BP", "BN"]) for (let c = 1; c <= COLS; c++) out.push(r + c);
  return out;
}

const PARTS = {                                // the parts box (nominal values; tolerance → each student's real value)
  R10: { kind: "R", nom: 10, tol: 0.01, label: "10 Ω" }, R47: { kind: "R", nom: 47, tol: 0.01, label: "47 Ω" },
  R100: { kind: "R", nom: 100, tol: 0.01, label: "100 Ω" }, R1k: { kind: "R", nom: 1000, tol: 0.01, label: "1 kΩ" },
  L10m: { kind: "L", nom: 10e-3, tol: 0.10, dcr: 28, label: "10 mH" }, L33m: { kind: "L", nom: 33e-3, tol: 0.10, dcr: 62, label: "33 mH" },
  C10n: { kind: "C", nom: 10e-9, tol: 0.05, label: "10 nF" }, C47n: { kind: "C", nom: 47e-9, tol: 0.05, label: "47 nF" },
  C100n: { kind: "C", nom: 100e-9, tol: 0.05, label: "100 nF" }, C1u: { kind: "C", nom: 1e-6, tol: 0.05, label: "1 µF" },
  // 第 214 轮：E1 / E2 的元件（数值为示例值；半导体的离散按常见器件手册的范围取）
  R220: { kind: "R", nom: 220, tol: 0.01, label: "220 Ω" }, R470: { kind: "R", nom: 470, tol: 0.01, label: "470 Ω" },
  R2k2: { kind: "R", nom: 2200, tol: 0.01, label: "2.2 kΩ" }, R4k7: { kind: "R", nom: 4700, tol: 0.01, label: "4.7 kΩ" },
  R10k: { kind: "R", nom: 1e4, tol: 0.01, label: "10 kΩ" }, R22k: { kind: "R", nom: 2.2e4, tol: 0.01, label: "22 kΩ" },
  R47k: { kind: "R", nom: 4.7e4, tol: 0.01, label: "47 kΩ" }, R100k: { kind: "R", nom: 1e5, tol: 0.01, label: "100 kΩ" },
  R1M: { kind: "R", nom: 1e6, tol: 0.01, label: "1 MΩ" },
  R8W: { kind: "R", nom: 8, tol: 0.02, label: "8 Ω / 10 W 负载", pmax: 10 },
  R1W: { kind: "R", nom: 1, tol: 0.02, label: "1 Ω / 2 W", pmax: 2 },
  R5W: { kind: "R", nom: 5, tol: 0.02, label: "5 Ω / 10 W 负载", pmax: 10 },
  POT10k: { kind: "POT", nom: 1e4, tol: 0.1, label: "10 kΩ 电位器", pins: 3 },
  POT1k: { kind: "POT", nom: 1e3, tol: 0.1, label: "1 kΩ 电位器", pins: 3 },
  POT100: { kind: "POT", nom: 100, tol: 0.1, label: "100 Ω 调零电位器", pins: 3 },
  SW: { kind: "SW", nom: 1e-3, tol: 0, label: "拨动开关" },
  C1n: { kind: "C", nom: 1e-9, tol: 0.05, label: "1 nF" }, C10u: { kind: "C", nom: 10e-6, tol: 0.2, label: "10 µF/25 V 电解", polar: true, vmax: 25 },
  C100u: { kind: "C", nom: 100e-6, tol: 0.2, label: "100 µF/25 V 电解", polar: true, vmax: 25 },
  C470u: { kind: "C", nom: 470e-6, tol: 0.2, label: "470 µF/25 V 电解", polar: true, vmax: 25 },
  C2200u: { kind: "C", nom: 2200e-6, tol: 0.2, label: "2200 µF/25 V 电解", polar: true, vmax: 25 },
  D4007: { kind: "D", nom: 7e-9, tol: 0.3, n: 1.9, label: "1N4007 整流管", imax: 1 },
  D4148: { kind: "D", nom: 2.5e-9, tol: 0.3, n: 1.75, label: "1N4148 开关管", imax: 0.3 },
  DZ5V1: { kind: "D", nom: 2.5e-9, tol: 0.3, n: 1.75, vz: 5.1, label: "5.1 V 稳压管", imax: 0.1 },
  LEDR: { kind: "D", nom: 7.6e-18, tol: 0.3, n: 2, label: "红色 LED", imax: 0.03, led: true },
  Q9013: { kind: "Q", pol: 1, nom: 200, tol: 0.4, is: 1e-14, label: "9013 NPN", pinout: "EBC", pmax: 0.625 },
  Q9012: { kind: "Q", pol: -1, nom: 200, tol: 0.4, is: 1e-14, label: "9012 PNP", pinout: "EBC", pmax: 0.625 },
  TIP41: { kind: "Q", pol: 1, nom: 60, tol: 0.3, is: 1e-12, label: "TIP41C NPN 功率管", pinout: "BCE", pmax: 2, power: true },
  TIP42: { kind: "Q", pol: -1, nom: 60, tol: 0.3, is: 1e-12, label: "TIP42C PNP 功率管", pinout: "BCE", pmax: 2, power: true },
  U741: { kind: "U", nom: 2e5, tol: 0.5, label: "μA741 运放", pins: 8 },
  U7805: { kind: "REG", nom: 5, tol: 0.02, label: "7805 稳压器", pinout: "IGO", drop: 2, iref: 5e-3 },
  U317: { kind: "REG", nom: 1.25, tol: 0.02, label: "LM317 可调稳压器", pinout: "AOI", drop: 1.8, iref: 5e-5 },
  // 第 215 轮：J5 的元件。实际值另用一个随机序列取（rng2），E1 / E2 已有元件的实际值和电感直流电阻不变
  R330: { kind: "R", nom: 330, tol: 0.01, label: "330 Ω", rng2: true }, R3k3: { kind: "R", nom: 3300, tol: 0.01, label: "3.3 kΩ", rng2: true },
  POT100k: { kind: "POT", nom: 1e5, tol: 0.1, label: "100 kΩ 电位器", pins: 3, rng2: true },
  // 称重传感器（全桥应变片，350 Ω，额定 5 kg 时 2 mV/V，灵敏度散布 ±10%，示例值）：1 E+、2 E−、3 S+、4 S−
  LC5: { kind: "LC", nom: 2e-3, tol: 0.1, label: "5 kg 称重传感器", pins: 4, r0: 350, cap: 5, rng2: true },
  // 第 217 轮：待测信号源（正弦，约 1.5 kHz、1 Vpk、内阻 600 Ω；频率散布 ±8%，示例值）。a = 输出，b = 地
  OSC: { kind: "OSC", nom: 1500, tol: 0.08, amp: 1, rs: 600, label: "待测信号源（约 1.5 kHz）", rng2: true },
};
const NONLINEAR = new Set(["D", "Q", "U", "REG"]);
// pins of a part, in order: 2-pin parts (a, b) — a diode's a is the anode; 3-pin parts in three neighbouring columns of
// one row; the op-amp straddles the centre gap with pin 1 at row f (pins 1–4 on f, 5–8 on e back the other way)
function pinHoles(type, h) {
  const P = PARTS[type], n = P.pins || (P.kind === "Q" || P.kind === "REG" ? 3 : 2);
  const m = /^([a-j])(\d{1,2})$/.exec(h || "");
  if (n === 2) return null;
  if (!m) throw new Error("多脚元件要插在面包板中间区域的孔里");
  const c = +m[2];
  if (n === 3) { if (c + 2 > COLS) throw new Error("右边放不下三只脚"); return [0, 1, 2].map((k) => m[1] + (c + k)); }
  if (P.kind === "LC") { if (c + 3 > COLS) throw new Error("右边放不下四根线"); return [0, 1, 2, 3].map((k) => m[1] + (c + k)); }
  // a DIP (the op-amp, 第 215 轮 the 74LS chips): pins 1 … n/2 along row f, the rest back along row e
  const h2 = n / 2;
  if (m[1] !== "f") throw new Error(P.kind === "U" ? "运放要骑在中间的槽上：1 脚插在 f 行（缺口朝左）" : "芯片要骑在中间的槽上：1 脚插在 f 行（缺口朝左）");
  if (c + h2 - 1 > COLS) throw new Error("右边放不下");
  const ks = [...Array(h2).keys()];
  return ks.map((k) => "f" + (c + k)).concat(ks.reverse().map((k) => "e" + (c + k)));
}
// earth-referenced terminals: the generator's black clip and the scope's ground clips are earth; the meter floats
const TERMS = {
  genOut: "信号源输出（红夹）", genGnd: "信号源地（黑夹）",
  ch1: "CH1 探头勾", ch1g: "CH1 地夹", ch2: "CH2 探头勾", ch2g: "CH2 地夹",
  dmmV: "万用表 红表笔", dmmCom: "万用表 COM（黑表笔）",
  ps1p: "电源 CH1 +", ps1n: "电源 CH1 −", ps2p: "电源 CH2 +", ps2n: "电源 CH2 −", psG: "电源 GND（大地）",
  acA: "交流 12 V 输出 A", acB: "交流 12 V 输出 B",
};
const EARTH = new Set(["genGnd", "ch1g", "ch2g", "psG"]);
class Bench {
  constructor(opt = {}) {
    this.seed = (opt.seed >>> 0) || 1;
    const r = mulberry32(this.seed ^ 0x5bd1e995);
    this.real = {};                           // each part type's real value in this student's box
    for (const [k, p] of Object.entries(PARTS)) if (!p.rng2) this.real[k] = p.nom * (1 + p.tol * (2 * r() - 1)) ;
    this.dcr = {}; for (const [k, p] of Object.entries(PARTS)) if (p.dcr) this.dcr[k] = p.dcr * (0.9 + 0.2 * r());
    const r2 = mulberry32(this.seed ^ 0x27d4eb2f);
    for (const [k, p] of Object.entries(PARTS)) if (p.rng2) this.real[k] = p.nom * (1 + p.tol * (2 * r2() - 1));
    this.parts = [];                          // {id, type, a, b}
    this.wires = [];                          // {id, a, b}
    this.clips = {};                          // term → hole
    this.faults = { openPart: null, loose: null, probe2: null };
    this.nextId = 1;
    this.gen = { on: false, wave: "sine", freq: 1000, vpp: 2, offset: 0, overload: false };
    this.scope = new Scope(this, mulberry32(this.seed ^ 0x9e3779b1));
    this.dmm = new Meter(this, mulberry32(this.seed ^ 0x85ebca6b));
  }
  // ---- building
  place(type, a, b) {
    if (!PARTS[type]) throw new Error(`没有这种元件 ${type}`);
    const multi = pinHoles(type, a);
    if (multi) {
      if (multi.some((h) => this.used(h))) throw new Error("这个孔已经插了东西");
      const nodes = multi.map(holeNode);
      if (PARTS[type].kind !== "U" && new Set(nodes).size < nodes.length) throw new Error("几只脚插进了同一条连通的孔");
      const p = { id: "P" + this.nextId++, type, pins: multi, a: multi[0], b: multi[multi.length - 1], pos: 0.5, hs: false };
      if (PARTS[type].kind === "LC") { delete p.pos; p.kg = 0; p.over = 0; }
      this.parts.push(p); return p;
    }
    if (!holeNode(a) || !holeNode(b)) throw new Error("插不进：不是面包板上的孔");
    if (a === b || holeNode(a) === holeNode(b)) throw new Error("两只脚插在同一条连通的孔里，元件被短路");
    if (this.used(a) || this.used(b)) throw new Error("这个孔已经插了东西");
    const p = { id: "P" + this.nextId++, type, a, b, pins: [a, b], on: false }; this.parts.push(p); return p;
  }
  wire(a, b) {
    if (!holeNode(a) || !holeNode(b) || a === b) throw new Error("导线两头要插在两个孔里");
    if (this.used(a) || this.used(b)) throw new Error("这个孔已经插了东西");
    const w = { id: "W" + this.nextId++, a, b }; this.wires.push(w); return w;
  }
  clip(term, hole) {
    if (!TERMS[term]) throw new Error(`没有端子 ${term}`);
    if (hole != null && !holeNode(hole)) throw new Error("夹子要夹在面包板的孔（或插进去的线头）上");
    if (hole == null) delete this.clips[term]; else this.clips[term] = hole;
  }
  remove(id) { this.parts = this.parts.filter((p) => p.id !== id); this.wires = this.wires.filter((w) => w.id !== id); }
  used(h) { return this.parts.some((p) => (p.pins || [p.a, p.b]).includes(h)) || this.wires.some((w) => w.a === h || w.b === h); }
  linear() { return this.parts.every((p) => !NONLINEAR.has(PARTS[p.type].kind)); }

  // ---- netlist: union of breadboard strips through wires; earth terminals tie their node to "E"
  nets() {
    const par = {};
    const find = (x) => { if (par[x] === undefined) par[x] = x; while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const uni = (a, b) => { a = find(a); b = find(b); if (a === b) return; if (b === "E") par[a] = b; else par[b] = a; };
    for (const w of this.wires) if (!(this.faults.loose === w.id)) uni(holeNode(w.a), holeNode(w.b));
    for (const [t, h] of Object.entries(this.clips)) if (EARTH.has(t)) uni(holeNode(h), "E");
    return (h) => (h == null ? null : find(holeNode(h)));
  }
  // admittance stamps at angular frequency w (w = 0: DC)
  solve(f) {
    const w = 2 * Math.PI * f;
    const net = this.nets();
    const idx = new Map();
    const id = (n) => { if (n === null || n === "E") return -1; if (!idx.has(n)) idx.set(n, idx.size); return idx.get(n); };
    const els = [];
    const add = (na, nb, y) => els.push([id(na), id(nb), y]);
    const cur = [];
    for (const p of this.parts) {
      const P = PARTS[p.type], v = this.real[p.type];
      if (this.faults.openPart === p.id) continue;
      if (P.kind === "R") add(net(p.a), net(p.b), C(1 / v));
      else if (P.kind === "L") add(net(p.a), net(p.b), cdiv(C(1), C(this.dcr[p.type], w * v)));
      else if (P.kind === "C") add(net(p.a), net(p.b), C(1e-12, w * v));
      else if (P.kind === "POT") { add(net(p.pins[0]), net(p.pins[1]), C(1 / (v * p.pos + 0.5))); add(net(p.pins[1]), net(p.pins[2]), C(1 / (v * (1 - p.pos) + 0.5))); }
      else if (P.kind === "SW" && p.on) add(net(p.a), net(p.b), C(1e3));
    }
    // instrument inputs: scope 1 MΩ ∥ 15 pF (×1) or 10 MΩ ∥ 12 pF (×10) to earth; meter 10 MΩ between its leads
    for (const ch of [1, 2]) {
      const h = this.clips["ch" + ch]; if (!h) continue;
      const x10 = this.scope.probe(ch) === 10;
      add(net(h), "E", C(1 / (x10 ? 1e7 : 1e6), w * (x10 ? 12e-12 : 15e-12)));
    }
    if (this.clips.dmmV && this.clips.dmmCom && this.dmm.mode !== "OHM") add(net(this.clips.dmmV), net(this.clips.dmmCom), C(1e-7));
    // generator: EMF behind 50 Ω, referenced to earth (Norton form); the black clip need not be attached for that
    const go = this.gen.on && this.clips.genOut ? net(this.clips.genOut) : null;
    if (go !== null) add(go, "E", C(1 / GEN.rs));
    for (const n of new Set([...this.parts.flatMap((p) => (p.pins || [p.a, p.b]).map(net)), ...Object.values(this.clips).map((h) => net(h))])) id(n);
    const N = idx.size;
    const A = Array.from({ length: N }, () => Array.from({ length: N }, () => C(0)));
    const b = Array.from({ length: N }, () => C(0));
    for (let i = 0; i < N; i++) A[i][i] = C(1e-12);            // a node touching nothing still has a voltage
    for (const [i, j, y] of els) {
      if (i >= 0) A[i][i] = cadd(A[i][i], y);
      if (j >= 0) A[j][j] = cadd(A[j][j], y);
      if (i >= 0 && j >= 0) { A[i][j] = csub(A[i][j], y); A[j][i] = csub(A[j][i], y); }
    }
    if (go !== null && id(go) >= 0) b[id(go)] = C(1 / GEN.rs);   // unit EMF: results are transfer functions
    const x = N ? csolve(A, b) : [];
    const V = (h) => { const n = net(h); if (n === null) return null; if (n === "E") return C(0); const k = idx.get(n); return k === undefined || !x ? C(0) : x[k]; };
    const vo = go === null ? null : (go === "E" ? C(0) : x[id(go)]);
    return { V, vo, net, iGen: vo ? cabs(csub(C(1), vo)) / GEN.rs : 0 };
  }
  // the generator's waveform as harmonics (amplitude of each relative to the set peak, odd harmonics)
  harmonics() {
    const g = this.gen;
    if (g.wave === "sine") return [[1, 1, 0]];
    const out = [];
    for (let k = 1; k <= 41; k += 2) {
      if (g.wave === "square") out.push([k, 4 / (Math.PI * k), 0]);
      else out.push([k, 8 / (Math.PI * Math.PI * k * k) * ((k - 1) / 2 % 2 ? -1 : 1), 0]);
    }
    return out;
  }
  // node voltage at a hole as a function of time (seconds), with the generator's settings; plus DC offset
  signal(h) {
    if (!h) return null;
    const g = this.gen, amp = g.vpp / 2;
    const comps = [];
    if (g.on) {
      for (const [k, a] of this.harmonics()) {
        const s = this.solve(g.freq * k); const v = s.V(h);
        if (v) comps.push([2 * Math.PI * g.freq * k, amp * a * cabs(v), carg(v)]);
      }
    }
    let dc = 0;
    if (g.on && g.offset) { const s0 = this.solve(0); const v = s0.V(h); dc = v ? g.offset * v.re : 0; }
    return (t) => { let y = dc; for (const [w, A, p] of comps) y += A * Math.cos(w * t + p); return y; };
  }
  // generator status: overloaded when its output is held near zero by a short (most of the EMF across the 50 Ω)
  genStatus() {
    if (!this.gen.on || !this.clips.genOut) return { overload: false };
    const s = this.solve(this.gen.freq);
    const r = cabs(s.vo);
    return { overload: r < 0.05, vout: r * this.gen.vpp, i_ma: s.iGen * this.gen.vpp / 2 * 1000 };
  }
  // what a resistor/inductor/capacitor really is in this student's box (for the teacher's view and the tests)
  truth() { return { real: { ...this.real }, dcr: { ...this.dcr } }; }
}

// ---------------------------------------------------------------- oscilloscope
class Scope {
  constructor(bench, rnd) {
    this.b = bench; this.g = gaussFrom(rnd); this.rnd = rnd;
    this.ch = { 1: { on: true, vdiv: 1, off: 0, set: 10, coup: "DC" }, 2: { on: true, vdiv: 1, off: 0, set: 10, coup: "DC" } };
    this.probes = { 1: 10, 2: 10 };          // the switch on each probe body
    this.tdiv = 2e-4; this.trig = { src: 1, level: 0, slope: "rise", mode: "AUTO" }; this.xy = false; this.run = true;
    this.last = null;
  }
  probe(ch) { return this.b.faults.probe2 && ch === 2 ? this.b.faults.probe2 : this.probes[ch]; }
  // one acquisition: what the screen shows (volts as the scope believes them), and whether it triggered
  acquire() {
    const S = SCOPE, n = S.points, span = this.tdiv * S.divs_x, dt = span / n;
    if (this.single === "done" && this.last) return this.last;   // single sweep: the screen holds the captured trace
    // a real scope waits for its trigger: in AUTO it shows an untriggered sweep only if none came for ~50 ms. On the
    // time-domain path keep running the circuit window after window until a trigger edge turns up (or that time passes)
    const tranMode = this.b.tranNeeded && this.b.tranNeeded();
    let tran = null, fns, t0 = null, waited = 0;
    for (let attempt = 0; attempt < 40; attempt++) {
      tran = tranMode ? this.b.acquireTran(this) : null;
      fns = {};
      for (const c of [1, 2]) {
        const f = tran ? (this.b.clips["ch" + c] ? tran.f[c - 1] : null) : this.b.signal(this.b.clips["ch" + c]);
        const k = this.ch[c].set / this.probe(c);   // displayed = real × (channel setting ÷ probe attenuation)
        fns[c] = f ? ((t) => f(t) * k) : (() => 0);
        if (f && this.ch[c].coup === "AC") {
          const g0 = fns[c]; let m = 0;
          if (tran) { const bb = tran.buf[c - 1]; for (const x of bb) m += x * k; m /= bb.length; }
          else { for (let i = 0; i < 400; i++) m += g0(i / 400 / Math.max(1, this.b.gen.freq)); m /= 400; }
          fns[c] = (t) => g0(t) - m;
        }
      }
      const tr = this.trig, ft = fns[tr.src];
      const lo = tran ? tran.t0 + span / 2 : -span * 2, hi = tran ? tran.t1 - span / 2 : 0;
      const M = 3000, st = (hi - lo) / M;
      let prev = ft(lo);
      for (let i = 1; i <= M; i++) {
        const t = lo + i * st, y = ft(t);
        if (tr.slope === "rise" ? (prev < tr.level && y >= tr.level) : (prev > tr.level && y <= tr.level)) t0 = t;
        prev = y;
      }
      if (t0 !== null || !tran) break;
      if (!(this.b.gen.on && this.b.clips.genOut) && !(this.b.ac && this.b.ac.on) && attempt >= 2) break;   // free-running: no edge is due
      waited += tran.t1 - tran.t0;
      if (waited > 0.05) break;
    }
    const trig = t0 !== null;
    if (!trig && tran) t0 = tran.t1 - span / 2;      // AUTO: the latest screenful, rolling
    else if (!trig) t0 = (this.rnd() - 0.5) * span * 3;    // AUTO: free-running, each sweep starts anywhere — the trace runs
    if (this.single === "armed" && !trig) return this.last || { t0: 0, dt, span, trig: false, waiting: true, ch: { 1: { v: new Float64Array(n), clip: false, connected: false }, 2: { v: new Float64Array(n), clip: false, connected: false } } };
    if (this.single === "armed" && trig) this.single = "done";
    const tStart = t0 - this.tdiv * (S.divs_x / 2);   // trigger point at the screen centre
    const alpha = 1 - Math.exp(-2 * Math.PI * S.bw_hz * dt);
    const out = {};
    for (const c of [1, 2]) {
      const C0 = this.ch[c], f = fns[c], vdiv = C0.vdiv, q = S.divs_y * vdiv / 2 ** S.bits, lim = S.divs_y / 2 * vdiv;
      const v = new Float64Array(n); let clip = false;
      let y = f(tStart - dt * 20);
      for (let i = 0; i < 20; i++) y += (f(tStart - dt * (19 - i)) - y) * alpha;
      for (let i = 0; i < n; i++) {
        y += (f(tStart + i * dt) - y) * alpha;
        let x = y + C0.off + S.noise_div * vdiv * this.g();
        if (x > lim || x < -lim) clip = true;
        x = Math.max(-lim, Math.min(lim, x));
        v[i] = Math.round(x / q) * q - C0.off;
      }
      out[c] = { v, clip, connected: !!this.b.clips["ch" + c] };
    }
    this.last = { t0: tStart, dt, span, trig, ch: out };
    return this.last;
  }
  measure(c) {
    const a = this.last || this.acquire(), ch = a.ch[c], v = ch.v, n = v.length;
    let mn = Infinity, mx = -Infinity, s = 0, s2 = 0;
    for (const x of v) { mn = Math.min(mn, x); mx = Math.max(mx, x); s += x; s2 += x * x; }
    const mean = s / n, mid = (mx + mn) / 2, hy = (mx - mn) * 0.15, ups = [];
    let armed = v[0] < mid - hy;                     // hysteresis: noise riding on a slow edge must not count as more edges
    for (let i = 1; i < n; i++) { if (v[i] < mid - hy) armed = true; else if (armed && v[i] >= mid + hy) { ups.push(i); armed = false; } }
    const freq = ups.length >= 2 ? (ups.length - 1) / ((ups[ups.length - 1] - ups[0]) * a.dt) : null;
    let acs = 0; for (const x of v) acs += (x - mean) ** 2;
    return { vpp: mx - mn, rms: Math.sqrt(s2 / n), acrms: Math.sqrt(acs / n), mean, freq, clip: ch.clip, divs: (mx - mn) / this.ch[c].vdiv };
  }
  // phase of CH2 relative to CH1 at the generator frequency (degrees, + = CH2 leads): one DFT bin over the whole screen,
  // which noise and a few divisions of trace do not upset the way zero crossings do
  phase() {
    const a = this.last || this.acquire(), f = this.b.gen.freq;
    if (!f || !a.ch[1].connected || !a.ch[2].connected) return null;
    const bin = (v) => { let re = 0, im = 0; for (let i = 0; i < v.length; i++) { const t = a.t0 + i * a.dt, w = 2 * Math.PI * f * t; re += v[i] * Math.cos(w); im -= v[i] * Math.sin(w); } return [re, im]; };
    if (a.span * f < 0.9) return null;                       // less than a period on screen
    const [r1, i1] = bin(a.ch[1].v), [r2, i2] = bin(a.ch[2].v);
    if (Math.hypot(r1, i1) < 1e-9 || Math.hypot(r2, i2) < 1e-9) return null;
    let d = (Math.atan2(i2, r2) - Math.atan2(i1, r1)) * 180 / Math.PI; d = ((d + 540) % 360) - 180; return d;
  }
  // the reading a student may claim for a Vpp: the screen's resolution at the V/div in use (2 LSB + 3σ noise + gain 2 %)
  tolerance(c, vpp) { const vdiv = this.ch[c].vdiv; return 2 * SCOPE.divs_y * vdiv / 2 ** SCOPE.bits + 3 * SCOPE.noise_div * vdiv + Math.abs(vpp) * SCOPE.gain_pct / 100; }
}

// ---------------------------------------------------------------- multimeter (floating, battery powered)
class Meter {
  constructor(bench, rnd) { this.b = bench; this.g = gaussFrom(rnd); this.mode = "ACV"; this.range = "AUTO"; }
  read() {
    const b = this.b, hv = b.clips.dmmV, hc = b.clips.dmmCom;
    if (!hv || !hc) return { text: "0.000", value: 0, open: true };
    if (this.mode === "OHM") return this.ohm(hv, hc);
    let V;
    if (this.mode === "ACV") {
      let s2 = 0;
      if (b.gen.on) for (const [k, a] of b.harmonics()) {
        const f = b.gen.freq * k; if (f > 1e5) continue;          // true RMS to 100 kHz
        const s = b.solve(f); const d = cabs(csub(s.V(hv) || C(0), s.V(hc) || C(0))) * b.gen.vpp / 2 * a; s2 += d * d / 2;
      }
      V = Math.sqrt(s2);
    } else {
      const s = b.solve(0); V = b.gen.on ? (cabs(s.V(hv) || C(0)) - cabs(s.V(hc) || C(0))) * b.gen.offset : 0;
    }
    const ranges = DMM.ranges_v;
    const rg = this.range === "AUTO" ? (ranges.find((r) => Math.abs(V) < r * 0.95) || ranges[ranges.length - 1]) : this.range;
    const res = rg / DMM.counts;
    if (Math.abs(V) >= rg) return { text: "OL", over: true, range: rg, res };
    const shown = Math.round((V + DMM.noise_dig * res * this.g()) / res) * res;
    const acc = this.mode === "ACV" ? Math.abs(shown) * DMM.acv_pct / 100 + DMM.acv_dig * res : Math.abs(shown) * DMM.dcv_pct / 100 + DMM.dcv_dig * res;
    const dec = Math.max(0, Math.round(-Math.log10(res)));
    return { text: shown.toFixed(dec), value: shown, range: rg, res, acc, over: false };
  }
  ohm(hv, hc) {
    const b = this.b;
    if (b.gen.on && b.clips.genOut) return { text: "----", warn: "电路带电不能测电阻" };
    // test current between the probes: resistance between the two nodes at DC (capacitors open, inductors = DC resistance)
    const net = b.nets(), na = net(hv), nc = net(hc);
    if (na === nc) return { text: "0.0", value: 0, over: false, range: 200 };
    const saved = { on: b.gen.on, clips: { ...b.clips } };
    // inject 1 A at na against nc with a temporary source: solve with a unit current by stamping a 1 S link (Thevenin)
    const s = (() => {
      const idx = new Map(); const id = (n) => { if (!idx.has(n)) idx.set(n, idx.size); return idx.get(n); };
      const els = [];
      for (const p of b.parts) {
        if (b.faults.openPart === p.id || p.dmg === "open") continue;
        const P = PARTS[p.type], v = b.real[p.type];
        if (P.kind === "R") els.push([net(p.a), net(p.b), 1 / v]); else if (P.kind === "L") els.push([net(p.a), net(p.b), 1 / b.dcr[p.type]]);
        else if (P.kind === "POT") { els.push([net(p.pins[0]), net(p.pins[1]), 1 / (v * p.pos + 0.5)]); els.push([net(p.pins[1]), net(p.pins[2]), 1 / (v * (1 - p.pos) + 0.5)]); }
        else if (P.kind === "SW" && p.on) els.push([net(p.a), net(p.b), 1e3]);
      }
      id(na); id(nc); for (const [x, y] of els) { id(x); id(y); }
      const N = idx.size, A = Array.from({ length: N }, () => Array.from({ length: N }, () => C(0))), rhs = Array.from({ length: N }, () => C(0));
      for (let i = 0; i < N; i++) A[i][i] = C(1e-12);
      for (const [x, y, g] of els) { const i = id(x), j = id(y); A[i][i] = cadd(A[i][i], C(g)); A[j][j] = cadd(A[j][j], C(g)); A[i][j] = csub(A[i][j], C(g)); A[j][i] = csub(A[j][i], C(g)); }
      const k = id(nc); for (let j = 0; j < N; j++) { A[k][j] = C(j === k ? 1 : 0); } rhs[k] = C(0);
      rhs[id(na)] = C(1);
      const x = csolve(A, rhs); return x ? x[id(na)].re : Infinity;
    })();
    void saved;
    const R = s;
    const rg = this.range === "AUTO" ? (DMM.ranges_ohm.find((r) => R < r * 0.95) || null) : this.range;
    if (!rg || R >= rg) return { text: "OL", over: true, range: rg };
    const res = rg / DMM.counts, shown = Math.round(R / res) * res, dec = Math.max(0, Math.round(-Math.log10(res)));
    return { text: shown.toFixed(dec), value: shown, range: rg, res, over: false };
  }
}

const API = { Bench, PARTS, NONLINEAR, pinHoles, TERMS, EARTH, SCOPE, DMM, GEN, VDIVS, TDIVS, COLS, ROWS, holeNode, allHoles, csolve, C, cabs, carg, mulberry32 };
if (typeof module !== "undefined" && module.exports) module.exports = API;
root.WQBENCH = API;
})(typeof window !== "undefined" ? window : globalThis);
