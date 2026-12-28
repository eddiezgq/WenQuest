// WenQuest bench circuit engine (第 214 轮): DC operating point, transient (trapezoidal integration, Newton iterations) and
// small-signal AC analysis on the nodal equations, for whatever the student wired on the breadboard. bench.js builds the
// element list from the parts, leads and instruments; this file only solves.
//
// Elements (each with terminal nodes; index −1 is earth):
//   linear:   {t:"G", a, b, g}  conductance          {t:"I", a, b, i(t)}  current a→b inside the element (injects into b)
//             {t:"N", a, b, g, v(t)} Norton source: EMF v(t) (a positive) behind 1/g
//             {t:"C", a, b, c} capacitor              {t:"L", a, b, l} inductor (DC resistance as a separate G)
//   device:   {t:"X", nodes:[...], f(v, s) → currents leaving each node into the device, dyn?: state update}
// All currents in A, voltages in V, time in s. Nonlinear devices give currents as functions of their terminal voltages;
// the Jacobian is taken numerically. Newton steps are limited so exponential junctions converge.
(function (root) {
"use strict";

function lu(A, n) {            // in-place LU with partial pivoting; returns pivot array or null
  const p = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    let m = k, best = Math.abs(A[k * n + k]);
    for (let i = k + 1; i < n; i++) { const v = Math.abs(A[i * n + k]); if (v > best) { best = v; m = i; } }
    if (best < 1e-300) return null;
    p[k] = m;
    if (m !== k) for (let j = 0; j < n; j++) { const t = A[k * n + j]; A[k * n + j] = A[m * n + j]; A[m * n + j] = t; }
    const d = A[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const f = (A[i * n + k] /= d);
      if (f !== 0) for (let j = k + 1; j < n; j++) A[i * n + j] -= f * A[k * n + j];
    }
  }
  return p;
}
function luSolve(A, p, b, n) {
  for (let k = 0; k < n; k++) { const m = p[k]; if (m !== k) { const t = b[k]; b[k] = b[m]; b[m] = t; } }
  for (let i = 1; i < n; i++) { let s = b[i]; for (let j = 0; j < i; j++) s -= A[i * n + j] * b[j]; b[i] = s; }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= A[i * n + j] * b[j]; b[i] = s / A[i * n + i]; }
  return b;
}

const GMIN = 1e-9;            // leakage of every node to earth (1 GΩ): a floating circuit still has a level

class Circuit {
  // nodes: number of unknown nodes; els: element list
  constructor(n, els) {
    this.n = n; this.els = els;
    this.nonlinear = els.some((e) => e.t === "X");
    this.v = new Float64Array(n);            // present node voltages
    this.t = 0;
    for (const e of els) { if (e.t === "C") { e.vc = 0; e.ic = 0; } if (e.t === "L") { e.il = 0; e.vl = 0; } if (e.t === "X" && e.init) e.init(e); }
  }
  // assemble and solve one Newton iteration; mode: "dc" | "tran"; dt for tran
  _assemble(mode, dt, t, v, G, I) {
    const n = this.n; G.fill(0); I.fill(0);
    const g2 = (a, b, g) => { if (a >= 0) G[a * n + a] += g; if (b >= 0) G[b * n + b] += g; if (a >= 0 && b >= 0) { G[a * n + b] -= g; G[b * n + a] -= g; } };
    const inj = (a, i) => { if (a >= 0) I[a] += i; };
    for (let k = 0; k < n; k++) G[k * n + k] += GMIN + (this._gextra || 0);
    for (const e of this.els) {
      switch (e.t) {
        case "G": g2(e.a, e.b, e.g); break;
        case "I": { const i = typeof e.i === "function" ? e.i(t, mode) : e.i; inj(e.a, -i); inj(e.b, i); break; }
        case "N": { const vv = typeof e.v === "function" ? e.v(t, mode) : e.v; g2(e.a, e.b, e.g); inj(e.a, e.g * vv); inj(e.b, -e.g * vv); break; }
        case "C":
          if (mode === "tran") { const g = 2 * e.c / dt, j = g * e.vc + e.ic; g2(e.a, e.b, g); inj(e.a, j); inj(e.b, -j); }
          break;
        case "L":
          if (mode === "tran") { const g = dt / (2 * e.l), j = e.il + g * e.vl; g2(e.a, e.b, g); inj(e.a, -j); inj(e.b, j); }
          else g2(e.a, e.b, 1e6);                                   // DC: an inductor is a short (its resistance is a separate G)
          break;
        case "X": {
          const nd = e.nodes, m = nd.length, vt = new Float64Array(m);
          for (let k = 0; k < m; k++) vt[k] = nd[k] >= 0 ? v[nd[k]] : 0;
          const i0 = e.f(vt, e, mode, dt, t), J = new Float64Array(m * m);
          for (let j = 0; j < m; j++) {
            if (nd[j] < 0) continue;
            const h = 1e-6 * Math.max(1, Math.abs(vt[j])), keep = vt[j];
            vt[j] = keep + h; const ip = e.f(vt, e, mode, dt, t); vt[j] = keep;
            for (let k = 0; k < m; k++) J[k * m + j] = (ip[k] - i0[k]) / h;
          }
          for (let k = 0; k < m; k++) {
            if (nd[k] < 0) continue;
            let s = i0[k];
            for (let j = 0; j < m; j++) if (nd[j] >= 0) { const d = J[k * m + j]; if (d !== 0) { G[nd[k] * n + nd[j]] += d; s -= d * vt[j]; } }
            I[nd[k]] -= s;
          }
          break;
        }
        default: break;
      }
    }
  }
  _resid(mode, dt, t, v, G, I) {        // KCL residual |G·v − I| at v (the linearisation is exact at its own point)
    this._assemble(mode, dt, t, v, G, I);
    const n = this.n; let r = 0;
    for (let i = 0; i < n; i++) { let s = -I[i]; for (let j = 0; j < n; j++) s += G[i * n + j] * v[j]; r += s * s; }
    return Math.sqrt(r);
  }
  _newton(mode, dt, t, maxIt = 60) {
    const n = this.n; if (!n) return true;
    const G = new Float64Array(n * n), I = new Float64Array(n), v = Float64Array.from(this.v);
    let r0 = this.nonlinear ? this._resid(mode, dt, t, v, G, I) : 0;
    for (let it = 0; it < (this.nonlinear ? maxIt : 1); it++) {
      if (!this.nonlinear) this._assemble(mode, dt, t, v, G, I);
      const p = lu(G, n); if (!p) return false;
      const x = luSolve(G, p, Float64Array.from(I), n);
      if (!this.nonlinear) { this.v = x; return true; }
      const d = new Float64Array(n); let big = 0;
      for (let k = 0; k < n; k++) { d[k] = x[k] - v[k]; big = Math.max(big, Math.abs(d[k])); }
      let lam = big > 5 ? 5 / big : 1, cand = new Float64Array(n), r1 = 0;
      for (let h = 0; h < 12; h++) {                       // damped step: back off while the residual grows
        for (let k = 0; k < n; k++) cand[k] = v[k] + lam * d[k];
        r1 = this._resid(mode, dt, t, cand, G, I);
        if (r1 <= r0 * (1 - 1e-4 * lam) || r1 < 1e-12) break;
        lam /= 2;
      }
      let worst = 0;
      for (let k = 0; k < n; k++) { worst = Math.max(worst, Math.abs(cand[k] - v[k]) / (1e-3 + Math.abs(cand[k]))); v[k] = cand[k]; }
      r0 = r1;                                             // G, I now hold the linearisation at the new point
      if (worst < 1e-7 || r1 < 1e-11) { this.v = v; return true; }
    }
    return r0 < 1e-6 ? ((this.v = v), true) : false;
  }
  // DC operating point: capacitors open, inductors shorted, sources at their DC value; gmin stepping if needed
  dcop() {
    this.v.fill(0);
    let ok = this._newton("dc", 0, 0, 200);
    for (let k = 0; k < 6; k++) {                 // devices with modes (a supply in CV / CC) settle them at the operating point
      const before = this.els.map((e) => e.mode).join();
      for (const e of this.els) if (e.t === "X" && e.mode !== undefined && e.accept) e.accept(e, this.volts(e.nodes), 0, "dc");
      if (this.els.map((e) => e.mode).join() === before) break;
      ok = this._newton("dc", 0, 0, 200);
    }
    if (!ok) {
      for (const e of this.els) if (e.t === "X" && e.soft) e.soft = 1;
      for (const s of [1e-2, 1e-4, 1e-6, 1e-8, 0]) { this._gextra = s; ok = this._newton("dc", 0, 0, 200); }
      this._gextra = 0;
    }
    // initial state of the dynamic elements
    for (const e of this.els) {
      if (e.t === "C") { e.vc = this.vd(e.a, e.b); e.ic = 0; }
      if (e.t === "L") { e.vl = 0; e.il = this.vd(e.a, e.b) * 1e6; }
      if (e.t === "X" && e.accept) e.accept(e, this.volts(e.nodes), 0, "dc");
    }
    this.t = 0; this.ok = ok;
    return ok;
  }
  vd(a, b) { return (a >= 0 ? this.v[a] : 0) - (b >= 0 ? this.v[b] : 0); }
  volts(nodes) { return nodes.map((k) => (k >= 0 ? this.v[k] : 0)); }
  // advance one step of dt from this.t (sub-stepping when Newton does not converge)
  step(dt, depth = 0) {
    const save = Float64Array.from(this.v);
    if (this._newton("tran", dt, this.t + dt)) {
      for (let k = 0; k < 3; k++) {              // a device that changes mode at this step (supply CV → CC) re-solves it
        let changed = false;
        for (const e of this.els) if (e.modeCheck && e.modeCheck(e, this.volts(e.nodes))) changed = true;
        if (!changed || !this._newton("tran", dt, this.t + dt)) break;
      }
      this._accept(dt); return true;
    }
    this.v = save;
    if (depth >= 8) { this._newton("tran", dt, this.t + dt, 200); this._accept(dt); this.stuck = (this.stuck || 0) + 1; return false; }
    return this.step(dt / 2, depth + 1) && this.step(dt / 2, depth + 1);
  }
  _accept(dt) {
    this.t += dt;
    for (const e of this.els) {
      if (e.t === "C") { const vn = this.vd(e.a, e.b), g = 2 * e.c / dt; e.ic = g * (vn - e.vc) - e.ic; e.vc = vn; }
      if (e.t === "L") { const vn = this.vd(e.a, e.b), g = dt / (2 * e.l); e.il = e.il + g * (e.vl + vn); e.vl = vn; }
      if (e.t === "X" && e.accept) e.accept(e, this.volts(e.nodes), dt, "tran");
    }
  }
  // small-signal AC at angular frequency w around the present operating point; drive: element marked ac:1 (EMF 1 V)
  ac(w) {
    const n = this.n; if (!n) return { re: new Float64Array(0), im: new Float64Array(0) };
    const N2 = 2 * n, A = new Float64Array(N2 * N2), b = new Float64Array(N2);
    const put = (i, j, re, im) => { A[i * N2 + j] += re; A[i * N2 + j + n] -= im; A[(i + n) * N2 + j] += im; A[(i + n) * N2 + j + n] += re; };
    const y2 = (a, c, re, im) => { if (a >= 0) put(a, a, re, im); if (c >= 0) put(c, c, re, im); if (a >= 0 && c >= 0) { put(a, c, -re, -im); put(c, a, -re, -im); } };
    for (let k = 0; k < n; k++) put(k, k, GMIN, 0);
    for (const e of this.els) {
      switch (e.t) {
        case "G": y2(e.a, e.b, e.g, 0); break;
        case "N": y2(e.a, e.b, e.g, 0); if (e.ac) { if (e.a >= 0) b[e.a] += e.g; if (e.b >= 0) b[e.b] -= e.g; } break;
        case "C": y2(e.a, e.b, 0, w * e.c); break;
        case "L": { const d = (w * e.l) ** 2; y2(e.a, e.b, 1e-30, -(w * e.l) / Math.max(d, 1e-300)); break; }
        case "X": {
          const nd = e.nodes, m = nd.length, vt = Float64Array.from(this.volts(nd));
          const i0 = e.f(vt, e, "ac", 0, this.t);
          for (let j = 0; j < m; j++) {
            if (nd[j] < 0) continue;
            const h = 1e-6 * Math.max(1, Math.abs(vt[j])), keep = vt[j]; vt[j] = keep + h; const ip = e.f(vt, e, "ac", 0, this.t); vt[j] = keep;
            for (let k = 0; k < m; k++) if (nd[k] >= 0) put(nd[k], nd[j], (ip[k] - i0[k]) / h, 0);
          }
          if (e.acY) e.acY(e, w, put);                                 // a device's own reactive parts (op-amp pole)
          break;
        }
        default: break;
      }
    }
    const p = lu(A, N2); if (!p) return null;
    const x = luSolve(A, p, b, N2);
    return { re: x.subarray(0, n), im: x.subarray(n, N2) };
  }
}

// ---------------------------------------------------------------- device models (currents leaving each node into the device)
const VT = 0.025852;
const lexp = (x) => (x < 40 ? Math.exp(x) : Math.exp(40) * (1 + x - 40));     // limited exponential
function diode(Is, nVt, Rs, vz) {             // nodes [anode, cathode]; optional reverse breakdown at vz (zener)
  return {
    t: "X", f(v) {
      const vd = v[0] - v[1];
      let i = Is * (lexp(vd / nVt) - 1) + 1e-9 * vd;
      if (vz) i -= Is * 1e3 * lexp((-vd - vz) / (nVt * 0.6));
      if (Rs) i = i / (1 + Math.abs(i) * Rs / Math.max(nVt, Math.abs(vd)));
      return [i, -i];
    },
  };
}
// Ebers–Moll transport model with Early effect; nodes [c, b, e]; pol +1 NPN, −1 PNP
function bjt(pol, Is, bf, br, va) {
  return {
    t: "X", f(v) {
      const vbe = pol * (v[1] - v[2]), vbc = pol * (v[1] - v[0]), vce = vbe - vbc;
      const icc = Is * (lexp(vbe / VT) - 1), iec = Is * (lexp(vbc / VT) - 1);
      const ic = (icc - iec) * (1 + Math.max(-0.5, vce) / va) - iec / br;
      const ib = icc / bf + iec / br + 1e-12 * vbe;
      return [pol * ic, pol * ib, -pol * (ic + ib)];
    },
  };
}
// general-purpose op-amp (741 class); nodes [in+, in−, out, v+, v−, x(internal), null1?, null5?]
// offset voltage p.vos; the offset-null pins (1 and 5) each sit behind 1 kΩ at V− + 0.5 V inside; the difference of the
// currents drawn from them shifts the offset (33 mV/mA), so a 10 kΩ pot across them with its wiper on V− trims it out
function opamp(p = {}) {
  const A0 = p.A0 || 2e5, gbw = p.gbw || 1e6, sr = p.sr || 0.5e6, ro = p.ro || 75, rin = p.rin || 2e6, hd = p.headroom || 1.5, vos = p.vos || 0;
  const rx = 1e6, gm = A0 / rx, cx = A0 / (2 * Math.PI * gbw * rx), imax = sr * cx;
  const el = {
    t: "X", cx, vx: 0, ix: 0,
    f(v, e, mode, dt) {
      const [vp, vn, vo, vcc, vee, x] = v, m = v.length;
      const on = vcc - vee > 4 && !e.dead, mid = (vcc + vee) / 2;
      const out = new Array(m).fill(0);
      out[0] = (vp - vn) / rin; out[1] = -out[0];                // input resistance
      if (vcc - vee > 4) { out[0] += 80e-9; out[1] += 80e-9; }    // input bias current (741 ≈ 80 nA): what walks an integrator to the rail
      let trim = 0;
      if (m >= 8) {
        const ref = vee + 0.5, i1 = (v[6] - ref) / 1e3, i5 = (v[7] - ref) / 1e3;
        out[6] = i1; out[7] = i5; out[4] -= i1 + i5;
        trim = 33 * (i5 - i1);
      }
      const vd = vp - vn + vos + trim + (e.nz || 0);
      if (!on) { out[5] = (x - mid) / rx; out[2] = (vo - mid) / 1e4; out[3] += -out[2]; return out; }   // unpowered: the output stage's junctions, ~10 kΩ
      const ixx = imax * Math.tanh(gm * vd / imax);
      let ic = 0;
      if (mode === "tran") { const g = 2 * e.cx / dt; ic = g * (x - e.vx) - e.ix; }
      out[5] = (x - mid) / rx - ixx + ic;                        // internal node: gain stage + dominant pole
      if (x > vcc) out[5] += (x - vcc) * 1e-3; else if (x < vee) out[5] += (x - vee) * 1e-3;   // it saturates at the rails, no wind-up
      const hi = vcc - hd, lo = vee + hd, span = (hi - lo) / 2, c = (hi + lo) / 2;
      const vt = c + span * Math.tanh((x - c) / span);           // output can only swing to within the headroom of the rails
      const io = (vo - vt) / ro;                                 // current leaving the output node into the device
      out[2] = io; e.io = io;
      const iq = Math.max(0, vcc - vee) / 14e3;                  // quiescent current rail to rail (≈1.7 mA at ±12 V), as a load: a
                                                                 // floating rail then settles instead of being driven to megavolts
      out[3] += iq + Math.max(0, -io); out[4] += -iq - Math.max(0, io);  // the output current comes from one of the rails
      return out;
    },
    accept(e, v, dt, mode) {
      const x = v[5];
      e.nz = mode === "tran" ? 2e-5 * (Math.random() - 0.5) : 0;      // input noise, ~10 µV: an oscillator starts from it
      if (mode === "tran") { const g = 2 * e.cx / dt; e.ix = g * (x - e.vx) - e.ix; } else e.ix = 0;
      e.vx = x;
    },
    acY(e, w, put) { const k = e.nodes[5]; if (k >= 0) put(k, k, 0, w * e.cx); },
  };
  return el;
}
// three-terminal regulator; nodes [in, ref(gnd or adj), out]; vref 5 (7805) or 1.25 (LM317); thermal model with heatsink
function regulator(vref, iref, drop, rth, hs, line = 0.0015) {
  // the output is held at vref above the reference pin through 50 mΩ, or at the input minus the dropout if that is lower.
  // The pass transistor only sources: three modes switched step by step like the bench supply's CV / CC (smooth limits
  // with no slope would stall Newton): REG, LIM (short-circuit current 1.6 A), CUT (the load is pulling the output up)
  const rout = 0.05, ilim = 1.6;
  const sp = (x, k) => (x > 30 / k ? x : Math.log1p(Math.exp(k * x)) / k);
  const target = (v) => { const [vi, vr, vo] = v, a = vr + vref + line * (vi - vo - 5), b = vi - drop; return a - sp(a - b, 40); };
  return {
    t: "X", tj: 25, off: false, pw: 0, mode: "REG",
    f(v, e) {
      const vo = v[2], vt = target(v);
      let i = e.mode === "REG" ? (vt - vo) / rout : e.mode === "LIM" ? ilim + (vt - vo) * 1e-3 : (vt - vo) * 1e-6;
      if (e.off) i = (vt - vo) * 1e-6;
      return [i + iref, -iref, -i];
    },
    modeCheck(e, v) {
      const m0 = e.mode, vt = target(v), want = (vt - v[2]) / rout;
      if (e.mode === "REG") { if (want > ilim) e.mode = "LIM"; else if (want < -1e-3) e.mode = "CUT"; }
      else if (e.mode === "LIM") { if (want < ilim) e.mode = "REG"; }
      else if (want > 0) e.mode = "REG";
      return e.mode !== m0;
    },
    accept(e, v) { e.modeCheck(e, v); },
  };
}

const API = { Circuit, lu, luSolve, diode, bjt, opamp, regulator, VT };
if (typeof module !== "undefined" && module.exports) module.exports = API;
root.WQSIM = API;
})(typeof window !== "undefined" ? window : globalThis);
