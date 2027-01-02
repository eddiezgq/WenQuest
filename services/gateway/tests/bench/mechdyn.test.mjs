// 力学热学台 · 装置（第 218 轮第二段）：气垫导轨、三线摆 / 扭摆、杨氏模量仪、弦音计、凯特摆
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const D = require("../../app/production/labkit/mechdyn.js");
const W = require("../../app/production/labkit/mechbench.js");
const make = (seed, mods) => W.make({ seed }, mods);

test("air track: with the air off a push scratches the track and nothing moves", () => {
  const M = make(2, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR");
  D.air.launch(M, m);
  assert.equal(m.st.run, null);
  assert.equal(M.B.events.filter((e) => e.kind === "scratch").length, 1);
});

test("air track: levelled, the gate times give a = F/(M+m); unlevelled, a carries g·sinθ", () => {
  const M = make(3, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR"), s = m.st, A = D.K.AIR;
  s.air = true; s.n = 3;
  const aOf = () => { D.air.launch(M, m); D.air.finish(M, m); const [e1, e2] = s.run.ev, v1 = A.D / e1.dt, v2 = A.D / e2.dt; return (v2 * v2 - v1 * v1) / (2 * (A.XB - A.XA)); };
  const tilted = aOf(), tilt = s.tilt; s.tilt = 0; const level = aOf(), { F, Mt } = D.air.masses(s);
  assert.ok(Math.abs(level - F / Mt) / (F / Mt) < 0.003, [level, F / Mt]);
  assert.ok(Math.abs(tilted - level - D.G * tilt * A.TILT) < 0.002, [tilted, level, tilt]);
});

test("air track: the drift test stands still only when levelled", () => {
  const M = make(4, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR"), s = m.st;
  s.air = true; D.air.drift(M, m); D.air.finish(M, m);
  assert.ok(Math.abs(D.air.xAt(m)[0] - 0.60) > 0.005);
  s.tilt = 0; D.air.drift(M, m); D.air.finish(M, m);
  assert.equal(D.air.xAt(m)[0], 0.60);
});

test("air track: collisions conserve momentum; equal gliders on the spring leave glider 1 too slow to time", () => {
  const M = make(5, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR"), s = m.st, A = D.K.AIR;
  s.air = true; s.tilt = 0; s.mode = "spring";
  D.air.launch(M, m); D.air.finish(M, m);
  assert.equal(s.run.ev.length, 2);                       // glider 1 nearly stops
  s.p2 = 1; D.air.launch(M, m); D.air.finish(M, m);
  const R = s.run, [e1, e2, e3] = R.ev, v = (e) => A.D / e.dt;
  assert.deepEqual(R.ev.map((e) => e.who), [1, 2, 1]);
  assert.equal(e3.g, "A");                                 // the lighter glider 1 comes back through A
  const p = R.m1 * v(e1), p2 = R.m2 * v(e2) - R.m1 * v(e3);
  assert.ok(Math.abs(p2 / p - 1) < 1e-9, p2 / p);
  assert.ok(Math.abs((v(e2) + v(e3)) / v(e1) - s.e) < 1e-9);
  s.mode = "velcro"; s.p2 = 0; D.air.launch(M, m); D.air.finish(M, m);
  const [, b2, b3] = s.run.ev; assert.equal(b2.dt, b3.dt);
});

test("air track: the force sensor's impulse equals m₁(v + v′)", () => {
  const M = make(6, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR"), s = m.st, A = D.K.AIR;
  s.air = true; s.tilt = 0; s.mode = "sensor";
  D.air.launch(M, m); D.air.finish(M, m);
  const R = s.run, [a, b] = R.ev, dp = R.m1 * (A.D / a.dt + A.D / b.dt);
  assert.ok(Math.abs(R.J / dp - 1) < 1e-9);
  let area = 0; for (let t = R.tc - 0.01; t < R.tc + A.TAU + 0.01; t += 1e-5) area += D.air.force(R, t) * 1e-5;
  assert.ok(Math.abs(area / R.J - 1) < 1e-3, area / R.J);
});

test("air track: a run lasts until the last flag has cleared its gate (slow glider 1 after a spring collision)", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const M = make(seed, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR"), s = m.st;
    s.air = true; s.tilt = 0; s.mode = "spring"; s.p2 = 1; D.air.launch(M, m); D.air.finish(M, m);
    assert.equal(D.air.shown(m).length, s.run.ev.length, seed);
  }
});

test("trifilar: the counted time gives back I₀ = ½m₀R_d²; a 12° swing lengthens the period by θ²/16", () => {
  const M = make(7, [{ id: "T", type: "trifilar" }]), m = M.mod("T"), s = m.st, T = D.K.TRI;
  s.swinging = true; s.cnt.state = "count"; s.cnt.t0 = M.t; s.cnt.T = D.tri.period(s); s.cnt.key = s.key();
  D.finishCounter(M, m);
  assert.equal(s.cnt.state, "done");
  const P = s.cnt.total / s.cnt.N, I = s.m0 * 9.8 * s.R * s.r * P * P / (4 * Math.PI ** 2 * s.H);
  assert.ok(Math.abs(I / (0.5 * s.m0 * T.RD ** 2) - 1) < 0.002, I);
  const small = D.tri.period(s); s.big = true; const big = D.tri.period(s), th = 12 * Math.PI / 180;
  assert.ok(Math.abs(big / small - (1 + th * th / 16) / (1 + (3 * Math.PI / 180) ** 2 / 16)) < 1e-12);
});

test("trifilar: the parallel-axis slope of I against d² is 2m_c", () => {
  const M = make(8, [{ id: "T", type: "trifilar" }]), s = M.mod("T").st, T = D.K.TRI;
  s.obj = "cyl"; const I = (xi) => { s.xi = xi; return D.tri.inertia(s).I; };
  assert.ok(Math.abs((I(3) - I(0)) / (T.XS[3] ** 2 - T.XS[0] ** 2) - 2 * s.mc) < 1e-12);
});

test("stopwatch: each press carries up to ±0.15 s of reaction, so one period is off by up to ~17%", () => {
  const M = make(9, [{ id: "T", type: "trifilar" }]), m = M.mod("T"), s = m.st; let worst = 0;
  for (let k = 0; k < 200; k++) { const P = D.tri.period(s); D.tri.press(M, m); M.t += P; D.tri.press(M, m); worst = Math.max(worst, Math.abs(s.sw.shown - P)); assert.ok(Math.abs(s.sw.shown - P) <= 0.305, s.sw.shown); }
  assert.ok(worst > 0.1, worst);
});

test("torsion pendulum: K from the tray and the standard cylinder, the sliders' mass from the T²–x² slope", () => {
  const M = make(10, [{ id: "K", type: "torsion" }]), s = M.mod("K").st, T = D.K.TOR, P2 = 4 * Math.PI ** 2;
  const per = (o, xi) => { s.obj = o; s.xi = xi || 0; return D.tor.period(s) / (1 + (3 * Math.PI / 180) ** 2 / 16); };
  const K = P2 * (s.mcy * T.DCY ** 2 / 8) / (per("cyl") ** 2 - per("tray") ** 2);
  assert.ok(Math.abs(K / s.k - 1) < 1e-9, K);
  const sl = (per("rod", 4) ** 2 - per("rod", 0) ** 2) / (T.XS[4] ** 2 - T.XS[0] ** 2);
  assert.ok(Math.abs(sl * s.k / (2 * P2) - s.msl) < 1e-9);
});

test("Young's modulus: preloaded, the successive difference gives back E; without preload the first increments are too big", () => {
  const M = make(11, [{ id: "Y", type: "youngs" }]), m = M.mod("Y"), s = m.st;
  const read = () => { const n = []; for (let i = 0; i <= 7; i++) { s.i = i; n.push(D.yng.n(M, m)); } s.i = 0; return n; };
  const raw = read();
  assert.ok(raw[1] - raw[0] > (raw[7] - raw[6]) * 1.15, raw);
  s.pre = true; const n = read(), dn = [0, 1, 2, 3].reduce((a, i) => a + n[i + 4] - n[i], 0) / 4;
  const d = M.sample.yw.reduce((a, x) => a + x, 0) / 3 / 1000;
  const E = 8 * 4 * 9.8 * s.L * s.D / (Math.PI * d * d * s.b * dn / 1000);
  assert.ok(Math.abs(E / s.E - 1) < 0.002, [E, s.E]);
});

test("Young's modulus: a knock on the optical lever starts a new series and shifts the reading", () => {
  const M = make(12, [{ id: "Y", type: "youngs" }]), m = M.mod("Y"), s = m.st;
  s.pre = true; D.yng.add(M, m, false); const a = D.yng.n(M, m), era = s.era;
  D.yng.remove(M, m); D.yng.add(M, m, true); const b = D.yng.n(M, m);
  assert.equal(s.era, era + 1);
  assert.ok(Math.abs(b - a) >= 0.9, [a, b]);
});

test("strain gauge: reads the elastic strain once zeroed; unloading reads a little higher on the scale", () => {
  const M = make(13, [{ id: "Y", type: "youngs" }]), m = M.mod("Y"), s = m.st;
  s.pre = true; assert.equal(D.yng.eps(M, m), s.sgz);
  s.zeroed = true; for (let i = 0; i < 4; i++) D.yng.add(M, m, false);
  const d = M.sample.yw.reduce((a, x) => a + x, 0) / 3 / 1000;
  assert.ok(Math.abs(D.yng.eps(M, m) - 4 * 9.8 / (s.E * Math.PI * d * d / 4) * 1e6) <= 0.5);
  D.yng.add(M, m, false); const up = D.yng.n(M, m); D.yng.add(M, m, false); D.yng.remove(M, m);
  assert.ok(Math.abs(D.yng.n(M, m) - up - D.K.YNG.HYST) < 1e-9);
});

test("sonometer: resonances at L = nλ/2 with v = √(T/μ); the window is narrow; over 50 N the string breaks", () => {
  const M = make(14, [{ id: "S", type: "sonometer" }]), m = M.mod("S"), s = m.st, half = D.son.v(s) / (2 * D.K.SON.F);
  for (let n = 1; n <= 4; n++) { s.L = n * half; const r = D.son.amp(s); assert.equal(r.n, n); assert.ok(r.a > 0.999); }
  s.L = 2 * half + 0.004; assert.ok(D.son.amp(s).a < 0.5);
  D.son.setM(M, m, 5.0); assert.equal(s.broken, false);
  D.son.setM(M, m, 5.5); assert.equal(s.broken, true);
  assert.equal(M.B.events.filter((e) => e.kind === "broken").length, 1);
  assert.equal(D.son.amp(s).a, 0);
});

test("sonometer: with the generator the resonance is at fₙ = nv/(2L)", () => {
  const M = make(15, [{ id: "S", type: "sonometer" }]), s = M.mod("S").st;
  s.gen = true; s.L = 0.5; s.f = 2 * D.son.v(s) / (2 * s.L);
  const r = D.son.amp(s); assert.equal(r.n, 2); assert.ok(r.a > 0.999);
});

test("Kater pendulum: Bessel's formula gives back g from any position near equal periods; T₁ = T₂ is reachable", () => {
  const M = make(16, [{ id: "K", type: "kater" }]), s = M.mod("K").st, th = 2 * Math.PI / 180, c = 1 + th * th / 16;
  let cross = null, prev = null;
  for (let k = 0; k <= 800; k++) { s.zm = Math.round((0.2 + k * 0.001) * 10000) / 10000; const d = D.kat.period(s, 1) - D.kat.period(s, 2); if (prev !== null && prev * d < 0 && !cross) cross = s.zm; prev = d; }
  assert.ok(cross && cross > 0.22 && cross < 0.98, cross);
  s.zm = cross; const T1 = D.kat.period(s, 1) / c, T2 = D.kat.period(s, 2) / c, h1 = D.kat.geo(s).zc - D.K.KAT.Z1;
  const g = 8 * Math.PI ** 2 / ((T1 * T1 + T2 * T2) / s.L + (T1 * T1 - T2 * T2) / (2 * h1 - s.L));
  assert.ok(Math.abs(g / s.g - 1) < 1e-9, g);
  assert.ok(Math.abs(T1 - T2) < 1e-3);
});

test("Kater pendulum: an askew knife scatters the counted time, a squared one repeats it", () => {
  const M = make(17, [{ id: "K", type: "kater" }]), m = M.mod("K"), s = m.st, runs = () => {
    const t = []; for (let k = 0; k < 4; k++) { s.swinging = true; Object.assign(s.cnt, { state: "count", t0: M.t, T: D.kat.period(s), key: s.key() }); D.kat.finish(M, m); t.push(s.cnt.total); } return t; };
  const a = runs(); assert.ok(Math.max(...a) - Math.min(...a) > 0.002, a);
  s.askew = false; const b = runs(); assert.ok(Math.max(...b) - Math.min(...b) < 1e-9, b);
});

test("Kater pendulum: the 0.2 mm fine adjustment can always bring |T₁ − T₂| under 1 ms (1 mm steps could not)", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = make(seed, [{ id: "K", type: "kater" }]).mod("K").st; let best = 1;
    for (let k = 0; k <= 4000; k++) { s.zm = Math.round((0.2 + k * 0.0002) * 10000) / 10000; best = Math.min(best, Math.abs(D.kat.period(s, 1) - D.kat.period(s, 2))); }
    assert.ok(best < 1e-3, [seed, best]);
  }
});

test("falling ball: the A→B time gives back η with the wall correction; a gate near the surface and a wall drop are biased", () => {
  const M = make(18, [{ id: "V", type: "viscometer" }]), m = M.mod("V"), s = m.st, V = D.K.VIS;
  s.ball = 2; s.ai = 2; D.vis.drop(M, m); const R = s.run, t = R.tB - R.tA, d = M.sample.sb[2].reduce((a, x) => a + x, 0) / 3 / 1000;
  const eta = (V.RHOS - D.vis.rho(s)) * 9.8 * d * d * t / (18 * V.L * (1 + 2.4 * d / V.D));
  assert.ok(Math.abs(eta / D.vis.eta(s) - 1) < 1e-4, [eta, D.vis.eta(s)]);
  s.ai = 0; D.vis.drop(M, m); const tn = s.run.tB - s.run.tA; assert.ok(tn < t * 0.99, [tn, t]);
  s.ai = 2; s.wall = true; D.vis.drop(M, m); assert.ok(s.run.tB - s.run.tA > t * 1.2);
});

test("falling ball: the laser gates show the ball slowing to its terminal speed; 10 °C warmer roughly halves η", () => {
  const M = make(19, [{ id: "V", type: "viscometer" }]), m = M.mod("V"), s = m.st, V = D.K.VIS;
  D.vis.drop(M, m); const L = s.run.laser, v = []; for (let i = 1; i < L.length; i++) v.push((V.LASER[i] - V.LASER[i - 1]) / (L[i] - L[i - 1]));
  for (let i = 1; i < v.length; i++) assert.ok(v[i] <= v[i - 1] + 1e-12);
  assert.ok(v[0] > 1.2 * v[v.length - 1] && Math.abs(v[v.length - 1] / D.vis.vt(M, s) - 1) < 0.01, v);
  const e20 = D.vis.eta(s); s.T = 30; assert.ok(D.vis.eta(s) / e20 > 0.4 && D.vis.eta(s) / e20 < 0.55);
});

const calRun = (seed, slow) => {
  const M = make(seed, [{ id: "C", type: "calorimeter" }]), m = M.mod("C"), s = m.st, pts = [];
  D.cal.addWater(M, m); s.heat = true; for (let i = 0; i < 3000; i++) M.step(0.1);
  s.clock = 0; for (let i = 0; i < 600; i++) { M.step(0.1); if (i % 100 === 99) pts.push([s.clock, s.tw]); }
  D.cal.drop(M, m, slow); for (let i = 0; i < 3600; i++) { M.step(0.1); if (i % 100 === 99) pts.push([s.clock, s.tw]); }
  const fit = (a, t) => { const n = a.length, mx = a.reduce((q, p) => q + p[0], 0) / n, my = a.reduce((q, p) => q + p[1], 0) / n, k = a.reduce((q, p) => q + (p[0] - mx) * (p[1] - my), 0) / a.reduce((q, p) => q + (p[0] - mx) ** 2, 0); return my + k * (t - mx); };
  const T1 = fit(pts.filter((p) => p[0] < s.t0), s.t0), Tf = fit(pts.filter((p) => p[0] >= s.t0 + 120), s.t0), mx = Math.max(...pts.map((p) => p[1]));
  const cc = (T) => (s.mw * 4.18 + s.mc * 0.9) * (T - T1) / (s.ms[s.samp] * (s.tb - T));
  return { s, M, c: cc(Tf), cn: cc(mx) };
};

test("calorimeter: extrapolating the cooling line back to the drop gives c within 1%; the highest reading gives it too small", () => {
  for (const seed of [20, 21, 22]) { const { s, c, cn } = calRun(seed, false); assert.ok(Math.abs(c / s.c.cu - 1) < 0.01, [c, s.c.cu]); assert.ok(cn < c * 0.995, [cn, c]); }
});

test("calorimeter: a slow drop cools the sample on the way and c comes out smaller", () => {
  const f = calRun(23, false), sl = calRun(23, true);
  assert.ok(sl.c < f.c * 0.97, [sl.c, f.c]);
  assert.equal(sl.M.B.events.filter((e) => e.kind === "warn").length, 1);
});

const conRun = (seed, pressed) => {
  const M = make(seed, [{ id: "C", type: "conductivity" }]), m = M.mod("C"), s = m.st, C = D.K.CON;
  s.pressed = pressed; s.heat = true; let early = null;
  for (let i = 0; i < 9000; i++) { M.step(1); if (i === 1500) early = [D.con.E(s, "e1"), D.con.E(s, "e2")]; }
  const E1 = D.con.E(s, "e1"), E2 = D.con.E(s, "e2"), steady = D.con.steady(s);
  s.phase = "reheat"; for (let i = 0; i < 4000 && D.con.E(s, "e2") < E2 + 0.4; i++) M.step(1);
  s.phase = "cool"; const pts = []; for (let i = 0; i < 3000; i++) { M.step(1); if (i % 30 === 0) pts.push([s.clock, D.con.E(s, "e2")]); }
  const rateAt = (e) => { const a = pts.filter((p) => Math.abs(p[1] - e) <= 0.15), n = a.length, mx = a.reduce((q, p) => q + p[0], 0) / n, my = a.reduce((q, p) => q + p[1], 0) / n; return -a.reduce((q, p) => q + (p[0] - mx) * (p[1] - my), 0) / a.reduce((q, p) => q + (p[0] - mx) ** 2, 0); };
  const lam = (e1, e2) => s.mp * 385 * rateAt(e2) * (C.RP + 2 * C.HP) / (2 * C.RP + 2 * C.HP) * C.HB / ((e1 - e2) * Math.PI * C.RB ** 2);
  return { s, steady, lam: lam(E1, E2), lamEarly: lam(...early) };
};

test("steady-state method: λ from E₁, E₂ and the cooling slope at E₂ comes within 5% (the EMF is not quite linear); early readings give it small", () => {
  const r = conRun(24, true);
  assert.ok(r.steady);
  assert.ok(Math.abs(r.lam / r.s.lam - 1) < 0.05, [r.lam, r.s.lam]);
  assert.ok(r.lamEarly < r.lam * 0.9, [r.lamEarly, r.lam]);
});

test("steady-state method: a loose sample (air layer) makes λ come out small", () => {
  const a = conRun(25, true), b = conRun(25, false);
  assert.ok(b.lam < a.lam * 0.9, [b.lam, a.lam]);
});

test("benchlabs.js loads (no clashing names) and carries every J1 lab", () => {
  globalThis.WQMECH = W; globalThis.WQMECHDYN = D;
  require("../../app/production/labkit/benchlabs.js");
  for (const k of ["J1-1", "J1-2", "J1-3", "J1-4", "J1-5", "J1-6", "J1-7", "J1-8", "J1-9"]) assert.ok(globalThis.WQBENCHLABS[k], k);
});
