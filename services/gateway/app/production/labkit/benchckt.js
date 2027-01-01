// WenQuest electronics bench, time-domain side (第 214 轮). Adds to WQBENCH.Bench what E1 circuit analysis and E2 analogue
// electronics need beyond a sine on a linear network: the dual DC supply (CV / CC), the 12 V AC transformer output, diodes,
// transistors, the op-amp, three-terminal regulators, pots and switches, the multimeter's current ranges with their fuse,
// and the consequences a real bench has — a resistor that smokes, an electrolytic that bulges when put in backwards, an LED
// without a series resistor, a blown meter fuse, a regulator that shuts down when it runs hot, a supply that drops into CC.
//
// The breadboard gives the netlist as before; WQSIM (benchsim.js) integrates it in time. The circuit keeps its state from
// frame to frame (a charged capacitor stays charged when rewired); each oscilloscope frame advances it by about 1.5
// screen widths. Slow things (part temperatures, a fuse's heating) run on the wall clock using what the last window drew.
// Device parameters are example values (示例值) in the range of the usual data sheets.
(function (root) {
"use strict";
const W = root.WQBENCH, S = root.WQSIM;
if (!W || !S) throw new Error("benchckt.js needs bench.js and benchsim.js first");
const { Bench, PARTS, NONLINEAR, holeNode, mulberry32 } = W;
const P = Bench.prototype;

const SUPPLY = { vmax: 30, imax: 3, rout: 0.01, vres: 0.01, ires: 0.001 };
const AC = { vrms: 12, f: 50, rs: 0.5 };
const DMMI = { shunt_mA: 1.0, fuse_mA: 0.25, ranges_a: [0.002, 0.02, 0.2], dca_pct: 0.2, dca_dig: 3 };

// ---------------------------------------------------------------- instrument state (added to every bench)
const _init = (b) => {
  if (b._ck) return;
  b._ck = true;
  b.ps = { on: false, ch: { 1: { v: 0, i: 0.1 }, 2: { v: 0, i: 0.1 } }, read: { 1: { v: 0, i: 0, cc: false }, 2: { v: 0, i: 0, cc: false } } };
  b.ac = { on: false };
  b.events = [];                               // {t, kind, part?, text} — the consequences, newest last
  b.t = 0;                                     // circuit time, s
  b.inst = {};                                 // per placed part: its own spread (β, offset voltage)
  b.dmm.jack = "V";                            // where the red lead is plugged: "V" (V Ω) or "mA"
  b.dmm.fuse = true; b.dmm.fuseHeat = 0; b.dmm.fusesUsed = 0;
};
const instOf = (b, p) => {                     // each placed transistor / op-amp is its own device
  if (b.inst[p.id]) return b.inst[p.id];
  const nth = b.parts.filter((q) => q.type === p.type && +q.id.slice(1) <= +p.id.slice(1)).length;
  const r = mulberry32((b.seed * 2654435761 ^ [...p.type].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) ^ nth * 40503) >>> 0);
  const T = PARTS[p.type], u = 2 * r() - 1;
  const it = { beta: T.nom * (1 + T.tol * u), vos: (2 * r() - 1) * 3e-3, isk: 1 + 0.06 * (2 * r() - 1), temp: 25 };
  return (b.inst[p.id] = it);
};

// ---------------------------------------------------------------- what drives the time-domain path
P.tranNeeded = function () {
  _init(this);
  const c = this.clips;
  if (!this.linear()) return true;
  if (this.ps.on && (c.ps1p || c.ps1n || c.ps2p || c.ps2n)) return true;
  if (this.ac.on && (c.acA || c.acB)) return true;
  if (this.parts.some((p) => p.dmg)) return true;
  if (this.dmm.jack === "mA" && c.dmmV && c.dmmCom) return true;
  if (this.parts.some((p) => PARTS[p.type].kind === "OSC")) return true;      // two frequencies: no single-frequency phasor
  return this.gen.on && this.gen.wave !== "sine";
};
// the highest and lowest source frequencies on the bench (generator, transformer, oscillator parts)
P.srcF = function () {
  const f = [];
  if (this.gen.on) f.push(this.gen.freq * (this.gen.wave === "sine" ? 1 : 8));
  if (this.ac.on) f.push(AC.f);
  for (const p of this.parts) if (PARTS[p.type].kind === "OSC") f.push(this.real[p.type]);
  return f.length ? Math.max(...f) : 0;
};
P.srcPer = function () {
  const f = [];
  if (this.gen.on) f.push(this.gen.freq);
  if (this.ac.on) f.push(AC.f);
  for (const p of this.parts) if (PARTS[p.type].kind === "OSC") f.push(this.real[p.type]);
  return f.length ? Math.min(...f) : Infinity;
};

// the generator's EMF as a function of time
P.genWave = function (t) {
  const g = this.gen, a = g.vpp / 2, ph = ((t * g.freq) % 1 + 1) % 1;
  if (g.wave === "square") return g.offset + (ph < 0.5 ? a : -a);
  if (g.wave === "tri") return g.offset + a * (ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph);
  return g.offset + a * Math.sin(2 * Math.PI * g.freq * t);
};

// ---------------------------------------------------------------- netlist → WQSIM circuit
P.topoKey = function () {
  _init(this);
  const parts = this.parts.map((p) => `${p.id}:${p.type}:${(p.pins || []).join(",")}:${p.on ? 1 : 0}:${p.pos != null ? p.pos.toFixed(3) : ""}:${p.kg != null ? p.kg + "/" + p.over : ""}:${p.dmg || ""}`).join(";");
  const wires = this.wires.filter((w) => w.id !== this.faults.loose).map((w) => w.a + "-" + w.b).join(";");
  const clips = Object.entries(this.clips).sort().map(([k, v]) => k + "=" + v).join(";");
  return [parts, wires, clips, this.gen.on ? 1 : 0, this.ps.on ? 1 : 0, this.ac.on ? 1 : 0, this.dmm.mode, this.dmm.jack, this.dmm.fuse ? 1 : 0,
    this.scope.probe(1), this.scope.probe(2), this.faults.openPart || ""].join("|");
};
P.buildCircuit = function () {
  _init(this);
  const b = this, net = this.nets(), idx = new Map();
  const nid = (name) => { if (name === null || name === undefined || name === "E") return -1; if (!idx.has(name)) idx.set(name, idx.size); return idx.get(name); };
  const nh = (h) => nid(net(h));
  const els = [], stress = [];
  const G = (a, c, g, key) => els.push({ t: "G", a, b: c, g, key });
  for (const p of this.parts) {
    const T = PARTS[p.type], v = this.real[p.type], pins = p.pins || [p.a, p.b];
    if (this.faults.openPart === p.id || p.dmg === "open") continue;
    switch (T.kind) {
      case "R": { const e = { t: "G", a: nh(p.a), b: nh(p.b), g: 1 / v, key: p.id }; els.push(e); stress.push({ p, e, kind: "R" }); break; }
      case "C": {
        const bul = p.dmg === "bulged", e = { t: "C", a: nh(p.a), b: nh(p.b), c: bul ? v * 0.02 : v, key: p.id };
        els.push(e); if (bul) G(e.a, e.b, 1 / 30, p.id + "leak"); else if (T.polar) G(e.a, e.b, 1e-8, p.id + "leak");
        if (T.polar) stress.push({ p, e, kind: "CP" });
        break;
      }
      case "L": { const m = nid(p.id + ":m"); els.push({ t: "L", a: nh(p.a), b: m, l: v, key: p.id }); G(m, nh(p.b), 1 / this.dcr[p.type], p.id + "r"); break; }
      case "OSC": els.push({ t: "N", a: nh(p.a), b: nh(p.b), g: 1 / T.rs, v: (t, m) => (m === "dc" ? 0 : T.amp * Math.sin(2 * Math.PI * v * t)), key: p.id }); break;
      case "POT": { const [a, w, c] = pins.map(nh); G(a, w, 1 / (v * p.pos + 0.5), p.id + "a"); G(w, c, 1 / (v * (1 - p.pos) + 0.5), p.id + "b"); break; }
      case "SW": if (p.on) G(nh(p.a), nh(p.b), 1e3, p.id); break;
      case "LC": {                              // full bridge: S+ − S− = U_exc·ε, ε = sensitivity·load/capacity + zero imbalance
        const [ep, en, sp, sn] = pins.map(nh), it = instOf(b, p), e = v * p.kg / T.cap + it.vos * 0.1 + p.over, r0 = T.r0;
        G(ep, sp, 1 / (r0 * (1 - e)), p.id + "a"); G(sp, en, 1 / (r0 * (1 + e)), p.id + "b");
        G(ep, sn, 1 / (r0 * (1 + e)), p.id + "c"); G(sn, en, 1 / (r0 * (1 - e)), p.id + "d"); break;
      }
      case "D": {
        const it = instOf(b, p), e = Object.assign(S.diode(v * it.isk, T.n * S.VT, 0.05, T.vz), { nodes: [nh(p.a), nh(p.b)], key: p.id });
        els.push(e); stress.push({ p, e, kind: "D" }); break;
      }
      case "Q": {
        const it = instOf(b, p), at = (ch) => nh(pins[T.pinout.indexOf(ch)]);
        const e = Object.assign(S.bjt(T.pol, T.is * it.isk, it.beta, 2, 80), { nodes: [at("C"), at("B"), at("E")], key: p.id });
        els.push(e); stress.push({ p, e, kind: "Q" });
        // junction capacitances (fixed, 示例值): they set the stage's upper cut-off through the Miller effect
        els.push({ t: "C", a: at("B"), b: at("E"), c: T.power ? 300e-12 : 25e-12, key: p.id + ":cbe" }, { t: "C", a: at("B"), b: at("C"), c: T.power ? 60e-12 : 4e-12, key: p.id + ":cbc" });
        break;
      }
      case "U": {
        const it = instOf(b, p), [p1, p2, p3, p4, p5, p6, p7] = pins.map(nh);
        const e = Object.assign(S.opamp({ vos: it.vos }), { nodes: [p3, p2, p6, p7, p4, nid(p.id + ":x"), p1, p5], key: p.id, dead: p.dmg === "dead" });
        els.push(e); stress.push({ p, e, kind: "U" }); break;
      }
      case "REG": {
        const at = (ch) => nh(pins[T.pinout.indexOf(ch)]);
        const e = Object.assign(S.regulator(v, T.iref, T.drop, { hs: 6, free: 65 }, p.hs, T.line), { nodes: [at("I"), T.pinout.includes("G") ? at("G") : at("A"), at("O")], key: p.id });
        e.off = !!(this.inst[p.id] && this.inst[p.id].off);
        els.push(e); stress.push({ p, e, kind: "REG" }); break;
      }
      default: break;
    }
  }
  const c = this.clips;
  // generator: EMF behind 50 Ω to earth
  if (this.gen.on && c.genOut) els.push({ t: "N", a: nh(c.genOut), b: -1, g: 1 / W.GEN.rs, v: (t, m) => (m === "dc" ? b.gen.offset : b.genWave(t)), key: "gen", ac: 1 });
  // oscilloscope inputs
  for (const ch of [1, 2]) {
    const h = c["ch" + ch]; if (!h) continue;
    const x10 = this.scope.probe(ch) === 10;
    G(nh(h), -1, 1 / (x10 ? 1e7 : 1e6), "scope" + ch); els.push({ t: "C", a: nh(h), b: -1, c: x10 ? 12e-12 : 15e-12, key: "scopec" + ch });
  }
  // multimeter between its leads
  if (c.dmmV && c.dmmCom) {
    if (this.dmm.jack === "mA") { if (this.dmm.fuse) { const e = { t: "G", a: nh(c.dmmV), b: nh(c.dmmCom), g: 1 / DMMI.shunt_mA, key: "dmmA" }; els.push(e); stress.push({ e, kind: "FUSE" }); } }
    else if (this.dmm.mode !== "OHM") G(nh(c.dmmV), nh(c.dmmCom), 1e-7, "dmmV");
  }
  // dual supply: each channel floating between its + and − terminals
  for (const ch of [1, 2]) {
    const hp = c["ps" + ch + "p"], hn = c["ps" + ch + "n"];
    if (!hp && !hn) continue;
    // switched off, a bench supply's output is its bleeder resistor and output capacitor (≈1 kΩ), not an open circuit
    if (!this.ps.on) { if (hp && hn) G(nh(hp), nh(hn), 1e-3, "ps" + ch + "off"); continue; }
    const st = this.ps.ch[ch];
    // CV: EMF behind 10 mΩ. When the current would pass the limit it switches to CC (a current source at the limit) and
    // back to CV once the load lets the voltage reach the setting — the supply's own control loop, one step behind
    const e = { t: "X", nodes: [hp ? nh(hp) : nid("ps" + ch + "p:open"), hn ? nh(hn) : nid("ps" + ch + "n:open")], key: "ps" + ch, mode: "CV", sgn: 1,
      f(vv, el) { const vd = vv[0] - vv[1], i = el.mode === "CV" ? (st.v - vd) / SUPPLY.rout : el.sgn * Math.max(1e-4, st.i) + (st.v - vd) * 1e-4; return [-i, i]; },
      modeCheck(el, vv) {
        const vd = vv[0] - vv[1], icv = (st.v - vd) / SUPPLY.rout, ilim = Math.max(1e-4, st.i), m0 = el.mode;
        if (el.mode === "CV" && Math.abs(icv) > ilim) { el.mode = "CC"; el.sgn = Math.sign(icv); }
        else if (el.mode === "CC" && el.sgn * (st.v - vd) <= 0) el.mode = "CV";
        return el.mode !== m0;
      } };
    e.accept = (el, vv) => { el.modeCheck(el, vv); };
    els.push(e); stress.push({ e, kind: "PS", ch });
  }
  if (this.ac.on && (c.acA || c.acB)) els.push({ t: "N", a: c.acA ? nh(c.acA) : nid("acA:open"), b: c.acB ? nh(c.acB) : nid("acB:open"), g: 1 / AC.rs,
    v: (t, m) => (m === "dc" ? 0 : AC.vrms * Math.SQRT2 * Math.sin(2 * Math.PI * AC.f * t)), key: "ac" });
  // nodes nobody else touches still get a voltage (a probe on an empty strip)
  for (const p of this.parts) for (const h of p.pins || [p.a, p.b]) nh(h);
  for (const h of Object.values(c)) nh(h);
  const ckt = new S.Circuit(idx.size, els);
  return { ckt, idx, net, nh, stress };
};

// keep the circuit, carrying state across a rebuild by element key and node name
P.circuit = function () {
  _init(this);
  const key = this.topoKey();
  if (this._sim && this._sim.key === key) return this._sim;
  const old = this._sim, nb = this.buildCircuit();
  nb.key = key;
  if (old) {
    const byKey = new Map(old.ckt.els.filter((e) => e.key).map((e) => [e.key, e]));
    for (const e of nb.ckt.els) {
      const o = e.key && byKey.get(e.key); if (!o) continue;
      if (e.t === "C" && o.t === "C") { e.vc = o.vc; e.ic = 0; }
      if (e.t === "L" && o.t === "L") { e.il = o.il; e.vl = 0; }
      if (e.t === "X" && o.t === "X" && o.vx !== undefined) { e.vx = o.vx; e.ix = 0; }
      if (e.t === "X" && o.t === "X" && o.mode !== undefined) { e.mode = o.mode; e.sgn = o.sgn; }
    }
    for (const [name, k] of nb.idx) { const ok = old.idx.get(name); if (ok !== undefined) nb.ckt.v[k] = old.ckt.v[ok]; }
    nb.ckt.t = this.t;
    nb.ckt._newton("tran", 1e-9, this.t, 200);              // consistent node voltages for the carried state
  } else {
    nb.ckt.dcop();
    nb.ckt.t = this.t;
  }
  return (this._sim = nb);
};

// advance the circuit from its present time by `span` seconds in steps of dt, sampling the probed nodes; returns the samples
P.advance = function (span, dt, probes) {
  const sim = this.circuit(), ck = sim.ckt, n = Math.max(1, Math.round(span / dt));
  dt = span / n;
  const ks = probes.map((h) => (h ? sim.nh(h) : null));
  const buf = probes.map(() => new Float64Array(n + 1));
  const acc = sim.stress.map(() => ({ a: 0, b: 0, mx: 0, mn: 0 }));
  const val = (k) => (k === null ? 0 : k < 0 ? 0 : ck.v[k]);
  for (let j = 0; j < ks.length; j++) buf[j][0] = val(ks[j]);
  for (let i = 1; i <= n; i++) {
    ck.step(dt);
    for (let j = 0; j < ks.length; j++) buf[j][i] = val(ks[j]);
    for (let s = 0; s < sim.stress.length; s++) {
      const st = sim.stress[s], e = st.e, A = acc[s];
      if (st.kind === "R" || st.kind === "FUSE") { const d = ck.vd(e.a, e.b); A.a += d * d * e.g * dt; A.b += d * e.g * dt; A.mx = Math.max(A.mx, Math.abs(d * e.g)); }
      else if (st.kind === "CP") { const d = ck.vd(e.a, e.b); A.a += d * dt; A.mn = Math.min(A.mn, d); A.mx = Math.max(A.mx, d); }
      else if (st.kind === "D") { const v = ck.volts(e.nodes), i = e.f(v, e)[0]; A.a += i * dt; A.b += Math.abs(i * (v[0] - v[1])) * dt; A.mx = Math.max(A.mx, Math.abs(i)); }
      else if (st.kind === "Q") { const v = ck.volts(e.nodes), cur = e.f(v, e); A.b += Math.abs(cur[0] * (v[0] - v[2])) * dt; A.a += cur[0] * dt; }
      else if (st.kind === "U") { const v = ck.volts(e.nodes); A.mn = Math.min(A.mn, v[3] - v[4]); A.a += (v[3] - v[4]) * dt; }
      else if (st.kind === "REG") { const v = ck.volts(e.nodes), i = Math.max(0, e.f(v, e)[0]); A.a += i * dt; A.b += Math.max(0, (v[0] - v[2]) * i) * dt; }
      else if (st.kind === "PS") { const v = ck.volts(e.nodes), i = -e.f(v, e)[0]; A.a += i * dt; A.b += (v[0] - v[1]) * dt; A.mx = Math.max(A.mx, Math.abs(i)); if (e.mode === "CC") A.mn = 1; }
    }
  }
  const T = n * dt;
  this.t = ck.t;
  this._win = { T, acc: acc.map((A) => ({ a: A.a / T, b: A.b / T, mx: A.mx, mn: A.mn })) };
  return { t0: ck.t - T, dt, buf };
};

// slow consequences on the wall clock: realDt seconds have passed while the last window's averages held
P.slow = function (realDt) {
  _init(this);
  // keep circuit time up with the wall clock: the scope's windows advance it only by a few screen widths, which at a fine
  // time base would leave a coupling capacitor charging for minutes. Run the rest of the elapsed time here, as finely as
  // the fastest source needs (at least 20 steps a period) within a step budget; if that budget can't hold, skip
  if (this.tranNeeded() && realDt > 0) {
    const fmax = this.srcF();
    // with no source of its own the circuit's time scale is unknown (an oscillator, a slow charge): step it as finely as
    // the scope does, which the student has set to see it
    const T = Math.min(realDt, 0.25), dt = fmax > 0 ? 1 / (fmax * 20) : Math.min(T / 50, this.scope.tdiv * 10 / 1000);
    if (T / dt <= 4000) this.advance(T, dt, []);
  }
  const sim = this._sim, w = this._win; if (!sim || !w) return [];
  const out = [], ev = (kind, p, text) => { const e = { t: Date.now(), kind, part: p && p.id, text }; this.events.push(e); out.push(e); };
  for (const ch of [1, 2]) if (!sim.stress.some((st) => st.kind === "PS" && st.ch === ch)) this.ps.read[ch] = { v: 0, i: 0, cc: false };
  sim.stress.forEach((st, s) => {
    const A = w.acc[s], p = st.p, T = p && PARTS[p.type], it = p && (this.inst[p.id] || (this.inst[p.id] = { temp: 25 }));
    if (st.kind === "R" && !p.dmg) {
      const pmax = T.pmax || 0.25;
      it.heat = (it.heat || 0) + (A.a / pmax - (it.heat || 0)) * Math.min(1, realDt / 3);
      if (it.heat > 2.5) { p.dmg = "open"; ev("burn", p, `${T.label} 电阻冒烟烧断了（功耗 ${A.a.toFixed(2)} W，额定 ${pmax} W）`); }
      else if (it.heat > 1.2 && !it.warned) { it.warned = true; ev("hot", p, `${T.label} 电阻烫手（功耗 ${A.a.toFixed(2)} W，超过额定 ${pmax} W）`); }
    } else if (st.kind === "CP" && !p.dmg) {
      // a sustained reverse voltage (the window's mean), not a one-step transient, is what bulges an electrolytic
      it.rev = Math.max(0, (it.rev || 0) + (A.a < -1.5 ? realDt : -realDt * 0.2));
      if (it.rev > 2) { p.dmg = "bulged"; ev("bulge", p, `${T.label} 电解电容鼓包了（极性接反，反向电压 ${(-A.a).toFixed(1)} V）`); }
      if (A.mx > T.vmax * 1.15) { it.over = (it.over || 0) + realDt; if (it.over > 2) { p.dmg = "bulged"; ev("bulge", p, `${T.label} 电解电容过压鼓包（${A.mx.toFixed(1)} V，耐压 ${T.vmax} V）`); } }
    } else if (st.kind === "D" && !p.dmg) {
      const imax = T.imax, iav = Math.abs(A.a);
      it.heat = (it.heat || 0) + (iav / imax - (it.heat || 0)) * Math.min(1, realDt / (T.led ? 0.5 : 2));
      if (it.heat > 2) { p.dmg = "open"; ev("burn", p, T.led ? `LED 烧了：电流 ${(iav * 1000).toFixed(0)} mA，没有限流电阻` : `${T.label} 过流烧断（${iav.toFixed(2)} A）`); }
    } else if (st.kind === "Q" && !p.dmg) {
      const pmax = T.pmax * (p.hs ? 10 : 1);
      it.heat = (it.heat || 0) + (A.b / pmax - (it.heat || 0)) * Math.min(1, realDt / 4);
      if (it.heat > 2) { p.dmg = "open"; ev("burn", p, `${T.label} 过热烧坏（功耗 ${A.b.toFixed(2)} W）`); }
      else if (it.heat > 1 && !it.warned) { it.warned = true; ev("hot", p, `${T.label} 很烫（功耗 ${A.b.toFixed(2)} W），${T.power ? "该装散热片" : "超过额定功耗"}`); }
    } else if (st.kind === "U" && !p.dmg) {
      if (A.mn < -0.7) { it.rev = (it.rev || 0) + realDt; if (it.rev > 0.5) { p.dmg = "dead"; ev("dead", p, "运放电源接反，芯片烧坏（摸上去烫手），换一片"); } }
    } else if (st.kind === "REG") {
      const rth = p.hs ? 6 + 4 : 65, tau = p.hs ? 20 : 6;
      it.temp += (25 + A.b * rth - it.temp) * Math.min(1, realDt / tau);
      st.e.lastP = A.b;
      // the first shutdown and recovery are reported; after that it just keeps cycling (counted), as a real one does
      if (!it.off && it.temp > 150) { it.off = true; it.cycles = (it.cycles || 0) + 1; if (it.cycles === 1) ev("thermal", p, `${T.label} 过热保护，输出关断（芯片温度 ${it.temp.toFixed(0)} °C，耗散 ${A.b.toFixed(1)} W）——要装散热片`); }
      else if (it.off && it.temp < 125) { it.off = false; if (it.cycles === 1) ev("thermal-on", p, `${T.label} 冷却后恢复输出，过一会儿又会关断（输出时有时无）`); }
      st.e.off = it.off;
    } else if (st.kind === "FUSE") {
      const i = Math.abs(A.b), d = this.dmm;
      const irms = Math.sqrt(Math.max(0, A.a * st.e.g));                     // I²t heats a fuse, not a microsecond spike
      d.fuseHeat += ((irms / DMMI.fuse_mA) ** 2 - d.fuseHeat) * Math.min(1, realDt / 0.3);
      d.lastI = A.b;
      if (d.fuse && d.fuseHeat > 1.5) { d.fuse = false; ev("fuse", null, `万用表 mA 档保险丝熔断（电流达 ${(irms * 1000).toFixed(0)} mA）——电流档用来测电压，或者串错了地方`); }
      void i;
    } else if (st.kind === "PS") {
      const r = this.ps.read[st.ch], set = this.ps.ch[st.ch];
      r.i = A.a; r.v = A.b; r.cc = A.mn === 1 || Math.abs(A.mx) >= set.i * 0.97;
    }
  });
  return out;
};

// a weight on the load cell (kg). Past 150 % of capacity the spring element yields: the zero shifts for good (示例值)
P.load = function (id, kg) {
  _init(this);
  const p = this.parts.find((q) => q.id === id), T = p && PARTS[p.type]; if (!T || T.kind !== "LC") return;
  p.kg = kg;
  if (kg > 1.5 * T.cap && !p.bent) {
    p.bent = true; p.over += 1.2e-3 * (kg / T.cap - 1.5);
    this.events.push({ t: Date.now(), kind: "bent", part: p.id, text: `称重传感器超载（${kg} kg，额定 ${T.cap} kg）：弹性体屈服，零点永久漂移，要重新调零、标定` });
  }
};
P.replaceFuse = function () { _init(this); this.dmm.fuse = true; this.dmm.fuseHeat = 0; this.dmm.fusesUsed++; this.events.push({ t: Date.now(), kind: "fuse-new", text: "换上了新保险丝" }); };

// ---------------------------------------------------------------- oscilloscope: time-domain acquisition
const SC = W.SCOPE;
P.acquireTran = function (scope) {
  const span = scope.tdiv * SC.divs_x, n = SC.points;
  // step: a thousandth of the screen, and at least 40 per period of the fastest source
  const fmax = this.srcF();
  let dt = span / 1000; if (fmax > 0) dt = Math.min(dt, 1 / (fmax * 40));
  const fper = this.srcPer();
  const W1 = Math.max(span * 1.5, isFinite(fper) ? Math.min(span + 1.2 / fper, span * 40) : 0);   // room for a trigger every sweep
  const steps = W1 / dt; if (steps > 6000) dt = W1 / 6000;
  const r = this.advance(W1, dt, [this.clips.ch1, this.clips.ch2]);
  const fn = (j) => { const b = r.buf[j]; return (t) => { const x = (t - r.t0) / r.dt, i = Math.max(0, Math.min(b.length - 2, Math.floor(x))), f = Math.max(0, Math.min(1, x - i)); return b[i] + (b[i + 1] - b[i]) * f; }; };
  return { f: [fn(0), fn(1)], t0: r.t0, t1: r.t0 + W1, buf: r.buf };
};

// ---------------------------------------------------------------- the meter: a reading integrates ~0.1 s of the circuit
P.meterRun = function () {
  const sim = this.circuit(), ck = sim.ckt;
  const save = { v: Float64Array.from(ck.v), t: ck.t, st: ck.els.map((e) => ({ vc: e.vc, ic: e.ic, il: e.il, vl: e.vl, vx: e.vx, ix: e.ix })) };
  const f0 = isFinite(this.srcPer()) ? Math.max(this.gen.on ? this.gen.freq : 0, this.ac.on ? AC.f : 0, ...this.parts.filter((p) => PARTS[p.type].kind === "OSC").map((p) => this.real[p.type])) : 0;
  const T = f0 > 0 ? Math.max(3 / f0, Math.min(0.06, 30 / f0)) : 0.02, dt = f0 > 0 ? Math.min(T / 600, 1 / (f0 * 60)) : T / 200;
  const h = this.clips;
  const r = this.advance(T, dt, [h.dmmV, h.dmmCom]);
  // put the circuit back: the meter's look does not move circuit time
  ck.v = save.v; ck.t = save.t; this.t = save.t; ck.els.forEach((e, i) => Object.assign(e, save.st[i]));
  const d = r.buf[0].map((x, i) => x - r.buf[1][i]);
  let s = 0, s2 = 0; for (const x of d) { s += x; s2 += x * x; }
  const mean = s / d.length, rms = Math.sqrt(Math.max(0, s2 / d.length - mean * mean));
  return { mean, acrms: rms };
};

// override the meter's reading on the time-domain path (and add current)
const M = Object.getPrototypeOf(new Bench({ seed: 1 }).dmm);
const readLinear = M.read;
M.read = function () {
  const b = this.b; _init(b);
  const hv = b.clips.dmmV, hc = b.clips.dmmCom;
  if (this.jack === "mA" && this.mode !== "DCA" && this.mode !== "ACA" && hv && hc) return { text: "----", warn: "红表笔插在 mA 孔：先换到 V Ω 孔再测电压电阻" };
  if (this.mode === "DCA" || this.mode === "ACA") {
    if (!hv || !hc) return { text: "0.000", value: 0, open: true };
    if (this.jack !== "mA") return { text: "0.000", value: 0, warn: "电流档：红表笔要插到 mA 孔" };
    if (!this.fuse) return { text: "0.000", value: 0, warn: "读数一直是 0：保险丝断了" };
    const m = b.meterRun(), I = (this.mode === "DCA" ? m.mean : m.acrms) / DMMI.shunt_mA;
    const rg = this.range === "AUTO" ? (DMMI.ranges_a.find((x) => Math.abs(I) < x * 0.95) || DMMI.ranges_a[2]) : this.range;
    const res = rg / W.DMM.counts;
    if (Math.abs(I) >= rg) return { text: "OL", over: true, range: rg, res, unit: "A" };
    const shown = Math.round((I + W.DMM.noise_dig * res * this.g()) / res) * res;
    return { text: (shown * 1000).toFixed(Math.max(0, Math.round(-Math.log10(res * 1000)))), value: shown, unit: "mA", range: rg, res, acc: Math.abs(shown) * DMMI.dca_pct / 100 + DMMI.dca_dig * res };
  }
  if (this.mode === "OHM") {
    if (b.ps.on && (b.clips.ps1p || b.clips.ps2p || b.clips.ps1n || b.clips.ps2n)) return { text: "----", warn: "电路带电不能测电阻" };
    return readLinear.call(this);
  }
  if (!b.tranNeeded() || !hv || !hc) return readLinear.call(this);
  const m = b.meterRun(), V = this.mode === "ACV" ? m.acrms : m.mean;
  const ranges = W.DMM.ranges_v;
  const rg = this.range === "AUTO" ? (ranges.find((r) => Math.abs(V) < r * 0.95) || ranges[ranges.length - 1]) : this.range;
  const res = rg / W.DMM.counts;
  if (Math.abs(V) >= rg) return { text: "OL", over: true, range: rg, res };
  const shown = Math.round((V + W.DMM.noise_dig * res * this.g()) / res) * res;
  const acc = this.mode === "ACV" ? Math.abs(shown) * W.DMM.acv_pct / 100 + W.DMM.acv_dig * res : Math.abs(shown) * W.DMM.dcv_pct / 100 + W.DMM.dcv_dig * res;
  return { text: shown.toFixed(Math.max(0, Math.round(-Math.log10(res)))), value: shown, range: rg, res, acc, over: false };
};

// ---------------------------------------------------------------- scope extras: FFT / THD, cursors, frequency response
const Sc = Object.getPrototypeOf(new Bench({ seed: 1 }).scope);
Sc.fft = function (c) {
  const a = this.last || this.acquire(), v = a.ch[c].v, n = v.length;
  // the whole screen, Hann-windowed and zero-padded to a power of two (第 215 轮: it used only the first 1024 of 2000 points,
  // so with a few periods on screen the fundamental's bins overlapped the 2nd harmonic's and a clean sine read 74 % THD)
  const N = 1 << Math.ceil(Math.log2(n)), re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < n; i++) re[i] = v[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = -2 * Math.PI / len;
    for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k), xr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi, xi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
      re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi;
    }
  }
  const df = 1 / (N * a.dt), mag = new Float64Array(N / 2);
  for (let k = 0; k < N / 2; k++) mag[k] = 2 * Math.hypot(re[k], im[k]) / (n * 0.5) / Math.SQRT2;   // V rms per bin (Hann)
  return { df, mag };
};
// total harmonic distortion of channel c with fundamental f0 (default: the generator's frequency), harmonics 2–9
Sc.thd = function (c, f0) {
  const F = this.fft(c); f0 = f0 || this.b.gen.freq;
  // ±2 bins around each line: the fundamental needs k ≥ 5 so its bins stay clear of the 2nd harmonic's (a few periods on screen)
  const peak = (f, k0) => { const k = Math.round(f / F.df); if (k < (k0 || 0) || k + 2 >= F.mag.length) return null; let s = 0; for (let j = k - 2; j <= k + 2; j++) s += F.mag[j] ** 2; return Math.sqrt(s / 1.5); };
  const a1 = peak(f0, 5); if (!a1) return null;
  let h = 0; for (let k = 2; k <= 9; k++) { const a = peak(f0 * k); if (a) h += a * a; }
  return { fund: a1, thd: Math.sqrt(h) / a1 };
};
// cursors: two time cursors and two voltage cursors in screen divisions; readout in seconds / volts
Sc.cursors = function (c, x1, x2, y1, y2) {
  const vd = this.ch[c].vdiv, dtx = this.tdiv;
  return { dt: Math.abs(x2 - x1) * dtx, f: x2 !== x1 ? 1 / (Math.abs(x2 - x1) * dtx) : null, dv: Math.abs(y2 - y1) * vd, v1: y1 * vd - this.ch[c].off, v2: y2 * vd - this.ch[c].off };
};
// frequency response between two holes: the generator swept, gain (dB) and phase (deg) at each frequency, as the bench's
// frequency-response analyser would measure (small-signal around the present operating point, with the instrument's noise)
P.bode = function (hin, hout, freqs) {
  // hout may be [h1, h2]: the response taken between two nodes (a differential output)
  const sim = this.circuit(), ck = sim.ckt, ki = sim.nh(hin), rnd = mulberry32(this.seed ^ 0x2545f491);
  const ko = Array.isArray(hout) ? sim.nh(hout[0]) : sim.nh(hout), ko2 = Array.isArray(hout) ? sim.nh(hout[1]) : -1;
  // linearise at the quiescent point (sources at their DC value), not at wherever the signal happens to be this instant
  const saveV = Float64Array.from(ck.v);
  ck._newton("dc", 0, ck.t, 200);
  const out = [];
  for (const f of freqs) {
    const r = ck.ac(2 * Math.PI * f); if (!r) { out.push({ f, db: null, ph: null }); continue; }
    const at = (k) => (k < 0 ? [0, 0] : [r.re[k], r.im[k]]), vi = at(ki), o1 = at(ko), o2 = at(ko2), vo = [o1[0] - o2[0], o1[1] - o2[1]];
    const gi = Math.hypot(vi[0], vi[1]), go = Math.hypot(vo[0], vo[1]);
    if (gi < 1e-12) { out.push({ f, db: null, ph: null }); continue; }
    const db = 20 * Math.log10(Math.max(go, 1e-12) / gi) + 0.02 * (2 * rnd() - 1);
    let ph = (Math.atan2(vo[1], vo[0]) - Math.atan2(vi[1], vi[0])) * 180 / Math.PI + 0.3 * (2 * rnd() - 1); ph = ((ph + 540) % 360) - 180;
    out.push({ f, db, ph });
  }
  ck.v = saveV;
  return out;
};

// node voltage now (DC side; used by checks)
P.voltsAt = function (h) { const sim = this.circuit(), k = sim.nh(h); return k < 0 ? 0 : sim.ckt.v[k]; };
// quiescent node voltages (sources at their DC value), the circuit state left as it was
P.dcVolts = function (holes) {
  const sim = this.circuit(), ck = sim.ckt, save = Float64Array.from(ck.v);
  ck._newton("dc", 0, ck.t, 200);
  const out = holes.map((h) => { const k = sim.nh(h); return k < 0 ? 0 : ck.v[k]; });
  ck.v = save; return out;
};

class BenchX extends Bench { constructor(opt) { super(opt); _init(this); } }
Object.assign(W, { SUPPLY, AC, DMMI, Bench: BenchX });
})(typeof window !== "undefined" ? window : globalThis);
