// WenQuest electrical bench (第 215 轮，J5-3 / J5-4 / J5-9): the 220 V / 380 V AC panel of an electrical engineering lab.
// Modules sit on the panel with screw terminals; the student wires terminal to terminal. The circuit is solved as 50 Hz
// phasors (complex nodal analysis) with the nonlinear parts iterated (a tungsten filament's resistance rises with its
// voltage); the slow things run on the wall clock — a fluorescent starter glowing, closing and opening, filaments
// preheating, a lamp over-voltage burning out, a breaker's thermal trip, a residual-current device tripping.
// The instruments: an AC voltmeter with two probes, an AC ammeter on a plug that goes into the current jacks (a jack is
// shorted until the plug opens it), and the wattmeter module (P and cos φ). All component values are example values (示例值).
//
//   const P = WQPOWER.make(B, panel)   P.wire(a, b), P.solve(), P.step(realDt), P.read()
(function (root) {
"use strict";
const C = (re, im = 0) => ({ re, im });
const add = (a, b) => C(a.re + b.re, a.im + b.im), sub = (a, b) => C(a.re - b.re, a.im - b.im);
const mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const abs = (a) => Math.hypot(a.re, a.im), pol = (m, deg) => C(m * Math.cos(deg * Math.PI / 180), m * Math.sin(deg * Math.PI / 180));
function csolve(A, b) {
  const n = b.length;
  for (let k = 0; k < n; k++) {
    let p = k, best = abs(A[k][k]); for (let i = k + 1; i < n; i++) { const v = abs(A[i][k]); if (v > best) { best = v; p = i; } }
    if (best < 1e-300) return null;
    if (p !== k) { [A[k], A[p]] = [A[p], A[k]]; [b[k], b[p]] = [b[p], b[k]]; }
    for (let i = k + 1; i < n; i++) { const f = div(A[i][k], A[k][k]); if (!f.re && !f.im) continue; for (let j = k; j < n; j++) A[i][j] = sub(A[i][j], mul(f, A[k][j])); b[i] = sub(b[i], mul(f, b[k])); }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s = sub(s, mul(A[i][j], x[j])); x[i] = div(s, A[i][i]); }
  return x;
}
const W50 = 2 * Math.PI * 50;
// the modules (values 示例值)
const K = {
  VPH: 220, ZS: 0.3, RN: 0.5, RN_TT: 4, RG: 4, IN: 16, MAG: 160,
  BALLAST: { L: 1.36, R: 32 }, ARC: 240, FIL_HOT: 10, FIL_COLD: 2, STARTER: { glowR: 2e4, closedR: 0.5, vOn: 150, vOff: 110, tGlow: 1.0, tClosed: 1.2 },
  LAMP: { V: 220, P: 25 }, RLOAD: 97, BODY: 1000, JACK: 1e-3, AMM: 0.05, WI: 0.05, WU: 2e5, RCD_TEST: 7300,
  LEAK: [100e3, 50e3, 30e3, 20e3, 15e3, 12e3, 10e3, 9e3, 8e3, 7e3, 6e3, 5e3],
  CAPS: [1e-6, 2.2e-6, 4.7e-6],
};
const TYPES = {
  mains1: { label: "单相电源 220 V", terms: ["L", "N", "E"], w: 150 },
  mains3: { label: "三相四线电源 380 / 220 V", terms: ["L1", "L2", "L3", "N", "E"], w: 210 },
  ballast: { label: "镇流器 40 W", terms: ["a", "b"] },
  tube: { label: "日光灯管 40 W", terms: ["A1", "A2", "B1", "B2"], w: 210 },
  starter: { label: "启辉器", terms: ["a", "b"] },
  capbox: { label: "电容箱", terms: ["a", "b"], w: 150 },
  jack: { label: "电流插孔", terms: ["a", "b"], w: 90 },
  watt: { label: "功率表", terms: ["I*", "I", "U*", "U"], w: 170 },
  lamps: { label: "灯组 3 × 220 V / 25 W", terms: ["a", "x"], w: 150 },
  earth: { label: "接地极 R_g = 4 Ω", terms: ["PE"], w: 110 },
  rcd: { label: "漏电保护器 30 mA", terms: ["Li", "Ni", "Lo", "No"], w: 170 },
  load: { label: "用电设备（金属外壳）", terms: ["L", "N", "PE"], w: 160 },
  body: { label: "人体模型 1 kΩ", terms: ["h", "f"], w: 110 },
  leak: { label: "漏电试验电阻", terms: ["a", "b"], w: 130 },
};
const EARTH_TERMS = new Set(["mains1.E", "mains3.E"]);
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

class Panel {
  constructor(B, mods, opt = {}) {
    this.B = B; this.mods = mods.map((m) => ({ ...m, st: init(m.type) })); this.wires = []; this.nextW = 1;
    this.tt = !!opt.tt; this.on = false; this.heat = 0; this.vm = { r: null, b: null }; this.plug = null;
    const r = mulberry32((B.seed || 1) ^ 0x6a09e667); this.rcdThr = 0.018 + 0.010 * r(); this.rnd = r;
    if (!B.events) B.events = [];
    this.res = null;
  }
  mod(id) { return this.mods.find((m) => m.id === id); }
  ev(kind, text, part) { this.B.events.push({ t: Date.now(), kind, text, part }); }
  wire(a, b) {
    for (const t of [a, b]) { const [m, k] = t.split("."); if (!this.mod(m) || !TYPES[this.mod(m).type].terms.includes(k)) throw new Error(`没有接线柱 ${t}`); }
    if (a === b) throw new Error("同一个接线柱");
    if (this.on) this.ev("warn", "带电接线！先断开电源开关再改线（这一次没出事，下次可能就是触电）");
    const w = { id: "w" + this.nextW++, a, b }; this.wires.push(w); this.res = null; return w;
  }
  unwire(id) { if (this.on) this.ev("warn", "带电拆线！先断开电源开关"); this.wires = this.wires.filter((w) => w.id !== id); this.res = null; }
  nets() {
    const par = {}, find = (x) => { if (par[x] === undefined) par[x] = x; while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) { if (b === "E") par[a] = b; else par[b] = a; } };
    for (const w of this.wires) uni(w.a, w.b);
    for (const m of this.mods) if (m.type === "mains1" || m.type === "mains3") uni(m.id + ".E", "E");
    return (t) => find(t);
  }
  // ---------------------------------------------------------------- the circuit as admittances
  build() {
    const N = this.nets(), idx = new Map(), els = [], inj = [];
    const node = (t) => { const n = t === "E" ? "E" : N(t); if (n === "E") return -1; if (!idx.has(n)) idx.set(n, idx.size); return idx.get(n); };
    const inode = (name) => { if (!idx.has(name)) idx.set(name, idx.size); return idx.get(name); };
    const G = (a, b, y, key, kind) => { const e = { a, b, y, key, kind }; els.push(e); return e; };
    const R = (a, b, r, key, kind) => G(a, b, C(1 / r), key, kind);
    for (const m of this.mods) {
      const t = (k) => node(m.id + "." + k), s = m.st;
      switch (m.type) {
        case "mains1": case "mains3": {
          const star = inode(m.id + ":n"), ph = m.type === "mains1" ? [["L", 0]] : [["L1", 0], ["L2", -120], ["L3", 120]];
          R(star, -1, this.tt ? K.RN_TT : K.RN, m.id + ":rn", "rn");                     // the transformer's star point earthed
          R(star, t("N"), 1e-3, m.id + ":N", "line");
          for (const [k, deg] of ph) {
            const n = inode(m.id + ":" + k); G(n, star, C(1 / K.ZS), m.id + ":zs" + k, "src"); inj.push([n, star, div(pol(K.VPH, deg), C(K.ZS))]);
            if (this.on) R(n, t(k), 1e-3, m.id + ":" + k, "line");
          }
          break;
        }
        case "ballast": G(t("a"), t("b"), div(C(1), C(K.BALLAST.R, W50 * K.BALLAST.L)), m.id, "ballast"); break;
        case "tube": {
          const rf = s.pre > 0.5 ? K.FIL_HOT : K.FIL_COLD;
          if (!s.deadA) R(t("A1"), t("A2"), rf, m.id + ":fa", "fil"); if (!s.deadB) R(t("B1"), t("B2"), rf, m.id + ":fb", "fil");
          if (s.lit && !s.deadA && !s.deadB) R(t("A2"), t("B1"), K.ARC, m.id + ":arc", "arc");
          break;
        }
        case "starter": if (s.present && s.mode !== "open") R(t("a"), t("b"), s.mode === "glow" ? K.STARTER.glowR : K.STARTER.closedR, m.id, "starter"); break;
        case "capbox": { const c = K.CAPS.reduce((acc, v, i) => acc + (s.sw[i] ? v : 0), 0); if (c > 0) G(t("a"), t("b"), C(1e-9, W50 * c), m.id, "cap"); break; }
        case "jack": R(t("a"), t("b"), this.plug === m.id ? K.AMM : K.JACK, m.id, "jack"); break;
        case "watt": R(t("I*"), t("I"), K.WI, m.id + ":i", "wi"); R(t("U*"), t("U"), K.WU, m.id + ":u", "wu"); break;
        case "lamps": s.on.forEach((on, i) => { if (on && !s.dead[i]) R(t("a"), t("x"), s.r[i], m.id + ":" + i, "lamp"); }); break;
        case "earth": R(t("PE"), -1, K.RG, m.id, "earth"); break;
        case "rcd": if (!s.trip) { R(t("Li"), t("Lo"), 1e-3, m.id + ":L", "pole"); R(t("Ni"), t("No"), 1e-3, m.id + ":N", "pole"); if (s.test) R(t("Lo"), t("Ni"), K.RCD_TEST, m.id + ":T", "test"); } break;
        case "load": R(t("L"), t("N"), K.RLOAD, m.id, "load"); if (s.fault) R(t("L"), t("PE"), 0.05, m.id + ":f", "fault"); break;
        case "body": R(t("h"), t("f"), K.BODY, m.id, "body"); break;
        case "leak": R(t("a"), t("b"), K.LEAK[s.i], m.id, "leakR"); break;
        default: break;
      }
    }
    const look = (t) => { const n = t === "E" ? "E" : N(t); return n === "E" ? -1 : idx.has(n) ? idx.get(n) : null; };
    return { idx, els, inj, node, look };
  }
  solve() {
    const lampMods = this.mods.filter((m) => m.type === "lamps");
    let out = null;
    for (let it = 0; it < 16; it++) {
      const ck = this.build(), n = ck.idx.size, A = [...Array(n)].map(() => new Array(n).fill(C(0))), b = new Array(n).fill(C(0));
      for (let i = 0; i < n; i++) A[i][i] = C(1e-9);                       // nothing floats completely
      for (const e of ck.els) {
        if (e.a >= 0) A[e.a][e.a] = add(A[e.a][e.a], e.y); if (e.b >= 0) A[e.b][e.b] = add(A[e.b][e.b], e.y);
        if (e.a >= 0 && e.b >= 0) { A[e.a][e.b] = sub(A[e.a][e.b], e.y); A[e.b][e.a] = sub(A[e.b][e.a], e.y); }
      }
      for (const [p, q, cur] of ck.inj) { if (p >= 0) b[p] = add(b[p], cur); if (q >= 0) b[q] = sub(b[q], cur); }
      const v = csolve(A, b) || new Array(n).fill(C(0)), V = (k) => (k < 0 ? C(0) : v[k]);
      const I = (e) => mul(sub(V(e.a), V(e.b)), e.y);
      out = { ck, v, V, I };
      // tungsten: R = R_hot (U / U_rated)^0.42, not below the cold resistance
      let moved = 0;
      for (const m of lampMods) m.st.on.forEach((on, i) => {
        const e = ck.els.find((x) => x.key === m.id + ":" + i); if (!e) return;
        const u = abs(sub(V(e.a), V(e.b))), rh = K.LAMP.V ** 2 / K.LAMP.P, want = Math.max(rh / 12, rh * Math.pow(Math.max(u, 1) / K.LAMP.V, 0.42));
        const nr = 0.5 * m.st.r[i] + 0.5 * want; moved = Math.max(moved, Math.abs(nr - m.st.r[i]) / nr); m.st.r[i] = nr;
      });
      if (moved < 1e-4) break;
    }
    this.res = out; return out;
  }
  // voltage between two terminals, current through an element key
  vAt(t) { const r = this.res || this.solve(); if (t === "E") return C(0); const k = r.ck.look(t); return k == null ? C(0) : r.V(k); }   // an unwired terminal reads 0
  vBetween(a, b) { return sub(this.vAt(a), this.vAt(b)); }
  iOf(key) { const r = this.res || this.solve(); const e = r.ck.els.find((x) => x.key === key); return e ? r.I(e) : C(0); }
  // ---------------------------------------------------------------- the instruments
  read() {
    const r = this.res || this.solve(), out = {};
    if (this.vm.r && this.vm.b) { const u = abs(this.vBetween(this.vm.r, this.vm.b)); out.v = { v: u, text: u.toFixed(1) + " V", res: 0.1 }; }
    if (this.plug) { const i = abs(this.iOf(this.plug)); out.a = i < 0.2 ? { v: i, text: (i * 1000).toFixed(1) + " mA", res: 1e-4 } : { v: i, text: i.toFixed(3) + " A", res: 1e-3 }; }
    const wm = this.mods.find((m) => m.type === "watt");
    if (wm) {
      const iw = this.iOf(wm.id + ":i"), uw = this.vBetween(wm.id + ".U*", wm.id + ".U"), s = mul(uw, C(iw.re, -iw.im)), ap = abs(uw) * abs(iw);
      out.p = { v: s.re, text: s.re.toFixed(1) + " W", res: 0.1 };
      out.pf = ap > 1e-3 ? { v: s.re / ap, text: (s.re / ap).toFixed(3) + (s.im > 1e-6 ? " L" : s.im < -1e-6 ? " C" : ""), res: 0.001, lead: s.im < 0 } : null;
    }
    void r; return out;
  }
  // ---------------------------------------------------------------- wall clock
  step(dt) {
    let r = this.solve();
    // breaker: magnetic (instant) and thermal trip on the line currents
    if (this.on) {
      const lines = r.ck.els.filter((e) => e.kind === "line" && !/:N$/.test(e.key)), imax = Math.max(0, ...lines.map((e) => abs(r.I(e))));
      if (imax > K.MAG) { this.on = false; this.heat = 0; this.ev("trip", `短路！电流 ${imax.toFixed(0)} A，断路器瞬时跳闸。查接线（相线碰了零线或地，或功率表电流线圈并在了电源上）再合闸`); return this.solve(); }
      if (imax > 1.13 * K.IN) this.heat += ((imax / K.IN) ** 2 - 1) * dt / 30; else this.heat = Math.max(0, this.heat - dt / 60);
      if (this.heat >= 1) { this.on = false; this.heat = 0; this.ev("trip", `过载：电流 ${imax.toFixed(1)} A 持续了十几秒，断路器热脱扣跳闸`); return this.solve(); }
    }
    for (const m of this.mods) {
      const s = m.st, id = m.id;
      if (m.type === "rcd" && !s.trip) {
        const iL = this.iOf(id + ":L"), iN = this.iOf(id + ":N"), resid = abs(add(iL, iN));    // both poles in → out: the sum is what leaks away
        if (resid > this.rcdThr) { s.acc = (s.acc || 0) + dt; if (s.acc >= 0.03 || dt >= 0.03) { s.trip = true; s.acc = 0; s.lastTrip = resid; this.ev("rcd", `漏电保护器动作：剩余电流 ${(resid * 1000).toFixed(1)} mA，0.03 s 内切断${s.test ? "（试验按钮）" : ""}`); r = this.solve(); } }
        else s.acc = 0;
        s.test = false;
      }
      if (m.type === "starter" && s.present) {
        const u = abs(this.vBetween(id + ".a", id + ".b"));
        if (s.mode === "open" && u > K.STARTER.vOn) { s.mode = "glow"; s.t = 0; }
        else if (s.mode === "glow") { s.t += dt; if (u < K.STARTER.vOff) s.mode = "open"; else if (s.t >= K.STARTER.tGlow) { s.mode = "closed"; s.t = 0; s.iMax = 0; } }
        else if (s.mode === "closed") {
          s.t += dt; const i = abs(this.iOf(id)); s.iMax = Math.max(s.iMax || 0, i);
          const tube = this.mods.find((q) => q.type === "tube"); if (tube && i > 0.2) tube.st.pre += dt;
          if (s.t >= K.STARTER.tClosed) {
            s.mode = "open"; s.t = 0;
            const bal = this.mods.find((q) => q.type === "ballast"), ib = bal ? abs(this.iOf(bal.id)) : 0;
            if (tube && tube.st.pre >= 1 && ib > 0.3 && ib < 1.5 && !tube.st.deadA && !tube.st.deadB) { tube.st.lit = true; this.ev("lit", "启辉器断开的一瞬间，镇流器感应出高压，灯管点亮了"); }
          }
        }
      } else if (m.type === "starter") s.mode = "open";
      if (m.type === "tube") {
        for (const [k, f] of [["deadA", ":fa"], ["deadB", ":fb"]]) {
          const i = abs(this.iOf(id + f));
          if (!s[k] && i > 2.5) { s["h" + k] = (s["h" + k] || 0) + dt; if (s["h" + k] > 0.3) { s[k] = true; s.lit = false; this.ev("burn", `日光灯管灯丝过流烧断（${i.toFixed(1)} A）：回路里没有镇流器限流`); } }
        }
        if (s.lit) { const arc = this.iOf(id + ":arc"); if (abs(arc) < 0.05) s.lit = false; }     // the arc goes out without current
        if (!s.lit && !this.on) s.pre = Math.max(0, s.pre - dt);
      }
      if (m.type === "lamps") s.on.forEach((on, i) => {
        if (!on || s.dead[i]) return;
        const u = abs(this.vBetween(id + ".a", id + ".x"));
        s.ov[i] = u > 1.35 * K.LAMP.V ? s.ov[i] + dt * 3 : u > 1.25 * K.LAMP.V ? s.ov[i] + dt / 10 : u > 1.15 * K.LAMP.V ? s.ov[i] + dt / 60 : Math.max(0, s.ov[i] - dt);   // 1.25× rated: about 12 s
        if (s.ov[i] > 1.2) { s.dead[i] = true; this.ev("burn", `${m.name || m.id} 第 ${i + 1} 只灯泡烧了：电压 ${u.toFixed(0)} V，超过额定 220 V`); }
      });
    }
    return this.solve();
  }
  touch() {             // a bare hand on the appliance's case, feet on the ground
    const ld = this.mods.find((m) => m.type === "load"); if (!ld) return null;
    const u = abs(this.vAt(ld.id + ".PE")), i = u / (K.BODY + 500);
    if (u > 50) this.ev("shock", `触电事故！外壳对地 ${u.toFixed(0)} V，流过人体约 ${(i * 1000).toFixed(0)} mA${i > 0.03 ? "，可能致命" : ""}。按规程，这次实验判不合格`);
    else this.ev("info", `摸外壳：对地 ${u.toFixed(1)} V，安全`);
    return { u, i };
  }
}
function init(type) {
  switch (type) {
    case "capbox": return { sw: [0, 0, 0] };
    case "lamps": { const rh = K.LAMP.V ** 2 / K.LAMP.P; return { on: [1, 1, 1], dead: [0, 0, 0], r: [rh, rh, rh], ov: [0, 0, 0] }; }
    case "starter": return { present: true, mode: "open", t: 0 };
    case "tube": return { lit: false, pre: 0, deadA: false, deadB: false };
    case "rcd": return { trip: false, test: false };
    case "load": return { fault: false };
    case "leak": return { i: 0 };
    default: return {};
  }
}
const capOf = (m) => K.CAPS.reduce((acc, v, i) => acc + (m.st.sw[i] ? v : 0), 0);

// ================================================================ the page: the panel, its terminals and the instruments
function mount(o) {
  const { B, S, shelf, deskEl, act, ui } = o, el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const P = new Panel(B, S.panel, { tt: !!S.tt }); B.pw = P; o.P = P;
  const NS = "http://www.w3.org/2000/svg", sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  // instruments
  const vm = el("div", "inst pwm"), am = el("div", "inst pwm"), pw = el("div", "inst pwm");
  vm.innerHTML = `<div class="inst-brand"><b>WQ-V600</b><span>交流电压表</span></div><div class="pw-lcd" id="vR">——</div><div class="krow"><button data-t="vR">红表笔</button><button data-t="vB">黑表笔</button><button data-t="vX">收回表笔</button></div>`;
  am.innerHTML = `<div class="inst-brand"><b>WQ-A5</b><span>交流电流表 · 插头式</span></div><div class="pw-lcd" id="aR">——</div><div class="krow"><button data-t="plug">电流插头</button><button data-t="unplug">拔出</button></div>`;
  pw.innerHTML = `<div class="inst-brand"><b>WQ-PW1</b><span>功率表（有功功率 / 功率因数）</span></div><div class="pw-lcd" id="pP">——</div><div class="pw-lcd s" id="pF">cos φ ——</div>`;
  shelf.append(vm, am); if (S.panel.some((m) => m.type === "watt")) shelf.appendChild(pw);
  const tool = { t: null, first: null, sel: null };
  const hint = el("div", "bb-hint"); hint.textContent = "点一个接线柱，再点另一个，就接上一根线";
  for (const b of [...vm.querySelectorAll("[data-t]"), ...am.querySelectorAll("[data-t]")]) b.onclick = () => {
    const t = b.dataset.t;
    if (t === "vX") { P.vm = { r: null, b: null }; act("probe", "off"); return draw(); }
    if (t === "unplug") { P.plug = null; P.res = null; act("plug", null); return draw(); }
    tool.t = t; tool.first = null; hint.textContent = t === "plug" ? "点一个电流插孔，把插头插进去" : `点一个接线柱，把${t === "vR" ? "红" : "黑"}表笔搭上去`;
  };
  // the panel
  const wrap = el("div", "pw-wrap"), bar = el("div", "pw-bar"), svg = sv("svg", { viewBox: "0 0 1000 440", class: "pw-svg" });
  wrap.append(bar, svg, hint); deskEl.appendChild(wrap);
  bar.innerHTML = `<button id="pwDel">拆掉选中的导线</button><button id="pwCancel">取消</button>${S.panel.some((m) => m.type === "load") ? '<button id="pwTouch" class="warn">徒手摸外壳</button>' : ""}`;
  bar.querySelector("#pwDel").onclick = () => { if (tool.sel) { P.unwire(tool.sel); act("unwire", tool.sel); tool.sel = null; draw(); } };
  bar.querySelector("#pwCancel").onclick = () => { tool.t = null; tool.first = null; tool.sel = null; hint.textContent = "点一个接线柱，再点另一个，就接上一根线"; draw(); };
  const tb = bar.querySelector("#pwTouch"); if (tb) tb.onclick = () => { const r = P.touch(); act("touch", r && r.u); };
  const pos = {}, WCOL = ["#c0392b", "#2c3e50", "#d4ac0d", "#16a085", "#8e44ad", "#2980b9", "#d35400"];
  function layout() {
    for (const m of P.mods) {
      const T = TYPES[m.type], w = m.w || T.w || 120, h = 92; m.box = { x: m.x, y: m.y, w, h };
      T.terms.forEach((k, i) => { pos[m.id + "." + k] = [m.x + (w / (T.terms.length + 1)) * (i + 1), m.y + h - 14]; });
    }
  }
  layout();
  const tcol = (k) => (/^(L|L1|L2|L3|Li|Lo)$/.test(k) ? "#c0392b" : /^(N|Ni|No)$/.test(k) ? "#2a5fd0" : /^(E|PE)$/.test(k) ? "#2e8b3c" : "#b9a26a");
  function ctl(g, x, y, text, on, f) {
    const b = sv("g", { class: "pw-btn" }); b.appendChild(sv("rect", { x, y, width: Math.max(26, text.length * 9 + 8), height: 16, rx: 3, fill: on ? "#f2c94c" : "#e3e7ea", stroke: "#7a8590" }));
    const t = sv("text", { x: x + 4, y: y + 12, "font-size": 10, fill: "#222" }); t.textContent = text; b.appendChild(t);
    b.addEventListener("click", (e) => { e.stopPropagation(); f(); draw(); }); g.appendChild(b);
  }
  function draw() {
    svg.innerHTML = "";
    svg.appendChild(sv("rect", { x: 0, y: 0, width: 1000, height: 440, rx: 10, fill: "#3c4650" }));
    const rd = P.read();
    for (const m of P.mods) {
      const T = TYPES[m.type], { x, y, w, h } = m.box, s = m.st, g = sv("g", {});
      g.appendChild(sv("rect", { x, y, width: w, height: h, rx: 6, fill: "#eef0ea", stroke: "#97a19a" }));
      const lab = sv("text", { x: x + 8, y: y + 15, "font-size": 11, fill: "#223", "font-weight": 600 }); lab.textContent = m.name || T.label; g.appendChild(lab);
      if (m.type === "mains1" || m.type === "mains3") {
        ctl(g, x + 8, y + 22, P.on ? "合闸 ON" : "分闸 OFF", P.on, () => { P.on = !P.on; P.res = null; act("breaker", P.on); });
        const lamp = sv("circle", { cx: x + w - 18, cy: y + 30, r: 6, fill: P.on ? "#e74c3c" : "#5a2620" }); g.appendChild(lamp);
      }
      if (m.type === "capbox") K.CAPS.forEach((c, i) => ctl(g, x + 8 + i * 46, y + 24, (c * 1e6) + "µ", s.sw[i], () => { s.sw[i] ^= 1; act("cap", i, s.sw[i]); }));
      if (m.type === "capbox") { const t = sv("text", { x: x + 8, y: y + 58, "font-size": 10, fill: "#333" }); t.textContent = `C = ${(capOf(m) * 1e6).toFixed(1)} µF`; g.appendChild(t); }
      if (m.type === "lamps") s.on.forEach((on, i) => {
        const cx = x + 26 + i * 44, lit = on && !s.dead[i] ? Math.min(1, abs(P.vBetween(m.id + ".a", m.id + ".x")) / 220) : 0;
        g.appendChild(sv("circle", { cx, cy: y + 40, r: 11, fill: s.dead[i] ? "#3b3b3b" : `rgba(255,${200 + 40 * lit},${80 + 60 * lit},${0.25 + 0.75 * lit})`, stroke: "#776" }));
        if (s.dead[i]) { const t = sv("text", { x: cx - 4, y: y + 44, "font-size": 11, fill: "#f55" }); t.textContent = "✕"; g.appendChild(t); }
        ctl(g, cx - 13, y + 54, on ? "开" : "关", on, () => { s.on[i] ^= 1; P.res = null; act("lamp", m.id, i); });
      });
      if (m.type === "starter") ctl(g, x + 8, y + 24, s.present ? "拔下" : "插上", false, () => { s.present = !s.present; s.mode = "open"; act("starter", s.present); });
      if (m.type === "starter" && s.present) { const t = sv("circle", { cx: x + 70, cy: y + 32, r: 6, fill: s.mode === "glow" ? "#ff9ad5" : s.mode === "closed" ? "#ffd27a" : "#888" }); g.appendChild(t); }
      if (m.type === "tube") {
        g.appendChild(sv("rect", { x: x + 10, y: y + 26, width: w - 20, height: 14, rx: 7, fill: s.lit ? "#f7fbff" : "#c9cdd2", stroke: "#8a9099" }));
        if (s.lit) g.appendChild(sv("rect", { x: x + 6, y: y + 22, width: w - 12, height: 22, rx: 11, fill: "rgba(220,240,255,.55)" }));
        if (s.deadA || s.deadB) { const t = sv("text", { x: x + 12, y: y + 58, "font-size": 10, fill: "#c00" }); t.textContent = "灯丝已断"; g.appendChild(t); }
      }
      if (m.type === "rcd") { ctl(g, x + 8, y + 24, s.trip ? "已跳闸 · 复位" : "运行", !s.trip, () => { s.trip = false; act("rcdreset"); }); ctl(g, x + 104, y + 24, "试验 T", false, () => { s.test = true; act("rcdtest"); }); }
      if (m.type === "load") ctl(g, x + 8, y + 24, s.fault ? "碰壳故障：有" : "碰壳故障：无", s.fault, () => { s.fault = !s.fault; P.res = null; act("fault", s.fault); });
      if (m.type === "leak") { ctl(g, x + 8, y + 24, "◀", false, () => { s.i = Math.max(0, s.i - 1); act("leak", s.i); }); ctl(g, x + 40, y + 24, "▶", false, () => { s.i = Math.min(K.LEAK.length - 1, s.i + 1); act("leak", s.i); }); const t = sv("text", { x: x + 74, y: y + 36, "font-size": 10, fill: "#333" }); t.textContent = (K.LEAK[s.i] / 1000) + " kΩ"; g.appendChild(t); }
      if (m.type === "jack" && P.plug === m.id) { const t = sv("text", { x: x + 8, y: y + 40, "font-size": 10, fill: "#b03a2e" }); t.textContent = "◉ 插头在这里"; g.appendChild(t); }
      if (m.type === "watt") { const t = sv("text", { x: x + 8, y: y + 40, "font-size": 12, fill: "#111", "font-family": "monospace" }); t.textContent = rd.p ? `${rd.p.text}  ${rd.pf ? rd.pf.text : ""}` : ""; g.appendChild(t); }
      for (const k of T.terms) {
        const [tx, ty] = pos[m.id + "." + k], tid = m.id + "." + k;
        const c = sv("circle", { cx: tx, cy: ty, r: 7, fill: tcol(k), stroke: tool.first === tid ? "#ff9f1a" : "#222", "stroke-width": tool.first === tid ? 3 : 1.2, class: "pw-term", "data-t": tid });
        g.appendChild(c); const t = sv("text", { x: tx, y: ty + 20, "font-size": 9.5, "text-anchor": "middle", fill: "#333" }); t.textContent = k; g.appendChild(t);
      }
      svg.appendChild(g);
    }
    P.wires.forEach((wv, i) => {
      const [x1, y1] = pos[wv.a], [x2, y2] = pos[wv.b], sag = 30 + 10 * (i % 4);
      svg.appendChild(sv("path", { d: `M${x1} ${y1} C${x1} ${y1 + sag} ${x2} ${y2 + sag} ${x2} ${y2}`, fill: "none", stroke: tool.sel === wv.id ? "#ff9f1a" : WCOL[i % WCOL.length], "stroke-width": 3.2, "stroke-linecap": "round", class: "pw-wire", "data-id": wv.id }));
    });
    for (const [k, col] of [["r", "#e02020"], ["b", "#111"]]) if (P.vm[k]) { const [x, y] = pos[P.vm[k]]; svg.appendChild(sv("path", { d: `M${x + 3} ${y - 6} l10 -26`, stroke: col, "stroke-width": 4, "stroke-linecap": "round" })); }
    vm.querySelector("#vR").textContent = rd.v ? rd.v.text : "——"; am.querySelector("#aR").textContent = rd.a ? rd.a.text : P.plug ? "0.000 A" : "——";
    pw.querySelector("#pP").textContent = rd.p ? rd.p.text : "——"; pw.querySelector("#pF").textContent = rd.pf ? "cos φ " + rd.pf.text : "cos φ ——";
    ui.pwRead = rd;
  }
  svg.addEventListener("click", (e) => {
    const t = e.target.closest(".pw-term"), w = e.target.closest(".pw-wire");
    if (t) {
      const id = t.dataset.t;
      try {
        if (tool.t === "vR" || tool.t === "vB") { P.vm[tool.t === "vR" ? "r" : "b"] = id; act("probe", tool.t, id); tool.t = null; }
        else if (tool.t === "plug") { const m = P.mod(id.split(".")[0]); if (m.type !== "jack") throw new Error("插头只能插在电流插孔里"); P.plug = m.id; P.res = null; act("plug", m.id); tool.t = null; }
        else if (!tool.first) tool.first = id;
        else { P.wire(tool.first, id); act("wire", tool.first, id); tool.first = null; }
        hint.textContent = "点一个接线柱，再点另一个，就接上一根线"; hint.classList.remove("bad");
      } catch (err) { hint.textContent = err.message; hint.classList.add("bad"); tool.first = null; }
      return draw();
    }
    if (w) { tool.sel = w.dataset.id; hint.textContent = "选中了一根导线：按“拆掉选中的导线”"; draw(); }
  });
  o.draw = draw;
  // the record panel's snapshot: what each instrument shows now
  B.snap = () => {
    const r = ui.pwRead || P.read(), inst = {};
    if (r.v) inst.pv = { v: r.v.v, tol: 0.005 * r.v.v + 1.5 * r.v.res, how: "按电压表的分辨力" };
    if (r.a) inst.pa = { v: r.a.v, tol: 0.005 * r.a.v + 1.5 * r.a.res, how: "按电流表的分辨力" };
    if (r.p) inst["pw.p"] = { v: r.p.v, tol: 0.005 * Math.abs(r.p.v) + 0.15, how: "按功率表的分辨力" };
    if (r.pf) inst["pw.pf"] = { v: r.pf.v, tol: 0.003, how: "按功率表的分辨力" };
    const auto = {}, cb = P.mods.find((m) => m.type === "capbox"), lk = P.mods.find((m) => m.type === "leak");
    if (cb) auto["pw.c"] = (capOf(cb) * 1e6).toFixed(1) + " µF";
    if (lk) auto["pw.rleak"] = K.LEAK[lk.st.i] / 1000 + " kΩ";
    const lg = P.mods.filter((m) => m.type === "lamps"); if (lg.length) auto["pw.lamps"] = lg.map((m) => m.st.on.filter((x, i) => x && !m.st.dead[i]).length).join(" / ");
    return { inst, auto, pw: { on: P.on, plug: P.plug, vm: { ...P.vm } } };
  };
  draw();
  return o;
}
const PLUGIN = {
  mount(o) { if (!o.INST.includes("power")) return; this.o = mount(o); },
  frame(dt) { const o = this.o; if (!o) return; o.P.step(dt); o.draw(); },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQPOWER = { K, TYPES, Panel, make: (B, mods, opt) => new Panel(B, mods, opt), capOf, PLUGIN, C, abs };
if (typeof module !== "undefined" && module.exports) module.exports = root.WQPOWER;
})(typeof window !== "undefined" ? window : globalThis);
