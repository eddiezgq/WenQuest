// WenQuest electronics bench — what each E1 / E2 lab checks (第 214 轮). The scenario (machine_labs.yaml) carries the
// parts, the instruments, the circuit variants as schematics, the record table and the tasks; this file carries the truth
// behind them: which instrument lead must sit where for a condition, and what the results should come to — theory with
// this student's real part values (each box differs within tolerance, 示例值), or the student's own recorded rows.
(function (root) {
"use strict";
const L = {};
const net = (ctx) => ctx.B.nets();
// the meter's leads across two nets of a matched variant (either polarity; a reversed lead reads negative, as on a bench)
function meterAcross(ctx, variant, n1, n2) {
  const m = ctx.match(variant); if (!m.ok) return `电路不是这一步要求的接法：${m.why}`;
  const N = net(ctx), c = ctx.B.clips;
  if (!c.dmmV || !c.dmmCom) return "万用表两支表笔都要接上";
  const a = N(c.dmmV), b = N(c.dmmCom), x = m.map[n1], y = m.map[n2];
  if (!((a === x && b === y) || (a === y && b === x))) return "表笔没有接在要测的两点上";
  return null;
}
const noCC = (ctx) => ([1, 2].some((k) => ctx.B.ps.on && ctx.B.ps.read[k].cc) ? "有一路电源进了 CC（被短路或过载），先查接线" : null);
const par = (a, b) => (a * b) / (a + b);

// ======================================================================== E1-1 叠加定理与戴维南定理（直流）
L["E1-1"] = {
  conds: {
    va: (ctx, sn) => noCC(ctx) || meterAcross(ctx, "both", "a", "gnd") || (sn.dmm.mode === "DCV" ? null : "万用表打到直流电压档"),
  },
  checks: {
    psset: ({ B }) => B.ps.on && Math.abs(B.ps.ch[1].v - 12) < 0.051 && Math.abs(B.ps.ch[2].v - 6) < 0.051 && B.ps.ch[1].i <= 0.2 && B.ps.ch[2].i <= 0.2 && B.ps.ch[1].i >= 0.02 && B.ps.ch[2].i >= 0.02,
    superpos: (ctx) => { const a = ctx.val("both", "x"), b = ctx.val("e1", "x"), c = ctx.val("e2", "x"); return a != null && b != null && c != null && Math.abs(b + c - a) <= 0.01 * Math.abs(a) + 0.01; },
  },
  results(ctx) {
    const B = ctx.B, r = (k) => B.real[k], R1 = r("R1k"), R2 = r("R2k2"), R3 = r("R470");
    const E1 = B.ps.ch[1].v, E2 = B.ps.ch[2].v;
    const b = ctx.val("e1", "x"), c = ctx.val("e2", "x");
    const uoc = (E1 / R1 + E2 / R2) / (1 / R1 + 1 / R2), isc = (E1 / R1 + E2 / R2) * 1000, req = par(R1, R2);
    return {
      sum: b != null && c != null ? { v: b + c, tol: 0.005, hint: "U_A' + U_A''（用你自己表里的两行）" } : { v: null, why: "先记 E1、E2 单独作用的两行" },
      uoc: { v: uoc, tol: 0.01 * uoc, hint: "断开负载后 A 点对地电压" },
      isc: { v: isc, tol: 0.015 * isc, hint: "A 点对地短路的电流（mA）" },
      req: { v: req, tol: 0.015 * req, hint: "R_eq = U_oc / I_sc，也可除源后用欧姆表量" },
      ul: { v: uoc * R3 / (req + R3), tol: 0.01 * uoc, hint: "戴维南等效电路接 470 Ω：U_oc·R_L/(R_eq+R_L)" },
    };
  },
  explain(ctx, w) {
    const a = ctx.val("both", "x"), lv = ctx.val("load", "x");
    return `叠加：U_A' + U_A'' = ${w.sum.v.toFixed(3)} V，实测共同作用 U_A = ${a != null ? a.toFixed(3) : "—"} V。戴维南：R_eq = R1∥R2 = ${w.req.v.toFixed(1)} Ω（元件实际值，示例值），等效电路算出的负载电压 ${w.ul.v.toFixed(3)} V，实测 ${lv != null ? lv.toFixed(3) : "—"} V。`;
  },
};
// conditions that only need "meter across a–gnd" on a given variant
for (const [k, v] of [["va1", "e1"], ["va2", "e2"], ["voc", "open"], ["vl", "both"]]) {
  L["E1-1"].conds[k] = (ctx, sn) => noCC(ctx) || meterAcross(ctx, v, "a", "gnd") || (sn.dmm.mode === "DCV" ? null : "万用表打到直流电压档");
}
L["E1-1"].conds.isc = (ctx, sn) => noCC(ctx) || meterAcross(ctx, "open", "a", "gnd") || (sn.dmm.mode === "DCA" && ctx.B.dmm.jack === "mA" ? null : "测电流：打到直流电流档，红表笔插 mA 孔");
L["E1-1"].conds.req = (ctx, sn) => {
  const B = ctx.B; if (B.ps.on && ["ps1p", "ps1n", "ps2p", "ps2n"].some((t) => B.clips[t])) return "量电阻要除源：关掉电源输出、拆下电源的夹子";
  return meterAcross(ctx, "dead", "a", "gnd") || (sn.dmm.mode === "OHM" ? null : "万用表打到欧姆档");
};


// ======================================================================== E1-2 一阶电路的暂态（RC、RL）
const scopeOk = (ctx, src) => { const a = ctx.B.scope.last; return !!(a && a.trig && ctx.B.scope.trig.src === (src || 1) && !ctx.B.scope.xy); };
const probeIs = (ctx, ch, x) => ctx.B.scope.probe(ch) === x && ctx.B.scope.ch[ch].set === x;
const genSq = ({ B }) => B.gen.on && B.gen.wave === "square" && Math.abs(B.gen.freq - 500) < 5 && Math.abs(B.gen.vpp - 2) < 1e-6 && Math.abs(B.gen.offset - 1) < 1e-6;
// τ ≈ 1 ms: the half period must be ≥ 5τ for the response to settle — the generator at 100 Hz or below
const slowSq = (ctx) => { const B = ctx.B; if (!ctx.ui.cur) return "先打开光标"; if (!scopeOk(ctx)) return "波形没稳定触发";
  return B.gen.on && B.gen.wave === "square" && B.gen.freq <= 100 && Math.abs(B.gen.offset - 1) < 1e-6 && Math.abs(B.gen.vpp - 2) < 1e-6 ? null : "τ 约 1 ms：方波频率要降到 100 Hz 以下，半个周期里电容才充得满"; };
L["E1-2"] = {
  conds: {
    cur: (ctx) => (!ctx.ui.cur ? "先打开光标，把 X1 放在跳变沿、X2 放在 63% 处" : !scopeOk(ctx) ? "波形没稳定触发（触发源 CH1 上升沿）" : genSq(ctx) ? null : "信号源应是 500 Hz、2 Vpp、偏置 1 V 的方波"),
    x10: (ctx) => (probeIs(ctx, 2, 10) ? slowSq(ctx) : "CH2 探头开关和通道设置都要是 ×10"),
    x1: (ctx) => (probeIs(ctx, 2, 1) ? slowSq(ctx) : "CH2 探头开关拨到 ×1，通道也设 ×1"),
  },
  checks: {
    genset: genSq,
    scope: (ctx) => scopeOk(ctx) && ctx.match("rc").ok && ctx.B.scope.measure(2).divs >= 2 && !ctx.B.scope.measure(2).clip,
    single: (ctx) => ctx.B.scope.single === "done" && ctx.B.scope.last && ctx.B.scope.last.trig && ctx.match("rc").ok,
  },
  results(ctx) {
    const B = ctx.B, r = (k) => B.real[k], g = 50, C10 = r("C10n");
    const tRC = (r("R10k") + g) * C10 * 1e6, tRC2 = (r("R4k7") + g) * C10 * 1e6;
    const tRL = r("L10m") / (r("R100") + g + B.dcr.L10m) * 1e6;
    const R = r("R1M") + g, C = r("C1n");
    const th = (Rp, Cp) => (R * Rp / (R + Rp)) * (C + Cp) * 1e6;
    return {
      trc: { v: tRC, tol: 0.07 * tRC, hint: "τ = (R + 50 Ω)·C：信号源内阻也在回路里" },
      trc2: { v: tRC2, tol: 0.07 * tRC2 },
      trl: { v: tRL, tol: 0.07 * tRL, hint: "τ = L / (R + 50 Ω + 电感直流电阻)" },
      tx1: { v: th(1e6, 15e-12), tol: 0.07 * th(1e6, 15e-12), hint: "×1 探头 = 1 MΩ∥15 pF 并在电容上：戴维南电阻变小，τ 变短" },
      ratio: { v: (1e6 / (R + 1e6)) / (1e7 / (R + 1e7)), tol: 0.04, hint: "稳态幅度之比 = 两种探头输入电阻的分压之比" },
    };
  },
  explain: (ctx, w) => `理论（元件实际值，示例值）：RC τ = ${w.trc.v.toFixed(1)} µs，RL τ = ${w.trl.v.toFixed(1)} µs；1 MΩ/1 nF 上，×1 探头把 τ 压到 ${w.tx1.v.toFixed(0)} µs、幅度只剩 ${(w.ratio.v * 100).toFixed(0)}%（相对 ×10）——高阻节点要用 ×10 探头。`,
};

// ======================================================================== E1-3 二阶电路的阶跃响应（RLC）
L["E1-3"] = {
  conds: {
    cur: (ctx) => (!ctx.ui.cur ? "先打开光标" : !scopeOk(ctx) ? "波形没稳定触发" : genSq(ctx) ? null : "信号源应是 500 Hz、2 Vpp、偏置 1 V 的方波"),
    ohm: (ctx) => (ctx.B.gen.on ? "量电阻前关掉信号源输出" : null),
  },
  checks: {
    genset: genSq,
    scope: (ctx) => scopeOk(ctx) && ctx.match("under").ok,
    crit: (ctx) => {                      // the pot set within ±12 % of critical damping, the step settling without overshoot
      const p = ctx.part("crit", "P1"); if (!p) return false;
      const B = ctx.B, rp = B.real.POT10k * p.pos + 0.5, rt = rp + 50 + B.dcr.L10m, rc = 2 * Math.sqrt(B.real.L10m / B.real.C10n);
      return Math.abs(rt / rc - 1) <= 0.12 && scopeOk(ctx);
    },
    over: (ctx) => ctx.match("over").ok && scopeOk(ctx),
  },
  results(ctx) {
    const B = ctx.B, Lh = B.real.L10m, C = B.real.C10n, rt = B.real.R100 + 50 + B.dcr.L10m;
    const a = rt / (2 * Lh), wd = Math.sqrt(1 / (Lh * C) - a * a), Td = 2 * Math.PI / wd, rc = 2 * Math.sqrt(Lh / C);
    const rpot = ctx.val("rpot", "x"), rcr = rc - 50 - B.dcr.L10m;
    return {
      td: { v: Td * 1e6, tol: Td * 1e6 * 0.03, hint: "T_d = 2π/ω_d，ω_d = √(1/LC − α²)" },
      dec: { v: a * Td, tol: 0.08 * a * Td, hint: "对数衰减率 δ = ln(相邻两个过冲之比) = α·T_d，α = R总/2L" },
      rcrit: { v: rc - 50 - B.dcr.L10m, tol: 0.03 * rc, hint: "R临界 = 2√(L/C) − 50 Ω − 电感直流电阻" },
      rpot: rpot != null ? { v: rcr, tol: 0.12 * rcr, hint: "调到临界时电位器的阻值，应在理论 R临界 的 ±12% 内" } : { v: null, why: "先用欧姆表量电位器" },
    };
  },
  explain: (ctx, w) => `理论：T_d = ${w.td.v.toFixed(1)} µs，δ = ${w.dec.v.toFixed(3)}，临界电阻（电位器该调到）${w.rcrit.v.toFixed(0)} Ω。`,
};

// ======================================================================== E1-5 二端口网络
L["E1-5"] = {
  conds: { cc: (ctx) => noCC(ctx) },
  checks: {
    recip: (ctx) => { const z12 = ctx.val("o1_u1", "x") / ctx.val("o1_i2", "x"), z21 = ctx.val("o2_u2", "x") / ctx.val("o2_i1", "x"); return Number.isFinite(z12) && Number.isFinite(z21) && Math.abs(z12 / z21 - 1) < 0.02; },
  },
  results(ctx) {
    const B = ctx.B, R1 = B.real.R1k, R2 = B.real.R2k2, R3 = B.real.R470;
    return {
      z11: { v: R1 + R2, tol: 0.015 * (R1 + R2), hint: "Z11 = U1/I1（输出开路）" },
      z21: { v: R2, tol: 0.015 * R2, hint: "Z21 = U2/I1（输出开路）" },
      z12: { v: R2, tol: 0.015 * R2, hint: "Z12 = U1/I2（输入开路）——互易网络 Z12 = Z21" },
      z22: { v: R2 + R3, tol: 0.015 * (R2 + R3), hint: "Z22 = U2/I2（输入开路）" },
      a: { v: (R1 + R2) / R2, tol: 0.015 * (R1 + R2) / R2, hint: "T 参数 A = U1/U2（输出开路）= Z11/Z21" },
    };
  },
  explain: (ctx, w) => `理论（元件实际值）：Z11 = R1+R2 = ${w.z11.v.toFixed(0)} Ω，Z12 = Z21 = R2 = ${w.z21.v.toFixed(0)} Ω，Z22 = R2+R3 = ${w.z22.v.toFixed(0)} Ω，A = ${w.a.v.toFixed(3)}。`,
};

// ======================================================================== E2 helpers: the circuit's own small-signal response
const holeOf = (ctx, variant, n) => { const m = ctx.match(variant); if (!m.ok) return null; return m.map[n] === "E" ? null : ctx.holeOn(m.map[n]); };
function gain(ctx, variant, nin, nout, f) {
  const hi = holeOf(ctx, variant, nin), ho = holeOf(ctx, variant, nout); if (!hi || !ho) return null;
  const r = ctx.B.bode(hi, ho, [f])[0]; return r.db == null ? null : 10 ** (r.db / 20);
}
// −3 dB frequencies of a response: from the gain at f0 sweep up (hi) or down (lo) until it falls to 0.707
function corner(ctx, variant, nin, nout, f0, dir) {
  const hi = holeOf(ctx, variant, nin), ho = holeOf(ctx, variant, nout); if (!hi || !ho) return null;
  const fs = []; for (let k = 0; k <= 160; k++) fs.push(f0 * 10 ** (dir * k * 0.025));
  const r = ctx.B.bode(hi, ho, fs), g0 = r[0].db;
  for (let k = 1; k < r.length; k++) if (r[k].db <= g0 - 3.01) { const a = r[k - 1], b = r[k], t = (g0 - 3.01 - a.db) / (b.db - a.db); return a.f * (b.f / a.f) ** t; }
  return null;
}
const supplyOn = (ctx, v) => ctx.B.ps.on && Math.abs(ctx.B.ps.ch[1].v - v) < 0.051 && !ctx.B.ps.read[1].cc;
const genSine = (ctx, f, vpp) => { const g = ctx.B.gen; return g.on && g.wave === "sine" && Math.abs(g.freq / f - 1) < 0.01 && (vpp == null || Math.abs(g.vpp - vpp) < 1e-6) && !g.offset; };
const both = (ctx) => { const a = ctx.B.scope.last; if (!a || !a.trig) return "示波器没稳定触发"; for (const c of [1, 2]) { const m = ctx.B.scope.measure(c); if (m.clip) return `CH${c} 削顶（超出屏幕），换大一档伏/格`; } return null; };

// ======================================================================== E2-1 单管共射放大电路
L["E2-1"] = {
  conds: {
    vb: (ctx, sn) => (sn.dmm.mode !== "DCV" ? "万用表打到直流电压档" : ctx.leads("base", "b", "gnd")),
    ve: (ctx, sn) => (sn.dmm.mode !== "DCV" ? "万用表打到直流电压档" : ctx.leads("base", "e", "gnd")),
    vc: (ctx, sn) => (sn.dmm.mode !== "DCV" ? "万用表打到直流电压档" : ctx.leads("base", "c", "gnd")),
    sig: (ctx) => (genSine(ctx, 1000) ? both(ctx) : "信号源应是 1 kHz 正弦、无偏置"),
    fh: (ctx) => both(ctx),
  },
  checks: {
    psset: (ctx) => supplyOn(ctx, 12),
    gen: (ctx) => genSine(ctx, 1000, 0.01) && ctx.match("amp").ok && !both(ctx),
    clip: (ctx) => ctx.match("amp").ok && ctx.B.gen.on && ctx.B.scope.last && ctx.B.scope.last.trig && (ctx.B.scope.thd(2) || { thd: 0 }).thd > 0.05,
  },
  truth(ctx, k) {
    const f = ctx.B.gen.freq;
    if (k === "amp") return { g: gain(ctx, "amp", "i", "o", f) };
    if (k === "open") return { g: gain(ctx, "open", "i", "o", f) };
    if (k === "noce") return { g: gain(ctx, "noce", "i", "o", f) };
    if (k === "rs") { const a = gain(ctx, "rs", "s", "i", f), rs = ctx.B.real.R4k7; return { ri: rs * a / (1 - a) }; }
    if (k === "fh") return { fh: corner(ctx, "amp", "i", "o", 1000, 1), fl: corner(ctx, "amp", "i", "o", 1000, -1) };
    return null;
  },
  results(ctx) {
    const ve = ctx.val("ve", "x"), B = ctx.B, ta = ctx.truth("amp"), to = ctx.truth("open"), tn = ctx.truth("noce"), tr = ctx.truth("rs"), tf = ctx.truth("fh");
    const need = (x, w) => (x == null ? { v: null, why: w } : null);
    return {
      ic: need(ve, "先记 U_E") || { v: ve / B.real.R470 * 1000, tol: 0.02 * ve / B.real.R470 * 1000, hint: "I_C ≈ I_E = U_E / R_E" },
      av: need(ta, "先记接负载时的输入输出") || { v: ta.g, tol: 0.08 * ta.g, hint: "|A_u| = U_o / U_i（峰峰值之比）" },
      avo: need(to, "先记空载的一行") || { v: to.g, tol: 0.08 * to.g },
      ro: need(ta && to, "要有负载和空载两行") || { v: B.real.R10k * (to.g / ta.g - 1), tol: 0.12 * B.real.R10k * (to.g / ta.g - 1), hint: "R_o = R_L (U_o空载 / U_o带载 − 1)" },
      ri: need(tr, "先记串 4.7 kΩ 的一行") || { v: tr.ri / 1000, tol: 0.1 * tr.ri / 1000, hint: "R_i = R_s · U_i / (U_s − U_i)（kΩ）" },
      avn: need(tn, "先记拔掉 C_E 的一行") || { v: tn.g, tol: 0.08 * tn.g, hint: "R_E 不旁路：A_u ≈ R_C∥R_L / (r_e + R_E)" },
      fh: need(tf, "先记上限频率那一行") || { v: tf.fh / 1000, tol: 0.2 * tf.fh / 1000, hint: "输出降到中频的 0.707 时的频率（kHz）" },
    };
  },
  explain(ctx, w) {
    const ic = w.ic.v / 1000;
    return `用你的 I_C = ${(ic * 1000).toFixed(2)} mA：g_m = I_C/V_T = ${(ic / 0.02585 * 1000).toFixed(0)} mS，|A_u| ≈ g_m(R_C∥R_L∥r_o) — 实测 ${w.av.v.toFixed(0)} 倍。每个人的 9013 β 不同（示例值），分压偏置让工作点几乎不随 β 变。`;
  },
};

const pm12 = (ctx) => { const B = ctx.B; return B.ps.on && [1, 2].every((k) => Math.abs(B.ps.ch[k].v - 12) < 0.051 && !B.ps.read[k].cc); };
const db = (x) => 20 * Math.log10(x);

// ======================================================================== E2-2 差分放大电路
L["E2-2"] = {
  conds: {
    off: (ctx, sn) => (sn.dmm.mode !== "DCV" ? "万用表打到直流电压档" : ctx.B.gen.on && ctx.B.clips.genOut ? "测零点漂移时输入不加信号（关掉信号源）" : ctx.leads("rt", "c1", "c2")),
    ad: (ctx, sn) => (sn.dmm.mode !== "ACV" ? "万用表打到交流电压档（量两个集电极之间）" : !genSine(ctx, 1000) ? "信号源 1 kHz 正弦" : ctx.leads("ad", "c1", "c2") || both(ctx)),
    ac: (ctx) => (!genSine(ctx, 1000) ? "信号源 1 kHz 正弦" : both(ctx)),
  },
  checks: {
    pm12: pm12,
    zero: (ctx) => { if (!ctx.match("rt").ok) return false; const m = ctx.match("rt").map, [a, b] = ctx.B.dcVolts([ctx.holeOn(m.c1), ctx.holeOn(m.c2)]); return Math.abs(a - b) < 0.02; },
  },
  truth(ctx, k) {
    if (k === "ad") return { g: gain(ctx, "ad", "b1", "c1", 1000) && (() => { const m = ctx.match("ad").map, r = ctx.B.bode(ctx.holeOn(m.b1), [ctx.holeOn(m.c1), ctx.holeOn(m.c2)], [1000])[0]; return 10 ** (r.db / 20); })() };
    if (k === "ac") return { g: gain(ctx, "acr", "b", "c1", 1000) };
    if (k === "accc") return { g: gain(ctx, "accc", "b", "c1", 1000) };
    return null;
  },
  results(ctx) {
    const ta = ctx.truth("ad"), tr = ctx.truth("ac"), tc = ctx.truth("accc");
    if (!ta || !tr || !tc) return { ad: { v: null, why: "差模、两种共模三行要先记全" } };
    return {
      ad: { v: ta.g, tol: 0.08 * ta.g, hint: "A_d = U_od / U_i（U_od 是两个集电极之间的峰峰值 = 万用表有效值 × 2√2）" },
      acr: { v: tr.g, tol: 0.12 * tr.g, hint: "A_c1 = U_c1 / U_ic（单端输出）" },
      cmr: { v: db(ta.g / 2 / tr.g), tol: 1.5, hint: "K_CMR = 20 lg(A_d1 / A_c1)，A_d1 = A_d / 2（单端）" },
      cmc: { v: db(ta.g / 2 / tc.g), tol: 3, hint: "恒流源尾巴：共模增益小得多，K_CMR 高几十 dB" },
    };
  },
  explain: (ctx, w) => `电阻尾巴 K_CMR ≈ ${w.cmr.v.toFixed(0)} dB，恒流源 ≈ ${w.cmc.v.toFixed(0)} dB。零点没调好时差模输出叠着一个直流偏移；两只 9013 的 β、V_BE 各不相同（示例值），所以要调零。`,
};

// ======================================================================== E2-3 负反馈放大电路
L["E2-3"] = {
  conds: { sig: (ctx) => (genSine(ctx, 1000) ? both(ctx) : "信号源 1 kHz 正弦"), any: (ctx) => both(ctx) },
  checks: {
    psset: (ctx) => supplyOn(ctx, 12),
    posfb: (ctx) => ctx.match("pos").ok && !(ctx.B.gen.on && ctx.B.clips.genOut) && ctx.B.scope.last && ctx.B.clips.ch2 && ctx.B.scope.measure(2).vpp > 2,
  },
  truth(ctx, k) {
    const v = k.startsWith("open") ? "open" : "closed";
    if (k === "open" || k === "closed") return { g: gain(ctx, v, "i", "o", 1000) };
    if (k === "openh" || k === "closedh") return { fh: corner(ctx, v, "i", "o", 1000, 1) };
    if (k === "openl" || k === "closedl") return { fl: corner(ctx, v, "i", "o", 1000, -1) };
    return null;
  },
  results(ctx) {
    const o = ctx.truth("open"), c = ctx.truth("closed"), oh = ctx.truth("openh"), ch = ctx.truth("closedh"), B = ctx.B;
    if (!o || !c) return { ao: { v: null, why: "开环、闭环两行要先记" } };
    const F = B.real.R100 / (B.real.R100 + B.real.R10k);
    return {
      ao: { v: o.g, tol: 0.1 * o.g, hint: "开环 |A| = U_o/U_i" },
      af: { v: c.g, tol: 0.08 * c.g, hint: "闭环 |A_f| = U_o/U_i" },
      d: { v: o.g / c.g, tol: 0.15 * o.g / c.g, hint: "反馈深度 1 + AF = A / A_f" },
      af0: { v: 1 / F, tol: 0.1 / F, hint: "深度负反馈 A_f ≈ 1/F = (R_F + R_E1)/R_E1" },
      bw: oh && ch ? { v: ch.fh / oh.fh, tol: 0.2 * ch.fh / oh.fh, hint: "f_H闭 / f_H开 ≈ 1 + AF（但第二级的极点会让它小一些）" } : { v: null, why: "开环、闭环的上限频率两行要先记" },
    };
  },
  explain: (ctx, w) => `增益从 ${w.ao.v.toFixed(0)} 降到 ${w.af.v.toFixed(0)}（1/F = ${w.af0.v.toFixed(0)}），换来的是增益稳定、失真小、频带宽。把 R_F 接到第一级基极就成了正反馈——不加信号也自己振荡。`,
};

// ======================================================================== E2-4 运算放大器的线性应用
L["E2-4"] = {
  conds: {
    sig: (ctx) => (genSine(ctx, 1000) ? both(ctx) : "信号源 1 kHz 正弦"),
    clip: (ctx) => { const a = ctx.B.scope.last; return !a || !a.trig ? "示波器没稳定触发" : ctx.B.scope.measure(2).clip ? "示波器屏幕削顶不算——要看到运放自己的输出削顶（伏/格放大）" : null; },
    cur: (ctx) => (ctx.ui.cur ? both(ctx) : "先打开光标，X1/X2 卡住输出斜边的直线段，Y1/Y2 卡住对应的电压"),
    integ: (ctx) => (ctx.B.gen.on && ctx.B.gen.wave === "square" && Math.abs(ctx.B.gen.freq - 1000) < 10 && !ctx.B.gen.offset ? both(ctx) : "积分器输入：1 kHz 方波、无偏置"),
  },
  checks: {
    pm12: pm12,
    dead: (ctx) => ctx.match("inv").ok && !ctx.B.ps.on && ctx.B.gen.on && ctx.B.scope.last && ctx.B.clips.ch2 && ctx.B.scope.measure(2).vpp < 0.6 * ctx.B.scope.measure(1).vpp,
    drift: (ctx) => ctx.match("integnr").ok && ctx.B.scope.last && Math.abs(ctx.B.voltsAt(ctx.holeOn(ctx.match("integnr").map.out))) > 9,
  },
  results(ctx) {
    const B = ctx.B, r = (k) => B.real[k];
    const t = ctx.okRows("integ").length ? ctx.okRows("integ").slice(-1)[0].sn : null;
    const vin = t ? t.gen.vpp / 2 : null, RC = r("R10k") * r("C10n");
    return {
      inv: { v: r("R100k") / r("R10k"), tol: 0.02 * r("R100k") / r("R10k"), hint: "|A_u| = R_F / R_1" },
      non: { v: 1 + r("R100k") / r("R10k"), tol: 0.02 * (1 + r("R100k") / r("R10k")), hint: "A_u = 1 + R_F / R_1" },
      fol: { v: 1, tol: 0.02, hint: "跟随器 A_u = 1" },
      vom: { v: 12 - 1.5, tol: 0.4, hint: "最大输出 ≈ 电源电压 − 1.5 V（741 的输出级压降）" },
      sr: { v: 0.5, tol: 0.06, hint: "SR = ΔV/ΔT（V/µs），741 约 0.5 V/µs" },
      tri: vin != null ? { v: vin * (0.5e-3) / RC, tol: 0.06 * vin * 0.5e-3 / RC, hint: "三角波峰峰值 = U_im·(T/2)/(RC)" } : { v: null, why: "先记积分器那一行" },
    };
  },
  explain: () => "理想运放“虚短、虚断”算出的放大倍数和实测相差不到 1–2%；但 741 输出摆不到电源轨、斜边受压摆率限制、积分器的失调电压会把输出慢慢推到电源轨——要并一只大电阻给直流一条通路。",
};

// ======================================================================== E2-5 有源滤波器
L["E2-5"] = {
  conds: { sig: (ctx) => (ctx.B.gen.on && ctx.B.gen.wave === "sine" && !ctx.B.gen.offset ? both(ctx) : "信号源正弦、无偏置") },
  checks: {
    pm12: pm12,
    lpc: (ctx) => ctx.okRows("lp").some((r) => r.sn.truth && Math.abs(r.sn.truth.g / ctx.okRows("lp")[0].sn.truth.g - 0.707) < 0.04),
    lps: (ctx) => { const f0 = 1 / (2 * Math.PI * ctx.B.real.R10k * ctx.B.real.C10n); return ctx.okRows("lp").filter((r) => r.sn.gen.f >= 4 * f0).length >= 2; },
    hpc: (ctx) => { const r = ctx.okRows("hp"), top = Math.max(...r.map((x) => (x.sn.truth ? x.sn.truth.g : 0))); return r.some((x) => x.sn.truth && Math.abs(x.sn.truth.g / top - 0.707) < 0.04); },
  },
  // the student's points on a log-frequency gain plot (dB), low-pass blue, high-pass orange
  plot(ctx, c) {
    const q = c.getContext("2d"), Wd = c.width, Hd = c.height; q.fillStyle = "#fff"; q.fillRect(0, 0, Wd, Hd);
    const X = (f) => 40 + (Wd - 60) * (Math.log10(f) - 1) / 5, Y = (d) => 12 + (Hd - 40) * (5 - d) / 65;
    q.strokeStyle = "#e3e7eb"; for (let k = 1; k <= 6; k++) { q.beginPath(); q.moveTo(X(10 ** k), 10); q.lineTo(X(10 ** k), Hd - 26); q.stroke(); }
    for (let d = 0; d >= -60; d -= 20) { q.beginPath(); q.moveTo(40, Y(d)); q.lineTo(Wd - 20, Y(d)); q.stroke(); }
    q.fillStyle = "#56636e"; q.font = "10px sans-serif"; for (let k = 1; k <= 6; k++) q.fillText(["10", "100", "1k", "10k", "100k", "1M"][k - 1], X(10 ** k) - 8, Hd - 12);
    for (let d = 0; d >= -60; d -= 20) q.fillText(d + " dB", 2, Y(d) + 3);
    for (const [k, col] of [["lp", "#1f6fd0"], ["hp", "#e07a1f"]]) {
      const pts = ctx.okRows(k).map((r) => [r.sn.gen.f, db(r.vals.vo / r.vals.vi)]).filter(([, d]) => Number.isFinite(d)).sort((a, b) => a[0] - b[0]);
      q.strokeStyle = q.fillStyle = col; q.beginPath(); pts.forEach(([f, d], i) => (i ? q.lineTo(X(f), Y(d)) : q.moveTo(X(f), Y(d)))); q.stroke();
      for (const [f, d] of pts) { q.beginPath(); q.arc(X(f), Y(d), 3, 0, 7); q.fill(); }
    }
  },
  truth(ctx, k) {
    const v = k.startsWith("lp") ? "lp" : "hp";
    return { g: gain(ctx, v, "i", "o", ctx.B.gen.freq), fc: corner(ctx, v, "i", "o", v === "lp" ? 20 : 2e5, v === "lp" ? 1 : -1) };
  },
  results(ctx) {
    const lp = ctx.okRows("lp").map((r) => r.sn.truth).filter(Boolean), hp = ctx.okRows("hp").map((r) => r.sn.truth).filter(Boolean);
    if (!lp.length || !hp.length) return { fcl: { v: null, why: "低通、高通都要记几点" } };
    const B = ctx.B, f0 = 1 / (2 * Math.PI * B.real.R10k * B.real.C10n);
    // the slope from the student's two highest low-pass points (dB per decade)
    const rows = ctx.okRows("lp").slice().sort((a, b) => a.sn.gen.f - b.sn.gen.f), hi = rows.filter((r) => r.sn.gen.f >= 4 * f0);
    const slope = hi.length >= 2 ? (db(hi[hi.length - 1].sn.truth.g) - db(hi[0].sn.truth.g)) / Math.log10(hi[hi.length - 1].sn.gen.f / hi[0].sn.gen.f) : null;
    return {
      fcl: { v: lp[0].fc / 1000, tol: 0.05 * lp[0].fc / 1000, hint: "低通 −3 dB 频率（kHz）：二阶 Q = 0.5 时比 1/(2πRC) 低" },
      fch: { v: hp[0].fc / 1000, tol: 0.05 * hp[0].fc / 1000, hint: "高通 −3 dB 频率（kHz）" },
      f0: { v: f0 / 1000, tol: 0.03 * f0 / 1000, hint: "特征频率 f0 = 1/(2πRC)（kHz）" },
      slope: slope != null ? { v: slope, tol: 3, hint: "阻带斜率：二阶 −40 dB/十倍频" } : { v: null, why: "低通在 4 f0 以上要记两点以上" },
    };
  },
  explain: (ctx, w) => `等值 R、C 的 Sallen-Key：Q = 0.5，−3 dB 点 ≈ 0.64 f0 = ${w.fcl.v.toFixed(2)} kHz（低通），阻带每十倍频降 40 dB。`,
};

// ======================================================================== E2-6 波形发生电路
L["E2-6"] = {
  conds: {
    osc: (ctx) => (ctx.B.gen.on && ctx.B.clips.genOut ? "振荡器不需要信号源，关掉它" : both(ctx)),
    thd: (ctx) => (!ctx.ui.fft ? "按 FFT 键，屏上显示 THD 再记录" : L["E2-6"].conds.osc(ctx)),
  },
  checks: {
    pm12: pm12,
    nostart: (ctx) => ctx.match("wien").ok && ctx.B.scope.last && ctx.B.clips.ch2 && ctx.B.scope.measure(2).vpp < 0.3,
    sq: (ctx) => ctx.match("sq").ok && ctx.B.scope.last && ctx.B.scope.last.trig,
  },
  results(ctx) {
    const B = ctx.B, f0 = 1 / (2 * Math.PI * B.real.R10k * B.real.C10n), R1 = B.real.R10k, R2 = B.real.R22k, fsq = R2 / (4 * R1 * B.real.R10k * B.real.C100n);
    return {
      f0: { v: f0, tol: 0.04 * f0, hint: "文氏桥 f0 = 1/(2πRC)（Hz）" },
      gain: { v: 3, tol: 0.15, hint: "起振条件：同相放大倍数刚好大于 3" },
      fsq: { v: fsq, tol: 0.12 * fsq, hint: "方波–三角波：f = R2/(4 R1 R C)（Hz）；741 压摆率有限，实测会低 5–10%" },
      tri: { v: 2 * 10.5 * R1 / R2, tol: 0.1 * 2 * 10.5 * R1 / R2, hint: "三角波峰峰值 = 2·U_om·R1/R2（U_om ≈ 10.5 V）" },
    };
  },
  explain: (ctx, w) => `f0 = ${w.f0.v.toFixed(0)} Hz（元件实际值，示例值）。放大倍数小于 3 不起振、远大于 3 削顶；两只二极管让幅度大时等效 R_F 变小，自动把放大倍数拉回 3。`,
};

// ======================================================================== E2-7 功率放大电路（OCL）
L["E2-7"] = {
  conds: {
    thd: (ctx) => (!ctx.ui.fft ? "按 FFT 键读 THD" : genSine(ctx, 1000) ? both(ctx) : "信号源 1 kHz 正弦"),
    pmax: (ctx) => {
      if (!genSine(ctx, 1000)) return "信号源 1 kHz 正弦";
      if ([1, 2].some((k) => ctx.B.ps.read[k].cc)) return "电源进了 CC：限流设得太小，输出被削掉了";
      const th = ctx.B.scope.thd(2); if (th && th.thd > 0.03) return `输出已经失真（THD ${(th.thd * 100).toFixed(1)}%）：“最大不失真”要退回到 THD 3% 以下`;
      return both(ctx);
    },
  },
  checks: {
    pm12: (ctx) => ctx.B.ps.on && [1, 2].every((k) => Math.abs(ctx.B.ps.ch[k].v - 12) < 0.051 && ctx.B.ps.ch[k].i >= 1),
    hs: (ctx) => ctx.B.parts.filter((p) => p.type === "TIP41" || p.type === "TIP42").length === 2 && ctx.B.parts.filter((p) => (p.type === "TIP41" || p.type === "TIP42") && p.hs).length === 2,
    better: (ctx) => { const a = ctx.val("xlocal", "thd"), b = ctx.val("xbias", "thd"); return a != null && b != null && b < a / 3; },
  },
  results(ctx) {
    const row = ctx.okRows("pmax").slice(-1)[0]; if (!row) return { po: { v: null, why: "先记最大不失真输出那一行" } };
    const B = ctx.B, vpp = row.vals.vo, rl = B.real.R8W, po = (vpp / 2 / Math.SQRT2) ** 2 / rl, pv = 12 * (row.sn.ps1i + row.sn.ps2i);
    return {
      po: { v: po, tol: 0.06 * po, hint: "P_o = U_o² / R_L（U_o 为有效值 = Vpp / 2√2）" },
      pv: { v: pv, tol: 0.06 * pv, hint: "P_V = 12 V × (I_+ + I_−)，电流看电源表头" },
      eta: { v: po / pv * 100, tol: 4, hint: "η = P_o / P_V（%），理想乙类最大 78.5%" },
    };
  },
  explain: (ctx, w) => `效率 ${w.eta.v.toFixed(0)}%（理想乙类 π/4 = 78.5%，实际输出摆不到电源轨，再扣掉偏置电流）。功率管各耗散约 ${((w.pv.v - w.po.v) / 2).toFixed(1)} W，不装散热片会烫手。`,
};

// ======================================================================== E2-8 直流稳压电源的设计与调试
L["E2-8"] = {
  conds: {
    vo: (ctx, sn) => (sn.dmm.mode !== "DCV" ? "万用表打到直流电压档" : ctx.leads("full", "o", "gnd")),
    rip: (ctx) => { const a = ctx.B.scope.last; return !a || !a.trig ? "示波器没稳定触发（触发源 CH1）" : ctx.B.scope.ch[1].coup !== "AC" || ctx.B.scope.ch[2].coup !== "AC" ? "纹波要用 AC 耦合看" : both(ctx); },
  },
  checks: {
    acon: (ctx) => ctx.B.ac.on && ctx.match("rect").ok,
    spec: (ctx) => { const r = ctx.okRows("final").slice(-1)[0], v = ctx.okRows("vo").slice(-1)[0]; return !!(r && v && r.vals.ro < 10 && Math.abs(v.vals.x - 5) < 0.15); },
    cool: (ctx) => { const u = ctx.B.parts.find((p) => p.type === "U7805"); return !!(u && u.hs && ctx.B.inst[u.id] && !ctx.B.inst[u.id].off && ctx.match("full").ok); },
  },
  results(ctx) {
    const B = ctx.B, c = ctx.part("full", "CF"), iL = 5 / B.real.R5W;
    if (!c) return { rip: { v: null, why: "电路要按设计接全" } };
    const C = B.real[c.type], rip = iL / (2 * 50 * C), vpk = 12 * Math.SQRT2 - 2 * 0.85, vavg = vpk - rip / 2, pd = (vavg - 5) * iL;
    return {
      rip: { v: rip, tol: 0.2 * rip, hint: "ΔU ≈ I_L / (2 f C)，全波整流 2f = 100 Hz" },
      vin: { v: vavg, tol: 0.08 * vavg, hint: "U_in平均 ≈ 12√2 − 2×0.85 − ΔU/2" },
      pd: { v: pd, tol: 0.15 * pd, hint: "P_D = (U_in − 5 V) × I_L" },
      tj: { v: 25 + pd * 10, tol: 0.2 * pd * 10, hint: "T_j = 25 °C + P_D × (θ_JC + 散热片 ≈ 10 °C/W)" },
    };
  },
  explain: (ctx, w) => `设计核算：滤波后纹波 ${w.rip.v.toFixed(1)} V（7805 输入最低 ${(w.vin.v - w.rip.v / 2).toFixed(1)} V，要高于 7 V 才不掉压差），耗散 ${w.pd.v.toFixed(1)} W，装散热片结温约 ${w.tj.v.toFixed(0)} °C。`,
};

// ======================================================================== J5 电工电子基础（第 215 轮）
// the meter's red lead on `red` and black on `black` of a matched variant — a reference direction, so the sign counts
function pol(ctx, variant, red, black) {
  const m = ctx.match(variant); if (!m.ok) return `电路不是这一步要求的接法：${m.why}`;
  const N = ctx.B.nets(), c = ctx.B.clips; if (!c.dmmV || !c.dmmCom) return "万用表两支表笔都要接上";
  if (N(c.dmmV) === m.map[red] && N(c.dmmCom) === m.map[black]) return null;
  if (N(c.dmmV) === m.map[black] && N(c.dmmCom) === m.map[red]) return "表笔接反了：按参考方向，红表笔接起点";
  return "表笔没有接在要测的两点上";
}
// the ammeter in series with current entering the red lead from net `from`
function amFrom(ctx, variant, from) {
  const m = ctx.match(variant); if (!m.ok) return `电路不是这一步要求的接法：${m.why}`;
  if (ctx.B.dmm.mode !== "DCA" || ctx.B.dmm.jack !== "mA") return "测电流：打到直流电流档，红表笔插 mA 孔";
  return ctx.B.nets()(ctx.B.clips.dmmV) === m.map[from] ? null : "电流表接反了：按参考方向，电流应从红表笔流进表";
}
const dcv = (sn) => (sn.dmm.mode === "DCV" ? null : "万用表打到直流电压档");
const rowsOk = (ctx, ks) => ks.every((k) => ctx.val(k, "x") != null);

// ------------------------------------------------------------------------ J5-1 基尔霍夫定律
L["J5-1"] = {
  conds: {
    ue1: (ctx, sn) => noCC(ctx) || dcv(sn) || pol(ctx, "full", "e1", "gnd"),
    ue2: (ctx, sn) => noCC(ctx) || dcv(sn) || pol(ctx, "full", "e2", "gnd"),
    ur1: (ctx, sn) => noCC(ctx) || dcv(sn) || pol(ctx, "full", "e1", "a"),
    ur2: (ctx, sn) => noCC(ctx) || dcv(sn) || pol(ctx, "full", "e2", "a"),
    ur3: (ctx, sn) => noCC(ctx) || dcv(sn) || pol(ctx, "full", "a", "gnd"),
    i1: (ctx) => noCC(ctx) || amFrom(ctx, "i1", "x"),
    i2: (ctx) => noCC(ctx) || amFrom(ctx, "i2", "y"),
    i3: (ctx) => noCC(ctx) || amFrom(ctx, "i3", "a"),
  },
  checks: {
    psset: ({ B }) => B.ps.on && Math.abs(B.ps.ch[1].v - 12) < 0.051 && Math.abs(B.ps.ch[2].v - 9) < 0.051 && [1, 2].every((k) => B.ps.ch[k].i <= 0.2 && B.ps.ch[k].i >= 0.02),
    kcl: (ctx) => rowsOk(ctx, ["i1", "i2", "i3"]) && Math.abs(ctx.val("i1", "x") + ctx.val("i2", "x") - ctx.val("i3", "x")) <= 0.05,
    kvl: (ctx) => rowsOk(ctx, ["ue1", "ue2", "ur1", "ur2", "ur3"]) && Math.abs(ctx.val("ue1", "x") - ctx.val("ur1", "x") - ctx.val("ur3", "x")) <= 0.02 && Math.abs(ctx.val("ue2", "x") - ctx.val("ur2", "x") - ctx.val("ur3", "x")) <= 0.02,
  },
  results(ctx) {
    const v = (k) => ctx.val(k, "x"), B = ctx.B, R1 = B.real.R470, R2 = B.real.R1k, R3 = B.real.R2k2;
    const need = (ks, w) => (rowsOk(ctx, ks) ? null : { v: null, why: w });
    const e1 = v("ue1") != null ? v("ue1") : B.ps.ch[1].v, e2 = v("ue2") != null ? v("ue2") : B.ps.ch[2].v;
    const va = (e1 / R1 + e2 / R2) / (1 / R1 + 1 / R2 + 1 / R3);
    return {
      kcl: need(["i1", "i2", "i3"], "三条支路电流都要记") || { v: v("i1") + v("i2") - v("i3"), tol: 0.005, hint: "用你表里的三个电流，连正负号代入" },
      kvl1: need(["ue1", "ur1", "ur3"], "先记 U_E1、U_R1、U_R3") || { v: v("ue1") - v("ur1") - v("ur3"), tol: 0.002 },
      kvl2: need(["ue2", "ur2", "ur3"], "先记 U_E2、U_R2、U_R3") || { v: v("ue2") - v("ur2") - v("ur3"), tol: 0.002, hint: "U_R2 是负的，减去负数" },
      va: { v: va, tol: 0.004 * va, hint: "V_A = (E1/R1 + E2/R2)/(1/R1 + 1/R2 + 1/R3)，用标称值算也可以（差不到 0.4%）" },
      pb: need(["ue2", "i2"], "先记 U_E2 和 I2") || { v: -v("ue2") * v("i2"), tol: Math.abs(0.01 * v("ue2") * v("i2")) + 0.02, hint: "吸收功率 = −U_E2 · I2（关联参考方向下 I2 从 + 端流出）" },
    };
  },
  explain(ctx, w) {
    const i2 = ctx.val("i2", "x");
    return `I2 = ${i2 != null ? i2.toFixed(3) : "—"} mA 为负：主电源把 A 点抬到 ${w.va.v.toFixed(2)} V，高于备用电池的 9 V，电流倒灌进电池，电池吸收 ${w.pb.v != null ? w.pb.v.toFixed(2) : "—"} mW。真的配电板要在备用电池支路串二极管或用充电管理，防止反充。`;
  },
};

// ------------------------------------------------------------------------ J5-2 戴维南定理
const j52 = (B) => { const R1 = B.real.R1k, R2 = B.real.R2k2, R3 = B.real.R470, E = B.ps.ch[1].v, uoc = E * R2 / (R1 + R2), req = R3 + par(R1, R2); return { uoc, req, isc: uoc / req }; };
function extOk(ctx) {
  const B = ctx.B; if (B.dmm.mode !== "DCA" || B.dmm.jack !== "mA") return "万用表打到直流电流档、红表笔插 mA 孔，串在端口和负载之间";
  if (B.scope.ch[1].coup !== "DC") return "CH1 要用 DC 耦合才读得出直流电压";
  const a = B.scope.last; if (!a) return "示波器还没有显示";
  const m = B.scope.measure(1); if (m.clip || Math.abs(m.mean) / B.scope.ch[1].vdiv > 3.8) return "CH1 的线跑出屏幕了：伏/格调大一档";
  return noCC(ctx);
}
L["J5-2"] = {
  conds: {
    voc: (ctx, sn) => noCC(ctx) || dcv(sn) || ctx.leads("open", "out", "gnd"),
    isc: (ctx, sn) => noCC(ctx) || (sn.dmm.mode === "DCA" && ctx.B.dmm.jack === "mA" ? null : "测电流：打到直流电流档，红表笔插 mA 孔"),
    req: (ctx, sn) => {
      const B = ctx.B; if (B.ps.on && ["ps1p", "ps1n"].some((t) => B.clips[t])) return "量电阻要除源：关掉电源输出、拆下电源的夹子";
      return ctx.leads("dead", "out", "gnd") || (sn.dmm.mode === "OHM" ? null : "万用表打到欧姆档");
    },
    ext: (ctx) => extOk(ctx),
    half: (ctx) => {
      const w = extOk(ctx); if (w) return w;
      const u = ctx.V("load", "l"), uoc = j52(ctx.B).uoc;
      return u != null && Math.abs(u - uoc / 2) <= 0.02 * uoc / 2 ? null : `负载电压应是 U_oc 的一半（约 ${(uoc / 2).toFixed(2)} V，±2%），再微调电位器`;
    },
  },
  checks: {},
  results(ctx) {
    const t = j52(ctx.B), h = ctx.okRows("half").slice(-1)[0];
    const rl = h && h.vals.im ? h.vals.u / (h.vals.im / 1000) : null;
    return {
      uoc: { v: t.uoc, tol: 0.01 * t.uoc, hint: "U_oc = E·R2/(R1+R2)" },
      isc: { v: t.isc * 1000, tol: 0.015 * t.isc * 1000, hint: "I_sc（mA）" },
      req: { v: t.req, tol: 0.015 * t.req, hint: "R_eq = U_oc/I_sc = R3 + R1∥R2" },
      rl: rl == null ? { v: null, why: "先记半电压那一行" } : { v: rl, tol: 0.03 * rl, hint: "R_L = U / I（用半电压那一行）" },
      pmax: { v: t.uoc * t.uoc / (4 * t.req) * 1000, tol: 0.03 * t.uoc * t.uoc / (4 * t.req) * 1000, hint: "P_max = U_oc²/(4R_eq)（mW）" },
    };
  },
  plot(ctx, cv) {
    const g = cv.getContext("2d"), t = j52(ctx.B), W = cv.width, H = cv.height, pad = 30;
    g.clearRect(0, 0, W, H); g.font = "11px sans-serif"; g.strokeStyle = "#999"; g.strokeRect(pad, 8, W - pad - 8, H - pad - 8);
    const X = (i) => pad + (i / (t.isc * 1100)) * (W - pad - 8), Y = (u) => H - pad - (u / (t.uoc * 1.1)) * (H - pad - 16);
    g.strokeStyle = "#2a5fd0"; g.beginPath(); g.moveTo(X(0), Y(t.uoc)); g.lineTo(X(t.isc * 1000), Y(0)); g.stroke();
    g.fillStyle = "#c0392b"; for (const r of ctx.rows.filter((r) => (r.cond === "ext" || r.cond === "half") && r.ok)) { g.beginPath(); g.arc(X(r.vals.im), Y(r.vals.u), 3.5, 0, 7); g.fill(); }
    g.fillStyle = "#333"; g.fillText("U / V", 4, 18); g.fillText("I / mA", W - 46, H - 10); g.fillText("理论外特性：U = U_oc − R_eq·I（蓝线）", pad + 8, 24);
  },
  explain: (ctx, w) => `等效电路：U_oc = ${w.uoc.v.toFixed(3)} V 串 R_eq = ${w.req.v.toFixed(0)} Ω（元件实际值，示例值）。半电压时负载 ${w.rl.v.toFixed(0)} Ω ≈ R_eq，负载拿到最大功率 ${w.pmax.v.toFixed(2)} mW，此时一半功率耗在板子内部——给电机这类负载供电时要远离这一点。`,
};

// ------------------------------------------------------------------------ J5-6 单管放大电路（工作点与失真）
const dcAt = (ctx, variant, n) => { const m = ctx.match(variant); if (!m.ok || m.map[n] === "E") return null; return ctx.B.dcVolts([ctx.holeOn(m.map[n])])[0]; };
const thdOf = (ctx) => { if (!ctx.ui.fft) return "打开 FFT 读 THD"; const t = ctx.B.scope.thd(2, ctx.B.gen.freq); return t ? t.thd * 100 : "FFT 读不出 THD：时基调慢，让屏幕上至少有 3 个周期"; };
L["J5-6"] = {
  conds: {
    vb: (ctx, sn) => dcv(sn) || L["J5-6"].ic2(ctx) || ctx.leads("base", "b", "gnd"),
    ve: (ctx, sn) => dcv(sn) || L["J5-6"].ic2(ctx) || ctx.leads("base", "e", "gnd"),
    vc: (ctx, sn) => dcv(sn) || L["J5-6"].ic2(ctx) || ctx.leads("base", "c", "gnd"),
    sig: (ctx) => { if (!genSine(ctx, 1000)) return "信号源应是 1 kHz 正弦、无偏置"; const e = dcAt(ctx, "amp", "e") ?? dcAt(ctx, "open", "e"); if (e == null || Math.abs(e - 2.2) > 0.11) return "工作点不在 I_C ≈ 2 mA（U_E ≈ 2.2 V）"; return both(ctx); },
    sat: (ctx) => { const e = dcAt(ctx, "amp", "e"), t = thdOf(ctx); if (typeof t === "string") return t; if (!(e > 3.0)) return "R_W 再调小：要让 I_C 大到管子进饱和区"; return t > 5 ? both(ctx) : "THD 还不到 5%：失真不明显，输入再加大或 R_W 再调小"; },
    cut: (ctx) => { const e = dcAt(ctx, "amp", "e"), t = thdOf(ctx); if (typeof t === "string") return t; if (!(e < 1.0)) return "R_W 再调大：要让 I_C 小到管子在负半周截止"; return t > 5 ? both(ctx) : "THD 还不到 5%：输入再加大一些"; },
    max: (ctx) => { const e = dcAt(ctx, "amp", "e"), t = thdOf(ctx); if (typeof t === "string") return t; if (!(e > 1.6 && e < 3.0)) return "工作点调回 I_C ≈ 2 mA 附近"; return t >= 0.8 && t <= 3.5 ? both(ctx) : t < 0.8 ? "输出还没开始削顶（THD < 1%）：输入再加大" : "已经明显削顶（THD > 3%）：输入减小一点"; },
  },
  ic2: (ctx) => { const e = dcAt(ctx, "base", "e"); return e != null && Math.abs(e - 2.2) <= 0.05 ? null : "先调 R_W 使 U_E = 2.20 V（±0.05 V）"; },
  checks: {
    psset: (ctx) => supplyOn(ctx, 12),
    ic2: (ctx) => supplyOn(ctx, 12) && !L["J5-6"].ic2(ctx),
    gen: (ctx) => genSine(ctx, 1000, 0.1) && ctx.match("amp").ok && !both(ctx),
  },
  truth(ctx, k) {
    const f = ctx.B.gen.freq;
    if (k === "amp") return { g: gain(ctx, "amp", "i", "o", f) };
    if (k === "open") return { g: gain(ctx, "open", "i", "o", f) };
    return null;
  },
  results(ctx) {
    const v = (k, c) => ctx.val(k, c || "x"), B = ctx.B, ta = ctx.truth("amp"), to = ctx.truth("open"), re = B.real.R1k + B.real.R100;
    const need = (x, w) => (x == null ? { v: null, why: w } : null);
    return {
      ic: need(v("ve"), "先记 U_E") || { v: v("ve") / re * 1000, tol: 0.02 * v("ve") / re * 1000, hint: "I_C ≈ I_E = U_E / (R_F + R_E)" },
      uce: need(v("vc") != null && v("ve") != null ? 1 : null, "先记 U_C、U_E") || { v: v("vc") - v("ve"), tol: 0.02, hint: "U_CE = U_C − U_E" },
      av: need(ta && ta.g, "先记带负载的一行") || { v: ta.g, tol: 0.08 * ta.g, hint: "|A_u| = U_o / U_i" },
      avo: need(to && to.g, "先记空载的一行") || { v: to.g, tol: 0.08 * to.g },
      ro: need(ta && to && ta.g && to.g ? 1 : null, "要有带载和空载两行") || { v: B.real.R2k2 * (to.g / ta.g - 1), tol: 0.12 * B.real.R2k2 * (to.g / ta.g - 1), hint: "R_o = R_L (U_o空载/U_o带载 − 1)" },
      uom: need(v("max", "vo"), "先记最大不失真输出那一行") || { v: v("max", "vo"), tol: 0.03 * v("max", "vo"), hint: "就是你记下的那一行的输出峰峰值" },
    };
  },
  explain(ctx, w) {
    const ic = w.ic.v / 1000, rl = par(ctx.B.real.R2k2, ctx.B.real.R2k2), re = 0.02585 / ic;
    return `I_C = ${(ic * 1000).toFixed(2)} mA：r_e = V_T/I_C ≈ ${re.toFixed(1)} Ω，|A_u| ≈ (R_C∥R_L)/(r_e + R_F) ≈ ${(rl / (re + ctx.B.real.R100)).toFixed(1)}，实测 ${w.av.v.toFixed(1)}。输出往下最多摆到 U_CE 只剩约 0.3 V（饱和），往上最多摆 I_C·(R_C∥R_L) ≈ ${(ic * rl).toFixed(2)} V（截止）——两边一样大时不失真输出最大。`;
  },
};

// ------------------------------------------------------------------------ J5-7 称重平台
const lcOf = (ctx) => ctx.part("full", "LC");
function kgIs(ctx, kg, opt = {}) {
  const p = lcOf(ctx); if (!p) return `电路不是原理图的接法：${ctx.match("full").why}`;
  if (!pm12(ctx)) return "±12 V 电源没打开（或进了 CC）";
  if (p.kg !== kg) return kg ? `传感器上应放 ${kg} kg` : "传感器上要空盘";
  if (opt.fresh && p.bent) return "传感器已经被超载压坏，零点变了：这一行只能在超载之前记";
  return null;
}
const outIs = (ctx, lo, hi, why) => { const m = ctx.match("full"); const v = m.ok ? ctx.B.dcVolts([ctx.holeOn(m.map.out)])[0] : null; return v != null && v >= lo && v <= hi ? null : why; };
L["J5-7"] = {
  conds: {
    exc: (ctx, sn) => dcv(sn) || (lcOf(ctx) && pm12(ctx) ? null : "电路接好、电源打开再量") || ctx.leads("full", "vcc", "gnd"),
    b0: (ctx, sn) => dcv(sn) || kgIs(ctx, 0, { fresh: true }) || ctx.leads("full", "sp", "sn"),
    b5: (ctx, sn) => dcv(sn) || kgIs(ctx, 5, { fresh: true }) || ctx.leads("full", "sp", "sn"),
    zero: (ctx, sn) => dcv(sn) || kgIs(ctx, 0, { fresh: true }) || ctx.leads("full", "out", "gnd") || outIs(ctx, -0.010, 0.010, "输出还没调到 ±10 mV 以内：继续转调零电位器"),
    o1: (ctx, sn) => dcv(sn) || kgIs(ctx, 5, { fresh: true }) || (ctx.okRows("zero").length ? null : "先调零并记下调零那一行") || ctx.leads("full", "o1", "gnd"),
    cal: (ctx, sn) => dcv(sn) || kgIs(ctx, 5, { fresh: true }) || ctx.leads("full", "out", "gnd") || outIs(ctx, 4.990, 5.010, "5 kg 时输出要调到 5.000 V（±10 mV）：转 R_W"),
    l05: (ctx, sn) => dcv(sn) || kgIs(ctx, 0.5, { fresh: true }) || (ctx.okRows("cal").length ? null : "先标定") || ctx.leads("full", "out", "gnd"),
    l1: (ctx, sn) => dcv(sn) || kgIs(ctx, 1, { fresh: true }) || (ctx.okRows("cal").length ? null : "先标定") || ctx.leads("full", "out", "gnd"),
    l2: (ctx, sn) => dcv(sn) || kgIs(ctx, 2, { fresh: true }) || (ctx.okRows("cal").length ? null : "先标定") || ctx.leads("full", "out", "gnd"),
    over: (ctx, sn) => dcv(sn) || kgIs(ctx, 20) || ctx.leads("full", "out", "gnd"),
    after: (ctx, sn) => dcv(sn) || kgIs(ctx, 0) || (lcOf(ctx).bent ? null : "这一行在超载之后记") || ctx.leads("full", "out", "gnd"),
  },
  checks: { pm12: pm12 },
  results(ctx) {
    const v = (k) => ctx.val(k, "x"), need = (ks, w) => (ks.every((k) => v(k) != null) ? null : { v: null, why: w });
    const sens = v("b5") != null && v("b0") != null && v("exc") ? (v("b5") - v("b0")) / v("exc") : null;
    const lin = ["l05", "l1", "l2"].every((k) => v(k) != null) ? Math.max(...[["l05", 0.5], ["l1", 1], ["l2", 2]].map(([k, kg]) => Math.abs(v(k) - kg) * 1000)) : null;
    return {
      sens: need(["exc", "b0", "b5"], "先记 U_exc 和两次电桥输出") || { v: sens, tol: 0.01 * Math.abs(sens) + 0.002, hint: "(U_b5 − U_b0)/U_exc，单位 mV/V" },
      ad: need(["b0", "b5", "o1"], "先记电桥输出和 U_o1") || { v: Math.abs(v("o1")) / (Math.abs(v("b5") - v("b0")) / 1000), tol: 0.02 * Math.abs(v("o1")) / (Math.abs(v("b5") - v("b0")) / 1000), hint: "U_o1 用 V、电桥输出用 mV，单位要统一" },
      a2: need(["cal", "o1"], "先记 U_o1 和标定那一行") || { v: v("cal") / Math.abs(v("o1")), tol: 0.01 * v("cal") / Math.abs(v("o1")) + 0.005, hint: "A2 = 5.000 V / |U_o1|" },
      lin: lin == null ? { v: null, why: "先记 0.5、1、2 kg 三行" } : { v: lin, tol: 1.5, hint: "示值 1 mV = 1 g，取三点里差得最多的（克）" },
      shift: need(["after"], "先记超载后空盘那一行") || { v: Math.abs(v("after")) * 1000, tol: 0.01 * Math.abs(v("after")) * 1000 + 1.5, hint: "超载后空盘示值（克）" },
    };
  },
  explain(ctx, w) {
    const B = ctx.B;
    return `你的传感器实际灵敏度 ${(B.real.LC5 * 1000).toFixed(3)} mV/V（出厂散布 ±10%，示例值），实测 ${w.sens.v.toFixed(3)}；差动级 R_F/R_1 = ${(B.real.R100k / B.real.R1k).toFixed(1)}。标定把每只传感器的灵敏度差别吃掉了，调零把电桥不平衡和运放失调吃掉了；超载压坏的零点 ${w.shift.v.toFixed(0)} g 却要重新调零、标定，漂得多了只能换传感器——所以秤都标“最大称量”。`;
  },
};

// ------------------------------------------------------------------------ J5-8 组合逻辑与计数器（数字实验箱 + 逻辑分析仪）
const LGC = () => root.WQLOGIC;
const chip = (B, t) => B.parts.find((p) => p.type === t && !p.dmg);
// the analyzer channel whose clip sits on a chip pin's net
function laOn(B, p, pin) { if (!p) return null; const N = B.nets(), n = N(p.pins[pin - 1]); for (let k = 0; k < 8; k++) if (B.clips["la" + k] && N(B.clips["la" + k]) === n) return k; return null; }
const qOf = (B) => (lg) => { const p = chip(B, "U74161"); return p ? lg.chips[p.id].q : null; };
function period(B, n) {                     // the counter's cycle length over 2n clock pulses (null: not a clean cycle)
  if (!chip(B, "U74161") || !LGC().L(B).on) return null;
  const s = LGC().sequence(B, 2 * n, qOf(B)); for (let L = 2; L <= 16; L++) { let ok = true; for (let i = L; i < s.length; i++) if (s[i] !== s[i - L]) { ok = false; break; } if (ok) return { L, max: Math.max(...s.slice(0, L)) }; }
  return null;
}
const isMod = (B, n) => { const p = period(B, n); return !!(p && p.L === n && p.max === n - 1); };
// the cursors on a pulse (or one period) of channel k in the analyzer's capture, within 0.3 division at each end
function cursorsOn(ctx, k, kind) {
  const la = ctx.ui.la, cap = la && la.cap, r = ctx.ui.laRead;
  if (!cap || !cap.trig) return "逻辑分析仪没触发（触发源、沿选对了吗？）";
  if (!r) return "打开光标，X1、X2 卡在要量的两条边上";
  const tol = 0.3 * cap.tdiv, lo = Math.min(r.t1, r.t2), hi = Math.max(r.t1, r.t2);
  let spans;
  if (kind === "low") spans = LGC().pulses(cap, k, 0);
  else { const ed = cap.rows[k].filter((x, i) => i > 0 && x[1] === 1).map((x) => x[0]); spans = ed.slice(1).map((t, i) => [ed[i], t]); }
  if (!spans.length) return kind === "low" ? "屏幕上没看到这个负脉冲：时基调快到 10～20 ns/div" : "屏幕上要有完整的一个周期（两个上升沿）";
  return spans.some(([a, b]) => Math.abs(a - lo) <= tol && Math.abs(b - hi) <= tol) ? null : "光标没卡准：X1 卡在起始边、X2 卡在结束边（误差 0.3 格以内）";
}
L["J5-8"] = {
  conds: {
    tt: (ctx) => (LGC().L(ctx.B).on ? null : "实验箱电源没开"),
    seq: (ctx) => (isMod(ctx.B, 6) ? null : "电路还不是六进制计数器（0→5 循环）：查 CLR̄ 接的是哪两个输出"),
    glitch: (ctx) => {
      const B = ctx.B; if (!isMod(B, 6)) return "先接好六进制计数器";
      const k = laOn(B, chip(B, "U74161"), 1); if (k == null) return "逻辑分析仪要有一个通道夹在 CLR̄（161 的 1 脚）上";
      if (ctx.ui.la.tdiv > 5e-8) return "时基调到 50 ns/div 以下才看得清这个窄脉冲"; return cursorsOn(ctx, k, "low");
    },
    p12: (ctx) => {
      const B = ctx.B; if (!isMod(B, 12)) return "电路还不是十二进制计数器（0→11 循环）";
      if (LGC().L(B).clk !== "1000") return "CP 选 1 kHz 连续时钟";
      const k = laOn(B, chip(B, "U74161"), 11); if (k == null) return "逻辑分析仪要有一个通道夹在 QD（161 的 11 脚）上"; return cursorsOn(ctx, k, "period");
    },
  },
  checks: {
    maj: (ctx) => { const t = LGC().truthTable(ctx.B, "led1"); return JSON.stringify(t) === "[0,0,0,1,0,1,1,1]"; },
    tt8: (ctx) => new Set(ctx.okRows("tt").map((r) => r.sn.lg.sw.slice(0, 3).join(""))).size === 8,
    m6: (ctx) => isMod(ctx.B, 6),
    la: (ctx) => { const B = ctx.B, p = chip(B, "U74161"); if (!p || !B.clips.laG || !B.clips.lgG || B.nets()(B.clips.laG) !== B.nets()(B.clips.lgG)) return false; return [2, 14, 13, 12, 1].every((pin) => laOn(B, p, pin) != null); },
    m12: (ctx) => isMod(ctx.B, 12),
    run: (ctx) => { const B = ctx.B, la = ctx.ui.la; return isMod(B, 6) && LGC().L(B).clk === "1000" && la && la.tdiv <= 2e-8 && la.edge === "fall" && la.src === laOn(B, chip(B, "U74161"), 1); },
    nopwr: (ctx) => { const B = ctx.B, p = chip(B, "U7448"), N = B.nets(); return !!(p && chip(B, "U74161") && LGC().L(B).on && B.clips.lgV && N(p.pins[15]) !== N(B.clips.lgV) && LGC().state(B).segs === ""); },
  },
  results(ctx) {
    const tt = ctx.okRows("tt"), seen = {}; for (const r of tt) seen[r.sn.lg.sw.slice(0, 3).join("")] = r.vals.y;
    const g = ctx.val("glitch", "w"), p = ctx.val("p12", "p");
    return {
      ones: Object.keys(seen).length < 8 ? { v: null, why: "八种组合都要记" } : { v: Object.values(seen).filter((y) => y === 1).length, tol: 0.01, hint: "表里 Y = 1 的行数（应是 4：三人里至少两人同意）" },
      w: g == null ? { v: null, why: "先量 CLR̄ 负脉冲" } : { v: g, tol: 0.02 * g + 0.5, hint: "就是你光标量出的宽度（ns）" },
      gates: g == null ? { v: null, why: "先量 CLR̄ 负脉冲" } : { v: g / (LGC().TD * 1e9), tol: 0.6, hint: "脉冲宽度 ÷ 一级门延迟 10 ns" },
      n12: p == null ? { v: null, why: "先量 QD 的周期" } : { v: p * 1e-3 * 1000, tol: 0.2, hint: "N = QD 周期 × 时钟频率（1 kHz）" },
    };
  },
  explain: (ctx, w) => `CLR̄ 的负脉冲约 ${w.w.v.toFixed(0)} ns ≈ ${w.gates.v.toFixed(1)} 级门延迟：计数器一到 6，与非门 10 ns 后拉低 CLR̄，161 再过 10～20 ns 清零，QB、QC 一落，与非门又抬起来——状态 6 只存在几十纳秒，肉眼和数码管都看不到，可它确实出现过。异步清零的毛刺会让后面接的电路误动作，所以要求高的设计用同步置数（LOAD̄）代替异步清零。`,
};

// ------------------------------------------------------------------------ 电工实验台（J5-3、J5-4、J5-9）
const PWv = (ctx) => ctx.B.pw;
const nOf = (P) => { const N = P.nets(); return (t) => N(t); };
const sameNet = (P, a, b) => { const N = P.nets(); return N(a) === N(b); };
const across = (P, a, b, x, y) => { const N = P.nets(); return (N(a) === N(x) && N(b) === N(y)) || (N(a) === N(y) && N(b) === N(x)); };
// the voltmeter's two probes across terminals a, b (either way round: an AC voltmeter has no sign)
function vmOn(ctx, a, b, what) { const P = PWv(ctx); if (!P.vm.r || !P.vm.b) return "电压表两支表笔都要搭上"; return across(P, P.vm.r, P.vm.b, a, b) ? null : `表笔没有搭在${what}两端`; }
const plugIs = (ctx, id, what) => (PWv(ctx).plug === id ? null : `电流插头要插在“${what}”插孔里`);
const brk = (ctx) => (PWv(ctx).on ? null : "电源开关没合上");

// J5-3 日光灯：接线按资料里的图（总电流插孔、灯管支路插孔、电容支路插孔、功率表在总线上）
function lampWired(P) {
  const N = nOf(P);
  return N("W.I*") === N("M.L") && N("W.U*") === N("M.L") && N("W.U") === N("M.N") && N("W.I") === N("J.a") &&
    N("J.b") === N("JL.a") && N("J.b") === N("JC.a") && across(P, "BL.a", "BL.b", "JL.b", "T.A1") && N("T.B2") === N("M.N") &&
    across(P, "S.a", "S.b", "T.A2", "T.B1") && across(P, "CB.a", "CB.b", "JC.b", "M.N");
}
const capUF = (P) => +(root.WQPOWER.capOf(P.mod("CB")) * 1e6).toFixed(1);
const lit = (ctx) => { const P = PWv(ctx); return brk(ctx) || (lampWired(P) ? null : "接线和资料里的图对不上") || (P.mod("T").st.lit ? null : "灯管还没点亮"); };
L["J5-3"] = {
  conds: {
    u0: (ctx) => lit(ctx) || (capUF(PWv(ctx)) === 0 ? null : "这一行在不接电容（C = 0）时记") || vmOn(ctx, "M.L", "M.N", "电源"),
    ul: (ctx) => lit(ctx) || (capUF(PWv(ctx)) === 0 ? null : "这一行在 C = 0 时记") || vmOn(ctx, "T.A1", "T.B2", "灯管"),
    ub: (ctx) => lit(ctx) || (capUF(PWv(ctx)) === 0 ? null : "这一行在 C = 0 时记") || vmOn(ctx, "BL.a", "BL.b", "镇流器"),
    i0: (ctx) => lit(ctx) || (capUF(PWv(ctx)) === 0 ? null : "这一行在 C = 0 时记") || plugIs(ctx, "J", "总电流 I"),
    cc: (ctx) => lit(ctx) || plugIs(ctx, "J", "总电流 I"),
    comp: (ctx) => { const w = lit(ctx) || plugIs(ctx, "J", "总电流 I"); if (w) return w; const r = PWv(ctx).read(); return r.pf && r.pf.v >= 0.9 && !r.pf.lead ? null : "cos φ 还没补偿到 0.9 以上（而且要是感性 L）"; },
    ic: (ctx) => lit(ctx) || (capUF(PWv(ctx)) > 0 ? null : "电容箱至少合上一只电容") || plugIs(ctx, "JC", "电容支路 I_C"),
  },
  checks: {
    wire: (ctx) => lampWired(PWv(ctx)),
    lit: (ctx) => !lit(ctx),
    cc6: (ctx) => new Set(ctx.okRows("cc").map((r) => r.sn.truth && r.sn.truth.c)).size >= 6,
    over: (ctx) => { const P = PWv(ctx); if (lit(ctx) || capUF(P) < 6.8) return false; const r = P.read(); return !!(r.pf && r.pf.lead); },
    nostarter: (ctx) => !lit(ctx) && !PWv(ctx).mod("S").st.present,
  },
  truth(ctx, k) { if (k === "cc" || k === "comp" || k === "ic") return { c: capUF(PWv(ctx)) }; return null; },
  results(ctx) {
    const v = (k, c) => ctx.val(k, c), U = v("u0", "u"), I0 = v("i0", "i"), P0 = v("i0", "p");
    const tan = (c) => Math.sqrt(1 - c * c) / c;
    const cc = ctx.okRows("cc"); const best = cc.length ? cc.reduce((a, b) => (b.vals.i < a.vals.i ? b : a)) : null;
    const icr = ctx.okRows("ic").slice(-1)[0];
    const pf1 = U && I0 && P0 ? P0 / (U * I0) : null;
    return {
      pf1: pf1 == null ? { v: null, why: "先记 C = 0 时的 U、I、P" } : { v: pf1, tol: 0.01, hint: "cos φ1 = P / (U·I)" },
      cneed: pf1 == null ? { v: null, why: "先记 C = 0 时的 U、I、P" } : { v: P0 * (tan(pf1) - tan(0.9)) / (2 * Math.PI * 50 * U * U) * 1e6, tol: 0.03 * P0 * (tan(pf1) - tan(0.9)) / (2 * Math.PI * 50 * U * U) * 1e6, hint: "C = P (tan φ1 − tan φ2) / (ωU²)，φ2 = arccos 0.9（µF）" },
      cmin: best ? { v: best.sn.truth.c, tol: 0.05, hint: "你表里总电流最小的那一行的 C（µF）" } : { v: null, why: "先记一组 C 和 I" },
      icth: icr && U ? { v: 2 * Math.PI * 50 * icr.sn.truth.c * 1e-6 * U * 1000, tol: 0.02 * 2 * Math.PI * 50 * icr.sn.truth.c * 1e-6 * U * 1000, hint: "I_C = ωCU（mA）" } : { v: null, why: "先记 U 和电容支路电流那一行" },
    };
  },
  explain: (ctx, w) => `未补偿 cos φ1 = ${w.pf1.v.toFixed(3)}：灯管和镇流器串联，镇流器的电感让电流落后电压。并联 ${w.cneed.v.toFixed(2)} µF 就能补到 0.9；补到总电流最小（约 ${w.cmin.v} µF）时 cos φ 接近 1。再加电容就过补偿，电流超前、总电流又变大。有功功率始终不变——电容只“搬运”无功。工厂里成组电机、机器人工作站的配电柜都装补偿电容，供电局按功率因数考核。`,
};

// J5-4 三相星形负载
function starWired(P, neutral) {
  const N = nOf(P), ok = [["L1", "JA", "GA"], ["L2", "JB", "GB"], ["L3", "JC", "GC"]].every(([l, j, g]) => across(P, j + ".a", j + ".b", "M." + l, g + ".a"));
  if (!ok || N("GA.x") !== N("GB.x") || N("GB.x") !== N("GC.x")) return false;
  const nl = across(P, "JN.a", "JN.b", "GA.x", "M.N");
  return neutral === undefined ? true : neutral ? nl : !nl && N("GA.x") !== N("M.N");
}
const lampsOn = (P) => ["GA", "GB", "GC"].map((g) => P.mod(g).st.on.filter((x, i) => x && !P.mod(g).st.dead[i]).length);
const cfg = (ctx, neutral, want, what) => { const P = PWv(ctx); if (brk(ctx)) return brk(ctx); if (!starWired(P, neutral)) return neutral ? "要星形接法、接中线（经 JN 插孔到 N）" : "要星形接法、断开中线"; return JSON.stringify(lampsOn(P)) === JSON.stringify(want) ? null : `灯组要${what}`; };
const BAL = [3, 3, 3], UNB = [3, 2, 1];
L["J5-4"] = {
  conds: {
    ul: (ctx) => brk(ctx) || vmOn(ctx, "M.L1", "M.L2", "L1、L2"),
    up: (ctx) => brk(ctx) || vmOn(ctx, "M.L1", "M.N", "L1、N"),
    bal_u: (ctx) => cfg(ctx, true, BAL, "每相三只全开") || vmOn(ctx, "GA.a", "GA.x", "A 相灯组"),
    bal_i: (ctx) => cfg(ctx, true, BAL, "每相三只全开") || plugIs(ctx, "JA", "I_A"),
    bal_in: (ctx) => cfg(ctx, true, BAL, "每相三只全开") || plugIs(ctx, "JN", "中线 I_N"),
    unb_ua: (ctx) => cfg(ctx, true, UNB, "A 三只、B 两只、C 一只") || vmOn(ctx, "GA.a", "GA.x", "A 相灯组"),
    unb_ub: (ctx) => cfg(ctx, true, UNB, "A 三只、B 两只、C 一只") || vmOn(ctx, "GB.a", "GB.x", "B 相灯组"),
    unb_uc: (ctx) => cfg(ctx, true, UNB, "A 三只、B 两只、C 一只") || vmOn(ctx, "GC.a", "GC.x", "C 相灯组"),
    unb_ia: (ctx) => cfg(ctx, true, UNB, "A 三只、B 两只、C 一只") || plugIs(ctx, "JA", "I_A"),
    unb_ib: (ctx) => cfg(ctx, true, UNB, "A 三只、B 两只、C 一只") || plugIs(ctx, "JB", "I_B"),
    unb_ic: (ctx) => cfg(ctx, true, UNB, "A 三只、B 两只、C 一只") || plugIs(ctx, "JC", "I_C"),
    unb_in: (ctx) => cfg(ctx, true, UNB, "A 三只、B 两只、C 一只") || plugIs(ctx, "JN", "中线 I_N"),
    nn_ua: (ctx) => cfg(ctx, false, UNB, "A 三只、B 两只、C 一只") || vmOn(ctx, "GA.a", "GA.x", "A 相灯组"),
    nn_ub: (ctx) => cfg(ctx, false, UNB, "A 三只、B 两只、C 一只") || vmOn(ctx, "GB.a", "GB.x", "B 相灯组"),
    nn_uc: (ctx) => cfg(ctx, false, UNB, "A 三只、B 两只、C 一只") || vmOn(ctx, "GC.a", "GC.x", "C 相灯组"),
    nn_u0: (ctx) => cfg(ctx, false, UNB, "A 三只、B 两只、C 一只") || vmOn(ctx, "GA.x", "M.N", "中性点 N′ 与电源中线 N"),
  },
  checks: {
    star: (ctx) => starWired(PWv(ctx), true),
    bal: (ctx) => !cfg(ctx, true, BAL, ""),
    unb: (ctx) => !cfg(ctx, true, UNB, ""),
    non: (ctx) => !cfg(ctx, false, UNB, ""),
  },
  results(ctx) {
    const v = (k, c) => ctx.val(k, c || "u"), a = (k) => ctx.val(k, "i");
    const ia = a("unb_ia"), ib = a("unb_ib"), ic = a("unb_ic");
    const inc = ia != null && ib != null && ic != null ? Math.hypot(ia - 0.5 * ib - 0.5 * ic, (Math.sqrt(3) / 2) * (ic - ib)) * 1000 : null;
    return {
      r3: v("ul") && v("up") ? { v: v("ul") / v("up"), tol: 0.005, hint: "U_L / U_P" } : { v: null, why: "先记线电压和相电压" },
      inb: a("bal_in") != null ? { v: a("bal_in") * 1000, tol: Math.abs(a("bal_in")) * 10 + 0.5, hint: "对称负载的中线电流（mA）" } : { v: null, why: "先记对称时的中线电流" },
      inc: inc == null ? { v: null, why: "先记不对称时的三个相电流" } : { v: inc, tol: 0.02 * inc + 1, hint: "|I_A + I_B∠−120° + I_C∠120°|（mA），和实测 I_N 比较" },
      shift: v("nn_u0") != null ? { v: v("nn_u0"), tol: 0.01 * v("nn_u0") + 0.2, hint: "就是你记下的 U_N′N" } : { v: null, why: "先记断中线时的 U_N′N" },
    };
  },
  explain: (ctx, w) => `星形接法 U_L = √3 U_P（实测 ${w.r3.v.toFixed(3)}）。负载对称时三相电流相量和为零，中线几乎没电流；不对称时中线电流 ${w.inc.v.toFixed(0)} mA。断了中线，中性点漂移 ${w.shift.v.toFixed(0)} V：灯少的那相电压升高、灯泡过亮甚至烧毁，灯多的那相发暗——所以三相四线制的中线上不许装保险丝和开关。`,
};

// J5-9 安全用电（TT 系统）
const ldFault = (P) => P.mod("D").st.fault;
const viaRcd = (P) => across(P, "R.Li", "R.Ni", "M.L", "M.N") && across(P, "R.Lo", "R.No", "D.L", "D.N") && sameNet(P, "R.Li", "M.L") && sameNet(P, "R.Lo", "D.L");
const direct = (P) => sameNet(P, "D.L", "M.L") && sameNet(P, "D.N", "M.N");
const earthed = (P) => sameNet(P, "D.PE", "G.PE");
const bodyOn = (P) => across(P, "H.h", "H.f", "D.PE", "J.a") && sameNet(P, "J.b", "M.E");
function tcfg(ctx, mode) {
  const P = PWv(ctx); if (!bodyOn(P)) return "人体模型接在外壳和大地之间（经人体电流插孔 J）"; if (!ldFault(P)) return "打开“碰壳故障”";
  if (mode === "un") return direct(P) && !earthed(P) ? brk(ctx) : "这一步：设备直接接电源，外壳不接地";
  if (mode === "pe") return direct(P) && earthed(P) ? brk(ctx) : "这一步：设备直接接电源，外壳接接地极";
  if (mode === "rcd") return viaRcd(P) && earthed(P) ? (P.mod("R").st.trip ? null : "漏电保护器还没动作") : "这一步：设备经漏电保护器接电源，外壳接地";
  return null;
}
const leakOn = (P) => across(P, "K.a", "K.b", "R.Lo", "JK.a") && sameNet(P, "JK.b", "M.E") && viaRcd(P);
L["J5-9"] = {
  conds: {
    un_u: (ctx) => tcfg(ctx, "un") || vmOn(ctx, "D.PE", "M.E", "外壳与大地"),
    un_i: (ctx) => tcfg(ctx, "un") || plugIs(ctx, "J", "人体电流"),
    pe_u: (ctx) => tcfg(ctx, "pe") || vmOn(ctx, "D.PE", "M.E", "外壳与大地"),
    pe_i: (ctx) => tcfg(ctx, "pe") || plugIs(ctx, "J", "人体电流"),
    rcd_u: (ctx) => tcfg(ctx, "rcd") || vmOn(ctx, "D.PE", "M.E", "外壳与大地"),
    um: (ctx) => brk(ctx) || vmOn(ctx, "M.L", "M.N", "电源 L、N"),
    lk: (ctx) => { const P = PWv(ctx); if (!leakOn(P)) return "漏电试验：经漏电保护器供电，漏电试验电阻从 Lo 经插孔 JK 接大地"; if (ldFault(P)) return "先关掉碰壳故障"; if (P.mod("R").st.trip) return "漏电保护器已经跳了：复位后从大电阻重新来"; return brk(ctx) || plugIs(ctx, "JK", "漏电电流"); },
  },
  checks: {
    w1: (ctx) => { const P = PWv(ctx); return direct(P) && bodyOn(P) && !earthed(P); },
    fault: (ctx) => { const P = PWv(ctx); return ldFault(P) && P.on && direct(P) && bodyOn(P); },
    w2: (ctx) => { const P = PWv(ctx); return direct(P) && earthed(P) && bodyOn(P); },
    trip: (ctx) => !tcfg(ctx, "rcd"),
    test: (ctx) => ctx.B.events.some((e) => e.kind === "rcd" && /试验按钮/.test(e.text)),
    lktrip: (ctx) => { const P = PWv(ctx); return leakOn(P) && P.mod("R").st.trip && !ldFault(P) && !!P.mod("R").st.lastTrip && ctx.okRows("lk").length >= 3; },
  },
  results(ctx) {
    const P = PWv(ctx), v = (k, c) => ctx.val(k, c), U = v("um", "u"), R = P.mod("R").st;
    const K = root.WQPOWER.K, rt = R.lastTrip && P.mod("K").st ? K.LEAK[P.mod("K").st.i] : null;
    return {
      ib: v("un_i", "i") != null ? { v: v("un_i", "i") * 1000, tol: Math.abs(v("un_i", "i")) * 10 + 0.5, hint: "不接地时流过人体的电流（mA）" } : { v: null, why: "先记不接地时的人体电流" },
      ratio: v("pe_u", "u") != null && U ? { v: v("pe_u", "u") / U, tol: 0.01, hint: "U_外壳 / U ≈ R_g/(R_g + R_n)" } : { v: null, why: "先记接地时外壳电压和电源电压" },
      itrip: rt && U ? { v: U / rt * 1000, tol: 0.03 * U / rt * 1000, hint: "动作那一档：U / R_漏（mA）" } : { v: null, why: "先做漏电动作电流试验（让它跳一次）、记电源电压" },
    };
  },
  explain: (ctx, w) => `不接地：外壳带近 220 V，流过人体 ${w.ib.v.toFixed(0)} mA——远超 30 mA 的致命界限。只接地：外壳电压降到 ${(w.ratio.v * 100).toFixed(0)}% 左右，仍有一百多伏，而 27 A 左右的故障电流还要十几秒才让断路器跳——TT 系统光靠接地不安全。接地加漏电保护器：剩余电流一过动作值（你这只约 ${w.itrip.v.toFixed(0)} mA）0.03 s 内切断。`,
};

// ------------------------------------------------------------------------ 电气控制柜（J5-5 电动机正反转）
const CAB = (ctx) => ctx.B.cab;
const motor = (C) => C.ofType("motor")[0].st;
// the main circuit wired terminal to terminal: supply → QF → FU1 → KM1 → FR → motor, the same phase on each path
function mainWired(C) {
  const N = C.wnet(), P = [["L1", "1", "2", "U"], ["L2", "3", "4", "V"], ["L3", "5", "6", "W"]];
  return P.every(([l, a, b, m]) => N("SUP." + l) === N("QF." + a) && N("QF." + b) === N("FU1." + a) && N("FU1." + b) === N("KM1." + a) &&
    N("KM1." + b) === N("FR." + a) && N("FR." + b) === N("M." + m));
}
const probesOn = (C, a, b, what) => { const { r, b: k } = C.dmm; if (!r || !k) return "万用表两支表笔都要搭上"; const N = C.nets(); return (N(r) === N(a) && N(k) === N(b)) || (N(r) === N(b) && N(k) === N(a)) ? null : `表笔没有搭在${what}两端`; };
const dead = (C) => (C.live() ? "量电阻要先分断 QF（断电）" : null);
const runs = (C) => { const m = motor(C); return m.dir && !m.jam && Math.abs(m.n) > 0.9 ? null : "电动机要在正常运转（不堵转）时测"; };
L["J5-5"] = {
  conds: {
    rcoil: (ctx) => dead(CAB(ctx)) || probesOn(CAB(ctx), "KM1.A1", "KM1.A2", "KM1 线圈"),
    rwind: (ctx) => dead(CAB(ctx)) || probesOn(CAB(ctx), "M.U", "M.V", "电动机 U、V"),
    i0: (ctx) => runs(CAB(ctx)),
    tt: (ctx) => { const C = CAB(ctx); return C.ofType("fr")[0].st.tripT != null ? "热继电器动作过：这一行在堵转试验之前记" : motor(C).travel == null ? "工作台还没在 SQ1、SQ2 之间自动走完一趟" : null; },
    fr: (ctx) => (CAB(ctx).ofType("fr")[0].st.tripT != null ? null : "热继电器还没因堵转动作"),
  },
  checks: {
    main: (ctx) => mainWired(CAB(ctx)),
    jog: (ctx) => !!CAB(ctx).flags.jog,
    hold: (ctx) => !!CAB(ctx).flags.hold,
    stop: (ctx) => !!CAB(ctx).flags.stopped,
    short: (ctx) => !!CAB(ctx).flags.short,
    fuses: (ctx) => !!CAB(ctx).flags.fuses,
    ilock: (ctx) => !!CAB(ctx).flags.ilock,
    rev: (ctx) => !!CAB(ctx).flags.rev,
    direct: (ctx) => !!CAB(ctx).flags.direct,
    auto: (ctx) => (CAB(ctx).flags.autoRev || 0) >= 2,
  },
  results(ctx) {
    const v = (k, c) => ctx.val(k, c), tt = v("tt", "t"), i0 = v("i0", "i"), rw = v("rwind", "r"), K = root.WQCABINET.K;
    return {
      speed: tt ? { v: (K.XMAX - 2 * K.SQ) / tt, tol: 0.03 * (K.XMAX - 2 * K.SQ) / tt + 0.3, hint: "v = 两只行程开关之间的距离 380 mm ÷ 行程时间（含起动的零点几秒）" } : { v: null, why: "先记行程时间" },
      pct: i0 ? { v: (i0 / K.IN) * 100, tol: 1, hint: "空载电流 ÷ 额定电流 2.0 A（%）" } : { v: null, why: "先记空载电流" },
      rph: rw ? { v: rw / 2, tol: 0.1, hint: "星形接法，U–V 之间是两相绕组串联：R相 = R_UV / 2" } : { v: null, why: "先量 U、V 之间的电阻" },
    };
  },
  explain: (ctx, w) => `不加互锁时，按反转的瞬间 KM1 还没释放 KM2 就吸合，主触点把 L1、L3 直接短接，FU1 两相同时熔断——所以正反转电路一定要互锁。接触器互锁（对方的常闭辅助触点）保证两只不能同时吸合；按钮互锁（复合按钮的常闭触点）让正转中直接按反转也能切过去。工作台 ${w.speed.v.toFixed(0)} mm/s，空载电流只有额定的 ${w.pct.v.toFixed(0)}%；一旦卡死，堵转电流是额定的 6 倍，热继电器几秒内断开控制回路。机器人工作站里的输送线、升降台、夹具的往复运动，都是这套“自锁 + 互锁 + 限位 + 过载”。`,
};

// ------------------------------------------------------------------------ 物理电学仪器台（J2-1、J2-2、J2-7）
const PHv = (ctx) => ctx.B.ph;
const PHK = () => root.WQPHYS;
const pNet = (P) => { const N = P.nets(); return (t) => N(t); };
const pAcross = (P, a, b, x, y) => { const N = P.nets(); return (N(a) === N(x) && N(b) === N(y)) || (N(a) === N(y) && N(b) === N(x)); };
const meterTh = (P) => P.ofType("meter")[0].st.th;
const galvTh = (P) => P.ofType("galv")[0].st.th;
const rbN = (P, id) => PHK().rbNominal(P.mod(id).st);
const uRect = (lim) => lim / Math.sqrt(3);
// the series loop E+ → K → R1 → meter → E− (either meter polarity is "wired"; a reversed one bends on its own)
function loopJ21(P) { const N = pNet(P); return pAcross(P, "K.a", "K.b", "E.+", "R1.0") && N("R1.99999.9") === N("M.+") && N("M.-") === N("E.-"); }
const shunted = (P) => pAcross(P, "R2.0", "R2.99999.9", "M.+", "M.-");
// the voltmeter: R2 in series with the meter, its two ends the voltmeter's terminals
function voltmeter(P) { const N = pNet(P); return !shunted(P) && (N("R2.99999.9") === N("M.+") || N("R2.0") === N("M.+")); }
const vmEnds = (P) => { const N = pNet(P); return N("R2.99999.9") === N("M.+") ? ["R2.0", "M.-"] : ["R2.99999.9", "M.-"]; };
L["J2-1"] = {
  conds: {
    full: (ctx) => { const P = PHv(ctx); if (!loopJ21(P) || shunted(P)) return "电路要接成 E → K → R1 → 表头 → E，R2 先不接"; return Math.abs(meterTh(P) - 100) <= 1.5 ? null : "调 R1 让表头正好满偏（100 格）再记"; },
    half: (ctx) => { const P = PHv(ctx); if (!loopJ21(P) || !shunted(P)) return "R2 要并在表头两端"; return Math.abs(meterTh(P) - 50) <= 1 ? null : "调 R2 让表头正好半偏（50 格）再记"; },
    cal: (ctx) => {
      const P = PHv(ctx), u = P.mod("U").st, [a, b] = vmEnds(P);
      if (!voltmeter(P)) return "先把表头和 R2 串成电压表";
      if (!pAcross(P, a, b, "U.X+", "U.X-")) return "改装的电压表要和电位差计的“未知”端并联，接在同一个被测电压上";
      if (u.k1 !== 10) return "被测电压到 5 V，电位差计要用 ×10 档";
      if (u.k2 !== "x" || u.g !== "fine") return "K2 拨到“未知”，按“G 细”";
      return Math.abs(galvTh(P)) <= 0.5 ? null : "检流计还没指零：调测量盘到平衡再记";
    },
  },
  checks: {
    full: (ctx) => { const P = PHv(ctx); return loopJ21(P) && !shunted(P) && Math.abs(meterTh(P) - 100) <= 1.5; },
    volt: (ctx) => { const P = PHv(ctx), m = P.ofType("meter")[0]; return voltmeter(P) && Math.abs(P.rboxR(P.mod("R2")) + m.st.rg - 5 / 100e-6) <= 0.01 * 5 / 100e-6; },
    std: (ctx) => { const P = PHv(ctx), u = P.mod("U"), i0 = P.solve().I0.get("U"); return u.st.k2 === "std" && u.st.g === "fine" && Math.abs(galvTh(P)) <= 0.5 && Math.abs(i0 - 0.01) <= 0.01 * 0.0005; },
    coarse: (ctx) => { const P = PHv(ctx), u = P.mod("U").st; return u.k2 === "std" && u.g === "coarse" && Math.abs(galvTh(P)) <= 2; },
    calwire: (ctx) => { const P = PHv(ctx); if (!voltmeter(P)) return false; const [a, b] = vmEnds(P); return pAcross(P, a, b, "U.X+", "U.X-") && (pAcross(P, a, b, "RH.C", "RH.A") || pAcross(P, a, b, "RH.C", "RH.B")) && pAcross(P, "RH.A", "RH.B", "E.+", "E.-"); },
    cal5: (ctx) => { const r = ctx.okRows("cal"); return r.length >= 5 && new Set(r.map((x) => Math.round(x.vals.m / 20))).size >= 4; },
  },
  truth(ctx, k) {
    const P = PHv(ctx);
    if (k === "full" || k === "half") return { r1: rbN(P, "R1"), r2: rbN(P, "R2") };
    if (k === "cal") { const [a, b] = vmEnds(P); return { u: P.vb(a, b) }; }
    return null;
  },
  results(ctx) {
    const h = ctx.truth("half"), cal = ctx.okRows("cal");
    if (!h) return { rg: { v: null, why: "先记半偏那一行" }, rm: { v: null, why: "先测出 R_g" }, emax: { v: null, why: "先校准" } };
    const r1 = h.r1, r2 = h.r2, rg = r1 * r2 / (r1 - r2), L = PHK().rbLimit;
    // dR_g from R2 (box limit + reading the half point to 1/5 div of 50) and from R1; both rectangular, k = 2
    const d2 = Math.hypot(uRect(L(r2)), r2 * 0.25 / 50 / Math.sqrt(3)) * (r1 / (r1 - r2)) ** 2, d1 = uRect(L(r1)) * (r2 / (r1 - r2)) ** 2;
    const U = 2 * Math.hypot(d1, d2);
    const errs = cal.map((r) => r.vals.p - r.vals.m * 0.05);
    return {
      rg: { v: rg, tol: 0.002 * rg + 0.5, U, hint: "R_g = R1·R2 / (R1 − R2)，R1、R2 用半偏那一行的示值", uhint: "U 来自 R2、R1 的仪器误差限（0.1 级）和半偏读数 ±0.2 格，按均匀分布、k = 2 合成" },
      rm: { v: 5 / 100e-6 - rg, tol: 0.003 * (5 / 100e-6), hint: "R_m = U/I_g − R_g = 50 kΩ − R_g（Ω）" },
      emax: cal.length >= 5 ? { v: Math.max(...errs.map(Math.abs)) / 5 * 100, tol: 0.05, hint: "最大 |U_电位差计 − U_改装表| ÷ 量程 5 V × 100（%）；改装表示值 = 格数 × 0.05 V" } : { v: null, why: "至少校准五个点" },
    };
  },
  explain: (ctx, w) => `表头内阻 ${w.rg.v.toFixed(0)} Ω（± ${w.rg.U.toFixed(0)} Ω）。R1 只有几十千欧，并上 R2 后总电流变大了一点，直接取 R_g ≈ R2 会偏小——修正公式把这一点补回来。串 ${(w.rm.v / 1000).toFixed(2)} kΩ 改成 5 V 表，用电位差计校准：电位差计平衡时不取电流，测的是电动势本身，比任何电压表都准。最大误差 ${w.emax.v.toFixed(2)}% 量程，据此定改装表的准确度等级（0.5、1.0、1.5、2.5 级取不小于它的那一级）。机器人关节驱动板上的电流采样、电池电压监测，都是“小量程的表头 + 精密电阻”这个思路。`,
};

// J2-2 惠斯通电桥：R1、R2 比率臂，R0 测量臂，X 待测，检流计经保护电阻 RP 跨在桥上
function bridge(P, x, r0) {
  const N = pNet(P), a = N("R1.0"), c = N("R1.99999.9");
  const ends = (id) => (P.mod(id).type === "rbox" ? [N(id + ".0"), N(id + ".99999.9")] : [N(id + ".a"), N(id + ".b")]);
  const [x1, x2] = ends(x), [o1, o2] = ends(r0), [q1, q2] = [N("R2.0"), N("R2.99999.9")];
  const at = (n, e) => e[0] === n || e[1] === n, other = (n, e) => (e[0] === n ? e[1] : e[0]);
  if (!at(a, [x1, x2]) || !at(c, [q1, q2])) return false;
  const d = other(a, [x1, x2]), b = other(c, [q1, q2]);
  if (!(at(d, [o1, o2]) && other(d, [o1, o2]) === b)) return false;
  const sup = pAcross(P, "K.a", "K.b", "E.+", "R1.0") && N("E.-") === b;
  const g = (N("G.+") === c && (N("G.-") === d || (N("G.-") === N("RP.A") && N("RP.C") === d))) || (N("G.-") === c && (N("G.+") === d || (N("G.+") === N("RP.A") && N("RP.C") === d)));
  return sup && g;
}
const protOut = (P) => P.mod("RP").st.pos <= 0.001;
const balanced = (P, x, r0, what) => {
  if (!bridge(P, x, r0)) return `桥路要按图接：R1、R2 比率臂，${what}`;
  if (!P.mod("K").st.on || !P.mod("G").st.key) return "合上 K、按下“电计”";
  if (!protOut(P)) return "保护电阻 RP 还串着：细调平衡时要把它调到 0";
  return Math.abs(galvTh(P)) <= 0.5 ? null : "检流计还没指零";
};
const fourDigits = (P, r0) => (rbN(P, r0) >= 100 ? null : "比率臂没选好：测量臂 R0 不到 100 Ω，连 0.1 Ω 盘在内也凑不够四位有效数字");
L["J2-2"] = {
  conds: {
    bal: (ctx) => balanced(PHv(ctx), "X1", "R0", "X1 和 R0 分在两边") || fourDigits(PHv(ctx), "R0"),
    sens: (ctx) => { const P = PHv(ctx), b = ctx.truth("bal"); if (!b) return "先记平衡那一行"; if (!bridge(P, "X1", "R0") || !protOut(P)) return "保持平衡时的接法、RP 为 0"; const d = rbN(P, "R0") - b.r0; return Math.abs(d) >= 0.5 && Math.abs(galvTh(P)) >= 2 && Math.abs(galvTh(P)) <= 25 ? null : "把 R0 改一点，让检流计偏 2～25 格再记"; },
    swap: (ctx) => balanced(PHv(ctx), "R0", "X1", "X1 和 R0 互换位置") || fourDigits(PHv(ctx), "R0"),
    sg: (ctx) => balanced(PHv(ctx), "X2", "R0", "换上应变片 X2") || fourDigits(PHv(ctx), "R0"),
    th: (ctx) => { const P = PHv(ctx), w = balanced(P, "TH", "R0", "换上热敏电阻 TH"); if (w) return w; const t = P.mod("TH").st; return Math.abs(t.T - t.set) <= 0.2 ? null : "恒温槽温度还没稳定"; },
  },
  checks: {
    bridge: (ctx) => bridge(PHv(ctx), "X1", "R0"),
    ratio: (ctx) => { const P = PHv(ctx), r1 = rbN(P, "R1"), r2 = rbN(P, "R2"); return r1 >= 100 && Math.abs(r1 - r2) < 1e-9; },
    coarse: (ctx) => { const P = PHv(ctx); return bridge(P, "X1", "R0") && P.mod("RP").st.pos >= 0.9 && P.mod("K").st.on && P.mod("G").st.key && Math.abs(galvTh(P)) < 10; },
    th3: (ctx) => new Set(ctx.okRows("th").map((r) => Math.round(r.sn.truth.T))).size >= 3,
  },
  truth(ctx, k) { const P = PHv(ctx); return { r0: rbN(P, "R0"), r1: rbN(P, "R1"), r2: rbN(P, "R2"), g: galvTh(P), T: P.mod("TH").st.T }; },
  results(ctx) {
    const b = ctx.truth("bal"), s = ctx.okRows("sens").slice(-1)[0], w = ctx.truth("swap"), th = ctx.okRows("th").map((r) => r.sn.truth), L = PHK().rbLimit;
    const out = {};
    if (b && w) {
      const rx = Math.sqrt(b.r0 * w.r0), S = s ? Math.abs(s.vals.g / ((s.sn.truth.r0 - b.r0) / b.r0)) : null;
      const uBox = Math.hypot(uRect(L(b.r0)) / b.r0, uRect(L(w.r0)) / w.r0) / 2, uSens = S ? 0.2 / S / Math.sqrt(3) : 0;   // the galvanometer seen to ±0.2 div
      out.rx = { v: rx, tol: 0.0005 * rx + 0.05, U: 2 * rx * Math.hypot(uBox, uSens), hint: "交换法：R_x = √(R0·R0′)，比率臂的误差消掉了", uhint: "U 来自两次 R0 的仪器误差限和电桥灵敏度（检流计能看出 0.2 格）" };
    } else out.rx = { v: null, why: "平衡和交换后平衡两行都要记" };
    out.S = s && b ? { v: Math.abs(s.vals.g / ((s.sn.truth.r0 - b.r0) / b.r0)), tol: 0.05 * Math.abs(s.vals.g / ((s.sn.truth.r0 - b.r0) / b.r0)), hint: "S = Δn / (ΔR0/R0)（格）" } : { v: null, why: "先记灵敏度那一行" };
    if (th.length >= 2) {
      const lo = th.reduce((a, x) => (x.T < a.T ? x : a)), hi = th.reduce((a, x) => (x.T > a.T ? x : a));
      const R = (x) => x.r0 * x.r1 / x.r2, Bv = Math.log(R(lo) / R(hi)) / (1 / (lo.T + 273.15) - 1 / (hi.T + 273.15));
      out.B = { v: Bv, tol: 0.02 * Bv, hint: "B = ln(R_低/R_高) / (1/T_低 − 1/T_高)，T 用开尔文，取最低和最高两个温度" };
    } else out.B = { v: null, why: "至少记两个温度" };
    return out;
  },
  explain: (ctx, w) => `交换法得 R_x = ${w.rx.v.toFixed(2)} Ω ± ${w.rx.U.toFixed(2)} Ω：R1/R2 的误差在两次里正好相反，开方后消掉，只剩 R0 的误差和电桥灵敏度。灵敏度 ${w.S.v.toFixed(0)} 格——检流计能看出 0.2 格，对应 ${(0.2 / w.S.v * 100).toFixed(3)}% 的相对变化，再细的电阻箱盘也没意义。热敏电阻 B ≈ ${w.B.v.toFixed(0)} K：电机绕组、电池包的温度保护用的就是它。应变片的电阻变化只有万分之几，所以称重传感器都接成全桥。`,
};

// J2-3 示波器的使用（电子仪器台）：读幅度频率、触发、相位差、李萨如图形测未知频率
const sine1k = ({ B }) => B.gen.on && B.gen.wave === "sine" && Math.abs(B.gen.freq - 1000) < 1 && Math.abs(B.gen.vpp - 3) < 1e-6;
const lis = (ratio, what) => (ctx) => {
  const B = ctx.B; if (!B.scope.xy) return "切到 X–Y 方式";
  if (!B.gen.on || B.gen.wave !== "sine") return "信号源要输出正弦";
  const r = B.gen.freq / B.real.OSC; return Math.abs(r / ratio - 1) <= 0.003 ? null : `图形还在转，没有稳定在 ${what}（调信号源频率）`;
};
L["J2-3"] = {
  conds: {
    amp: (ctx) => { if (!probeIs(ctx, 1, ctx.B.scope.probe(1))) return "CH1 探头开关和通道设置不一致：读数差十倍"; if (!scopeOk(ctx)) return "波形没稳定触发"; if (!sine1k(ctx)) return "信号源应是 1 kHz、3 Vpp 正弦"; return ctx.B.scope.measure(1).divs >= 4 && !ctx.B.scope.measure(1).clip ? null : "V/格 调小，让波形至少占 4 格"; },
    ph: (ctx) => (!ctx.ui.cur ? "先打开光标" : !scopeOk(ctx) ? "波形没稳定触发" : sine1k(ctx) ? null : "信号源应是 1 kHz、3 Vpp 正弦"),
    l11: lis(1, "1:1"), l12: lis(2, "X:Y = 1:2"), l23: lis(1.5, "X:Y = 2:3"),
  },
  checks: {
    gen: sine1k,
    trig: (ctx) => { const s = ctx.B.scope; return scopeOk(ctx) && s.trig.slope === "fall" && Math.abs(s.trig.level - 0.5) < 0.05; },
    xy: (ctx) => ctx.B.scope.xy && ctx.match("rc").ok,
  },
  results(ctx) {
    const B = ctx.B, ph = ctx.okRows("ph").slice(-1)[0], w = 2 * Math.PI * 1000, th = Math.atan(w * B.real.R1k * B.real.C100n) * 180 / Math.PI;
    const ls = [["l11", 1], ["l12", 2], ["l23", 1.5]].map(([k, q]) => { const r = ctx.okRows(k).slice(-1)[0]; return r ? r.vals.fg / q : null; });
    const out = {
      phi: ph ? { v: 360 * 1000 * ph.vals.dt * 1e-6, tol: 0.5, hint: "φ = 360° × f × Δt（Δt 用你记的 µs 数）" } : { v: null, why: "先记相位差那一行" },
      phth: { v: th, tol: 0.05 * th, hint: "φ = arctan(ωRC)，R、C 用元件实际值" },
    };
    if (ls.every((x) => x != null)) { const m = ls.reduce((a, x) => a + x, 0) / 3; out.fx = { v: m, tol: 0.002 * m, U: 2 * m * 0.003 / Math.sqrt(3), hint: "f_x = f_信号源 ÷ (f_Y/f_X)，三次取平均", uhint: "U 来自“图形看上去不转”的判断范围 ±0.3%（均匀分布，k = 2）" }; }
    else out.fx = { v: null, why: "三个李萨如图形都要记" };
    return out;
  },
  explain: (ctx, w) => `RC 相位差实测 ${w.phi.v.toFixed(1)}°、理论 ${w.phth.v.toFixed(1)}°：电容电压落后输入。待测信号源 ${w.fx.v.toFixed(1)} ± ${w.fx.U.toFixed(1)} Hz——李萨如图形不转时两个频率成整数比，示波器没有频率计也能比出频率。机器人编码器的 A、B 两相正交信号在 X–Y 方式下就是一个圆，转向决定转的方向。`,
};

// J2-4 RC、RLC 暂态：由 τ 求电容、由振荡周期求电感、临界电阻
const sqF = (f) => ({ B }) => B.gen.on && B.gen.wave === "square" && Math.abs(B.gen.freq - f) < 1 && Math.abs(B.gen.vpp - 2) < 1e-6 && Math.abs(B.gen.offset - 1) < 1e-6;
const rlcRc = (B) => 2 * Math.sqrt(B.real.L33m / B.real.C10n);
L["J2-4"] = {
  conds: {
    tau: (ctx) => (!ctx.ui.cur ? "先打开光标" : !scopeOk(ctx) ? "波形没稳定触发" : sqF(100)(ctx) ? null : "信号源应是 100 Hz、2 Vpp、偏置 1 V 的方波（半周期要比 5τ 长）"),
    td: (ctx) => (!ctx.ui.cur ? "先打开光标" : !scopeOk(ctx) ? "波形没稳定触发" : sqF(500)(ctx) ? null : "信号源应是 500 Hz 方波"),
  },
  checks: {
    gen: sqF(100), gen2: sqF(500),
    scope: (ctx) => scopeOk(ctx) && ctx.match("rc").ok && ctx.B.scope.measure(2).divs >= 2,
    crit: (ctx) => { const p = ctx.part("crit", "P1"); if (!p) return false; const B = ctx.B, rt = B.real.POT10k * p.pos + 0.5 + 50 + B.dcr.L33m; return Math.abs(rt / rlcRc(B) - 1) <= 0.12 && scopeOk(ctx); },
    over: (ctx) => { const p = ctx.part("crit", "P1"); if (!p) return false; const B = ctx.B, rt = B.real.POT10k * p.pos + 0.5 + 50 + B.dcr.L33m; return rt / rlcRc(B) >= 1.5 && scopeOk(ctx); },
  },
  results(ctx) {
    const B = ctx.B, tau = ctx.val("tau", "dt"), td = ctx.val("td", "dt");
    const out = {};
    if (tau != null) { const cx = tau * 1e-6 / (10000 + 50) * 1e9; out.cx = { v: B.real.C47n * 1e9, tol: 0.03 * B.real.C47n * 1e9, U: 2 * cx * Math.hypot(0.01 / Math.sqrt(3), 0.01 / Math.sqrt(3)), hint: "C_x = τ / (10 kΩ + 50 Ω)（nF）；和这只电容的实际值比，差 3% 以上要查 τ 读得对不对", uhint: "U 由光标读数 1% 和电阻公差 1% 合成（均匀分布，k = 2）" }; }
    else out.cx = { v: null, why: "先测 τ" };
    if (td != null) { out.lx = { v: B.real.L33m * 1000, tol: 0.06 * B.real.L33m * 1000, hint: "阻尼小时 L ≈ T_d² / (4π² C)，C 取标称 10 nF（mH）" }; }
    else out.lx = { v: null, why: "先测振荡周期" };
    out.rcrit = { v: rlcRc(B), tol: 0.04 * rlcRc(B), hint: "R临界 = 2√(L/C)（L、C 用实际值，是串联总电阻：含 50 Ω 和电感直流电阻）" };
    return out;
  },
  explain: (ctx, w) => `C_x = ${w.cx.v.toFixed(1)} ± ${w.cx.U.toFixed(1)} nF，L_x ≈ ${w.lx.v.toFixed(1)} mH，临界电阻 ${w.rcrit.v.toFixed(0)} Ω。RC 充电 5τ 后到 99%——机器人关节驱动板的上电缓启动、按键消抖都是这个时间常数；RLC 欠阻尼就是伺服系统“超调、振荡”的电路版，调到临界附近响应最快又不过冲。`,
};

// J2-7 静电场描绘：导电纸、电极、探针、数字电压表
function paperWired(P) { const N = pNet(P); return N("E.+") === N("F.A") && N("E.-") === N("F.B") && N("D.COM") === N("F.B") && N("D.V") === N("F.P") && P.mod("D").st.mode === "V"; }
const pScrew = (P) => (P.mod("F").st.loose ? "电极螺钉没拧紧：接触不好，同一个圆上电位不一样" : null);
const eqp = (target, shape) => (ctx) => {
  const P = PHv(ctx), f = P.mod("F").st;
  if (!paperWired(P)) return "接线：电源 + 接电极 A，− 接电极 B；电压表 COM 接 B，V 接探针 P";
  if (!P.mod("E").st.on || Math.abs(P.mod("E").st.v - 10) > 0.05) return "电源电压调到 10.0 V、打开输出";
  if (f.shape !== shape) return `要在“${{ coax: "同轴", plates: "平行板", tip: "尖端" }[shape]}”导电纸上找`;
  if (f.px == null) return "探针还没放到导电纸上";
  if (shape === "coax" && f.loose) return pScrew(P);
  const d = P.dvm(P.mod("D")); return Math.abs(d.v - target) <= 0.08 ? null : `电压表读数要在 ${target.toFixed(2)} V ± 0.08 V 以内（现在 ${d.text}）`;
};
const spread = (rows) => {            // the angles the points cover around the centre, in degrees
  const a = rows.map((r) => Math.atan2(r.sn.truth.y - 75, r.sn.truth.x - 100)).sort((p, q) => p - q); if (a.length < 2) return 0;
  let gap = 2 * Math.PI - (a[a.length - 1] - a[0]); for (let i = 1; i < a.length; i++) gap = Math.max(gap, a[i] - a[i - 1]);
  return (2 * Math.PI - gap) * 180 / Math.PI;
};
L["J2-7"] = {
  conds: { e8: eqp(8, "coax"), e6: eqp(6, "coax"), e4: eqp(4, "coax"), e2: eqp(2, "coax"), pl: eqp(5, "plates"), tp: eqp(5, "tip") },
  checks: {
    wire: (ctx) => paperWired(PHv(ctx)),
    v10: (ctx) => { const e = PHv(ctx).mod("E").st; return e.on && Math.abs(e.v - 10) < 0.05; },
    screw: (ctx) => !PHv(ctx).mod("F").st.loose,
    ring: (ctx) => ["e8", "e6", "e4", "e2"].every((k) => ctx.okRows(k).length >= 6 && spread(ctx.okRows(k)) >= 250),
  },
  truth(ctx) { const f = PHv(ctx).mod("F").st; if (f.px != null) f.marks.push({ x: f.px, y: f.py }); return { x: f.px, y: f.py }; },
  results(ctx) {
    const K = PHK().K.PAPER, rows = ctx.okRows("e6"), r = rows.map((x) => Math.hypot(x.sn.truth.x - 100, x.sn.truth.y - 75)), n = r.length;
    const th = K.B * Math.pow(K.A / K.B, 0.6);
    if (n < 6) return { r6: { v: null, why: "6 V 等势线至少记六个点" }, dev: { v: null, why: "6 V 等势线至少记六个点" } };
    const mean = r.reduce((a, x) => a + x, 0) / n, sd = Math.sqrt(r.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1));
    const U = 2 * Math.hypot(sd / Math.sqrt(n), 0.2 / Math.sqrt(3));      // scatter of the points and placing the probe to 0.2 mm
    return {
      r6: { v: mean, tol: 0.05, U, hint: "6 V 等势线上各点到圆心距离的平均值（mm）", uhint: "U 由各点的分散（平均值的标准差）和探针定位 0.2 mm 合成，k = 2" },
      dev: { v: (mean - th) / th * 100, tol: 0.3, hint: `(r̄ − r理论) / r理论 × 100，r理论 = b (a/b)^(U/U0) = ${th.toFixed(1)} mm（a = 8、b = 60 mm）` },
    };
  },
  explain: (ctx, w) => `6 V 等势线半径 ${w.r6.v.toFixed(1)} ± ${w.r6.U.toFixed(1)} mm，比理论偏 ${w.dev.v.toFixed(1)}%。导电纸里的电流场和真空里的静电场满足同一个拉普拉斯方程、同样的边界条件，所以可以用“稳恒电流场”模拟“静电场”——测电流场方便得多。同轴电极的电位随 ln r 变化，靠近内电极最密；尖端附近电场线挤在一起，这就是避雷针和电容式接近传感器感应面的原理。`,
};

// ------------------------------------------------------------------------ 物理仪器台 · 磁学附件（J2-5、J2-6、J2-8、J2-9）
const HM = (ctx) => PHv(ctx).ofType("hallmag")[0];
const HSs = (ctx) => PHv(ctx).ofType("hallsrc")[0].st;
const hallSet = (ctx, isA, imA, ac) => { const s = HSs(ctx); if (!!s.ac !== !!ac) return ac ? "I_s 要切到交流 1 kHz（锁相）" : "I_s 要用直流"; if (Math.abs(s.is - isA) > 1e-6) return `I_s 要设 ${isA * 1000} mA`; if (imA != null && Math.abs(s.im - imA) > 1e-6) return `I_M 要设 ${imA * 1000} mA`; return null; };
const hallWired = (P) => { const h = P.ofType("hallmag")[0], N = pNet(P); return N("D.V") === N(h.id + ".H+") && N("D.COM") === N(h.id + ".H-") && P.mod("D").st.mode === "V"; };
const revs = (P, a, b) => P.mod("R1").st.s === a && P.mod("R2").st.s === b;
const four = (a, b) => (ctx) => {
  const P = PHv(ctx), h = HM(ctx); if (!hallWired(P)) return "万用表 V 档接霍尔电压 H+、H−";
  const w = hallSet(ctx, 5e-3, 0.5, false); if (w) return w;
  if (Math.abs(h.st.x) > 1) return "霍尔元件放在气隙中心（x = 0）";
  if (!revs(P, a, b)) return `换向开关：K1 ${a > 0 ? "正向" : "反向"}，K2 ${b > 0 ? "正向" : "反向"}`;
  const c = P.hallCurrents(h); return c.is && c.im ? null : "I_s 或 I_M 回路没接通（经换向开关接到元件和电磁铁）";
};
L["J2-5"] = {
  conds: {
    v1: four(1, 1), v2: four(1, -1), v3: four(-1, -1), v4: four(-1, 1),
    x: (ctx) => { const P = PHv(ctx); if (!hallWired(P)) return "万用表 V 档接 H+、H−"; return hallSet(ctx, 5e-3, 0.5, false) || (revs(P, 1, 1) ? null : "两个换向开关都放正向"); },
    im: (ctx) => { const P = PHv(ctx), h = HM(ctx); if (!hallWired(P)) return "万用表 V 档接 H+、H−"; return hallSet(ctx, 5e-3, null, false) || (Math.abs(h.st.x) <= 1 ? null : "元件放回气隙中心") || (revs(P, 1, 1) ? null : "两个换向开关都放正向"); },
    l1: (ctx) => lockRow(ctx, 1), l2: (ctx) => lockRow(ctx, -1),
  },
  checks: {
    wire: (ctx) => { const P = PHv(ctx), h = HM(ctx), c1 = P.loopI(["HS.Is+", "HS.Is-"], h.id + ".I+", h.id + ".I-", 1), c2 = P.loopI(["HS.IM+", "HS.IM-"], h.id + ".M+", h.id + ".M-", 1); return hallWired(P) && c1 !== 0 && c2 !== 0; },
    prof: (ctx) => { const xs = ctx.okRows("x").map((r) => r.sn.truth.x); return new Set(xs).size >= 5 && Math.max(...xs) - Math.min(...xs) >= 40; },
    sat: (ctx) => { const ims = ctx.okRows("im").map((r) => r.sn.truth.im); return new Set(ims).size >= 5 && Math.max(...ims) >= 0.8; },
  },
  truth(ctx) { const h = HM(ctx); return { x: h.st.x, im: HSs(ctx).im, is: HSs(ctx).is }; },
  results(ctx) {
    const h = HM(ctx), v = (k) => ctx.val(k, "v"), H = PHK().K.HALL, e = PHK().K.E;
    const out = {};
    if (["v1", "v2", "v3", "v4"].every((k) => v(k) != null)) {
      const vs = ["v1", "v2", "v3", "v4"].map((k) => v(k) / 1000), vh = (vs[0] - vs[1] + vs[2] - vs[3]) / 4;
      const u1 = (x) => Math.hypot((0.0005 * Math.abs(x) + 2e-5) / Math.sqrt(3), H.NOISE);
      const U = 2 * Math.sqrt(vs.reduce((a, x) => a + u1(x) ** 2, 0)) / 4;
      const B = h.st.kb * 0.5, rh = vh * H.D / (5e-3 * B);
      out.vh = { v: vh * 1000, tol: 0.001, U: U * 1000, hint: "V_H = (V1 − V2 + V3 − V4) / 4（mV，带正负号）", uhint: "U 由万用表准确度（0.05% + 2 字）和读数跳动（约 25 µV）合成，四次测量平均" };
      out.rh = { v: rh * 1000, tol: 0.01 * Math.abs(rh * 1000), hint: "R_H = V_H·d / (I_s·B)，B = k·I_M（铭牌 k），单位 10⁻³ m³/C，负号表示电子导电" };
      out.n = { v: 1 / (e * Math.abs(rh)) / 1e21, tol: 0.01 / (e * Math.abs(rh)) / 1e21, hint: "n = 1 / (e·|R_H|)，单位 10²¹ m⁻³" };
    } else { out.vh = { v: null, why: "四次换向测量都要记" }; out.rh = { v: null, why: "先得到 V_H" }; out.n = { v: null, why: "先得到 V_H" }; }
    const a = ctx.val("l1", "li"), b = ctx.val("l2", "li");
    out.vw = a != null && b != null ? { v: (a - b) / 2 * Math.SQRT2, tol: 0.05, hint: "弱场 V_H（峰值）= (X₊ − X₋)/2 × √2：B 换向消掉不等位电势；锁相显示的是有效值（µV）" } : { v: null, why: "锁相放大器两行都要记" };
    return out;
  },
  explain: (ctx, w) => `V_H = ${w.vh.v.toFixed(3)} ± ${w.vh.U.toFixed(3)} mV，R_H = ${w.rh.v.toFixed(3)} × 10⁻³ m³/C（负：电子导电，n 型），载流子浓度 ${w.n.v.toFixed(2)} × 10²¹ m⁻³。不等位电势比霍尔电压还大，不换向根本测不准；四次换向把它和热磁副效应消掉。磁场只有零点几毫特时霍尔电压比噪声还小，锁相放大器只认工作电流那个频率，把 ${w.vw.v.toFixed(1)} µV 的信号从噪声里捞出来。机器人关节的无刷电机靠霍尔传感器判断转子位置，电流传感器也是霍尔元件。`,
};
function lockRow(ctx, sgn) {
  const P = PHv(ctx), h = HM(ctx), li = P.ofType("lockin")[0], N = pNet(P);
  if (!(N(li.id + ".A") === N(h.id + ".H+") && N(li.id + ".B") === N(h.id + ".H-"))) return "锁相放大器 A、B 接霍尔电压 H+、H−";
  const s = HSs(ctx); if (!s.ac) return "I_s 要切到交流 1 kHz（锁相放大器靠它作参考）";
  if (Math.abs(s.is - 5e-3) > 1e-6) return "I_s 要设 5 mA"; if (s.im > 0.005 + 1e-9 || s.im <= 0) return "弱场：I_M 调到 5 mA 以下（不为 0）";
  if (Math.abs(h.st.x) > 1) return "元件放在气隙中心";
  if (P.mod("R1").st.s !== 1 || P.mod("R2").st.s !== sgn) return `K1 正向、K2 ${sgn > 0 ? "正向" : "反向"}`;
  const want = P.hall(h).ac / Math.SQRT2; return Math.abs(li.st.x - want) <= 0.3e-6 ? null : "锁相输出还没稳定：等 5 个时间常数以上";
}

// J2-6 地磁场：亥姆霍兹线圈 + 罗盘、磁倾针
const helmM = (ctx) => PHv(ctx).ofType("helm")[0];
const aligned = (a) => Math.abs(((a % 180) + 180) % 180 - 90) <= 1;
const coilI = (P) => { const h = P.ofType("helm")[0]; return P.iOf(h.id); };
L["J2-6"] = {
  conds: {
    c: (ctx) => {
      const P = PHv(ctx), h = helmM(ctx), d = P.mod("D");
      if (d.st.mode !== "mA" || Math.abs(Math.abs(P.dvm(d).v) - Math.abs(coilI(P))) > 0.0002 || Math.abs(coilI(P)) < 1e-4) return "万用表 mA 档要串在线圈回路里";
      if (!aligned(h.st.alpha)) return "线圈轴线要沿东西方向";
      if (h.st.phone) return "手机、钥匙这些铁件拿走";
      if (Math.abs(h.st.om) > 0.3) return "罗盘指针还在摆，等它停稳";
      return Math.abs(h.st.th) >= 30 && Math.abs(h.st.th) <= 60 ? null : "调电流让偏转在 30°～60° 之间（这时 tan 法最灵敏）";
    },
    dip: (ctx) => { const P = PHv(ctx), dp = P.ofType("dip")[0]; if (Math.abs(((dp.st.beta % 180) + 180) % 180) > 1 && Math.abs(((dp.st.beta % 180) + 180) % 180 - 180) > 1) return "磁倾针的竖直框架要转到磁子午面里（偏角 0°）"; return Math.abs(dp.st.om) > 0.3 ? "磁针还在摆" : null; },
  },
  checks: {
    wire: (ctx) => { const P = PHv(ctx); return Math.abs(coilI(P)) > 1e-4 || (P.mod("E").st.on === false && P.wires.length >= 5); },
    align: (ctx) => aligned(helmM(ctx).st.alpha),
    pairs: (ctx) => { const by = {}; for (const r of ctx.okRows("c")) if (r.sn.truth.loc === "sh") { const k = Math.round(Math.abs(r.sn.truth.i) * 1e4); (by[k] = by[k] || new Set()).add(Math.sign(r.sn.truth.i)); } return Object.values(by).filter((s) => s.size === 2).length >= 3; },
    phone: (ctx) => { const h = helmM(ctx); if (h.st.phone && Math.abs(coilI(PHv(ctx))) > 1e-4) h.st.sawPhone = true; return !!h.st.sawPhone && !h.st.phone; },
    dipalign: (ctx) => { const b = ((PHv(ctx).ofType("dip")[0].st.beta % 180) + 180) % 180; return b <= 1 || b >= 179; },
    gv: (ctx) => { const s = new Set(ctx.okRows("c").filter((r) => r.sn.truth.loc === "gv").map((r) => Math.sign(r.sn.truth.i))); return s.size === 2; },
  },
  truth(ctx) { const P = PHv(ctx), h = helmM(ctx); return { i: P.mod("D").st.mode === "mA" ? P.dvm(P.mod("D")).v * (P.mod("RV").st.s || 1) : 0, th: h.st.th, loc: h.st.loc }; },
  results(ctx) {
    const K = PHK().K, out = {}, Bc = (i) => 0.7155 * K.MU0 * K.HELM.N * Math.abs(i) / K.HELM.R;
    const pair = (loc) => { const by = {}; for (const r of ctx.okRows("c")) if (r.sn.truth.loc === loc) { const k = Math.round(Math.abs(r.vals.i) * 10); (by[k] = by[k] || []).push(r); }
      return Object.values(by).filter((rs) => new Set(rs.map((r) => Math.sign(r.sn.truth.i))).size === 2).map((rs) => { const p = rs.find((r) => r.sn.truth.i > 0), m = rs.find((r) => r.sn.truth.i < 0);
        const I = (Math.abs(p.vals.i) + Math.abs(m.vals.i)) / 2 / 1000, t = (Math.abs(Math.tan(p.vals.th * Math.PI / 180)) + Math.abs(Math.tan(m.vals.th * Math.PI / 180))) / 2; return { bh: Bc(I) / t, th: Math.atan(t) }; }); };
    const sh = pair("sh"), gv = pair("gv");
    if (sh.length >= 3) {
      const bh = sh.reduce((a, x) => a + x.bh, 0) / sh.length, th = sh.reduce((a, x) => a + x.th, 0) / sh.length;
      const rel = Math.hypot((0.5 * Math.PI / 180 / Math.sqrt(3)) / (Math.sin(th) * Math.cos(th)) / Math.SQRT2, 0.002) / Math.sqrt(sh.length);
      out.bh = { v: bh * 1e6, tol: 0.003 * bh * 1e6, U: 2 * rel * bh * 1e6, hint: "每个电流：B_c = 0.7155 μ0 N I / R，tan θ 取正反向平均，B_h = B_c / tan θ，再对各电流取平均（µT）", uhint: "U 由罗盘读数 ±0.5°（在 θ 处的灵敏度 1/(sin θ cos θ)）和电流 0.2% 合成，按测量次数平均" };
    } else out.bh = { v: null, why: "至少三个电流，每个正反向各记一行（上海）" };
    const d = ctx.val("dip", "d");
    out.incl = d != null ? { v: d, tol: 0.05 } : { v: null, why: "先记磁倾角" };
    out.bt = out.bh.v != null && d != null ? { v: out.bh.v / Math.cos(d * Math.PI / 180), tol: 0.005 * out.bh.v / Math.cos(d * Math.PI / 180), hint: "B = B_h / cos I（µT）" } : { v: null, why: "先得到 B_h 和磁倾角" };
    out.bgv = gv.length ? { v: gv[0].bh * 1e6, tol: 0.005 * gv[0].bh * 1e6, hint: "盖恩斯维尔那一对的 B_h（µT）" } : { v: null, why: "换到盖恩斯维尔测一对" };
    return out;
  },
  explain: (ctx, w) => `上海的地磁水平分量 ${w.bh.v.toFixed(1)} ± ${w.bh.U.toFixed(1)} µT、磁倾角 ${w.incl.v.toFixed(0)}°、总磁场 ${w.bt.v.toFixed(1)} µT；盖恩斯维尔水平分量只有 ${w.bgv.v.toFixed(1)} µT——纬度越高，磁场越“立”起来。电流正反向各测一次，消掉了线圈轴线没对准、罗盘零点的偏差。机器人和无人机的电子罗盘（磁力计）就是测这个水平分量定航向，旁边的电机、钢结构都会把它带偏，所以要先做现场标定。`,
};

// J2-8 磁滞回线：实验仪 + 示波器 X–Y
const hy = (ctx) => PHv(ctx).ofType("hyst")[0];
const sc = (ctx) => PHv(ctx).ofType("scope")[0];
const hyWired = (P) => { const N = pNet(P); return N("SC.X") === N("HY.X") && N("SC.Y") === N("HY.Y") && N("SC.G") === N("HY.G"); };
function loopPts(P) {                  // the loop's tip, where it crosses y = 0 (H_c) and x = 0 (B_r), in volts on the scope
  const w = P.hystWave(hy({ B: { ph: P } })), n = w.x.length; const xm = Math.max(...w.x), ym = w.y[w.x.indexOf(xm)];
  const hc = [], br = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n;
    if ((w.y[i] < 0) !== (w.y[j] < 0)) hc.push(w.x[i] + (w.x[j] - w.x[i]) * (0 - w.y[i]) / (w.y[j] - w.y[i]));
    if ((w.x[i] < 0) !== (w.x[j] < 0)) br.push(w.y[i] + (w.y[j] - w.y[i]) * (0 - w.x[i]) / (w.x[j] - w.x[i])); }
  return { xm, ym, hc, br, ymax: Math.max(...w.y) };
}
const cursorAt = (ctx, what, mat) => {
  const P = PHv(ctx), h = hy(ctx).st, s = sc(ctx).st;
  if (!hyWired(P)) return "示波器 X、Y、地接实验仪的 X、Y、G";
  if (s.mode !== "xy") return "示波器切到 X–Y";
  if (h.mat !== mat) return `样品要是${PHK().K.HYST.MAT[mat].name}`;
  if (!h.demag) return "先退磁";
  if (h.c < 1e-6) return "积分电容用 10 µF（0.1 µF 时回线变形）";
  const L = loopPts(P), x = s.cx * s.vx, y = s.cy * s.vy;
  if (what !== "mc" && h.u < 9.9) return "励磁调到最大（U = 10）";
  if (what === "tip" || what === "mc") return Math.abs(x - L.xm) <= 0.03 * L.xm && Math.abs(y - L.ym) <= 0.04 * Math.abs(L.ym) ? null : "光标要压在回线顶点上";
  if (what === "hc") return Math.abs(y) <= 0.03 * L.ymax && L.hc.some((c) => Math.abs(x - c) <= 0.1 * Math.abs(c) + 0.02 * s.vx) ? null : "光标要压在回线与 H 轴（y = 0）的交点上";
  return Math.abs(x) <= 0.02 * L.xm && L.br.some((c) => Math.abs(y - c) <= 0.05 * Math.abs(c) + 0.02 * s.vy) ? null : "光标要压在回线与 B 轴（x = 0）的交点上";
};
L["J2-8"] = {
  conds: { tip: (ctx) => cursorAt(ctx, "tip", "si"), hc: (ctx) => cursorAt(ctx, "hc", "si"), br: (ctx) => cursorAt(ctx, "br", "si"), mc: (ctx) => cursorAt(ctx, "mc", "si"),
    ftip: (ctx) => cursorAt(ctx, "tip", "fe"), fhc: (ctx) => cursorAt(ctx, "hc", "fe"), fbr: (ctx) => cursorAt(ctx, "br", "fe") },
  checks: {
    wire: (ctx) => hyWired(PHv(ctx)),
    xy: (ctx) => hyWired(PHv(ctx)) && sc(ctx).st.mode === "xy" && hy(ctx).st.u > 0,
    demag: (ctx) => hy(ctx).st.demag,
    mc5: (ctx) => new Set(ctx.okRows("mc").map((r) => r.sn.truth.u)).size >= 5,
    small: (ctx) => { const h = hy(ctx).st; if (h.c < 1e-6 && hyWired(PHv(ctx)) && sc(ctx).st.mode === "xy" && h.u > 5) h.sawC = true; return !!h.sawC && h.c >= 1e-6; },
  },
  truth(ctx) { return { u: hy(ctx).st.u, mat: hy(ctx).st.mat }; },
  results(ctx) {
    const K = PHK().K.HYST, toH = (x) => K.N1 * x / (K.R1 * K.L), toB = (y) => K.R2 * 10e-6 * y / (K.N2 * K.S), v = (k, c) => ctx.val(k, c), s = sc(ctx).st;
    const out = {};
    out.hm = v("tip", "sx") != null ? { v: toH(v("tip", "sx")), tol: 0.005 * toH(v("tip", "sx")), hint: "H_m = N1·U_x / (R1·L)（A/m）" } : { v: null, why: "先记回线顶点" };
    out.bm = v("tip", "sy") != null ? { v: toB(v("tip", "sy")), tol: 0.005 * toB(v("tip", "sy")), hint: "B_m = R2·C·U_y / (N2·S)（T）" } : { v: null, why: "先记回线顶点" };
    const hc = v("hc", "sx");
    out.hc = hc != null ? { v: Math.abs(toH(hc)), tol: 0.01 * Math.abs(toH(hc)) + 0.2, U: 2 * Math.hypot(toH(0.02 * s.vx) / Math.sqrt(3), 0.03 * Math.abs(toH(hc))), hint: "H_c = N1·|U_x| / (R1·L)（A/m），U_x 取回线过 H 轴那一点", uhint: "U 由光标最小步进（0.02 格）和积分器滞后（约 3%）合成，k = 2" } : { v: null, why: "先记矫顽力那一点" };
    out.br = v("br", "sy") != null ? { v: Math.abs(toB(v("br", "sy"))), tol: 0.01 * Math.abs(toB(v("br", "sy"))), hint: "B_r = R2·C·|U_y| / (N2·S)（T）" } : { v: null, why: "先记剩磁那一点" };
    out.hcf = v("fhc", "sx") != null ? { v: Math.abs(toH(v("fhc", "sx"))), tol: 0.01 * Math.abs(toH(v("fhc", "sx"))) + 0.2, hint: "铁氧体的 H_c（A/m）" } : { v: null, why: "先记铁氧体的矫顽力" };
    return out;
  },
  explain: (ctx, w) => `硅钢片 H_c = ${w.hc.v.toFixed(0)} ± ${w.hc.U.toFixed(0)} A/m、B_r = ${w.br.v.toFixed(2)} T、B_m = ${w.bm.v.toFixed(2)} T；铁氧体 H_c 只有 ${w.hcf.v.toFixed(0)} A/m。回线面积就是每个周期每立方米的磁滞损耗：电机、变压器铁芯用又窄又高的硅钢片；高频开关电源的磁芯用铁氧体，电阻率高、涡流小。`,
};

// J2-9 核磁共振：边限振荡器扫场法
const nm = (ctx) => PHv(ctx).ofType("nmr")[0];
const nmWired = (P) => { const N = pNet(P); return N("SC.X") === N("NM.X") && N("SC.Y") === N("NM.Y") && N("SC.G") === N("NM.G"); };
const gOf = (s) => (s.sample === "f" ? PHK().K.NMR.GF : PHK().K.NMR.GP);
const inSweep = (m) => { const N = PHK().K.NMR, s = m.st; return Math.abs(s.f / gOf(s) - s.b0) < N.SWEEP * s.amp / 5; };
const equalSpaced = (m) => Math.abs(m.st.f - gOf(m.st) * m.st.b0) <= 0.0015;
const nmRow = (sample) => (ctx) => {
  const P = PHv(ctx), m = nm(ctx);
  if (!nmWired(P)) return "示波器 X、Y、地接核磁共振仪的 X（扫场）、Y（信号）、G";
  if (sc(ctx).st.mode !== "yt") return "示波器用 Y–T 方式看共振峰的位置";
  if (m.st.sample !== sample) return `样品要换成${{ cu: "水 + CuSO₄", f: "聚四氟乙烯" }[sample]}`;
  if (m.st.amp > 6) return "扫场幅度调小一点（≤ 6），峰才分得开、位置读得准";
  if (!inSweep(m)) return "示波器上还没有共振峰：调频率找";
  return equalSpaced(m) ? null : "共振峰还没有等间距：共振点要正好落在扫场零点";
};
L["J2-9"] = {
  conds: { fp: nmRow("cu"), ff: nmRow("f") },
  checks: {
    wire: (ctx) => nmWired(PHv(ctx)),
    yt: (ctx) => nmWired(PHv(ctx)) && sc(ctx).st.mode === "yt",
    seen: (ctx) => nmWired(PHv(ctx)) && inSweep(nm(ctx)),
    bigamp: (ctx) => { const m = nm(ctx); if (m.st.amp >= 9 && inSweep(m) && nmWired(PHv(ctx))) m.st.sawAmp = true; return !!m.st.sawAmp; },
    sat: (ctx) => { const m = nm(ctx); if (m.st.rf >= 8 && m.st.sample === "cu" && inSweep(m) && nmWired(PHv(ctx))) m.st.sawSat = true; return !!m.st.sawSat; },
    pure: (ctx) => { const m = nm(ctx); return m.st.sample === "pure" && m.st.rf <= 3 && inSweep(m) && nmWired(PHv(ctx)); },
  },
  truth(ctx) { return { sample: nm(ctx).st.sample }; },
  results(ctx) {
    const N = PHK().K.NMR, fp = ctx.val("fp", "f"), ff = ctx.val("ff", "f"), out = {};
    if (fp != null) { const b0 = fp / N.GP; out.b0 = { v: b0, tol: 1e-5, U: 2 * 0.0015 / Math.sqrt(3) / N.GP, hint: "B0 = f_p / (γ_p/2π)，γ_p/2π = 42.577 MHz/T（T）", uhint: "U 来自判断“等间距”的频率范围 ±1.5 kHz（均匀分布，k = 2）" }; }
    else out.b0 = { v: null, why: "先记质子共振频率" };
    out.gf = fp != null && ff != null ? { v: ff / (fp / N.GP), tol: 0.002 * ff / (fp / N.GP), hint: "γ_F/2π = f_F / B0（MHz/T），B0 用上面测出的" } : { v: null, why: "两个频率都要记" };
    return out;
  },
  explain: (ctx, w) => `永磁铁磁场 B0 = ${w.b0.v.toFixed(4)} ± ${w.b0.U.toFixed(4)} T，氟核 γ_F/2π = ${w.gf.v.toFixed(2)} MHz/T（公认值 40.08）。共振峰等间距说明共振点正好在扫场零点，这时 hf = gμ_N B0 完全由 B0 决定——测频率比测磁场准得多，所以核磁共振也是最准的测磁场方法。水里加顺磁离子 Cu²⁺ 让弛豫变快，信号变强、不容易饱和；医院的核磁共振成像用的就是人体里氢核的这个共振。`,
};

// ------------------------------------------------------------------------ 力学热学台（第 218 轮 J1）
const MEv = (ctx) => ctx.B.mech;
const MK = () => root.WQMECH.K;
const mOf = (ctx, t) => MEv(ctx).ofType(t)[0];
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sdm = (a) => a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - mean(a)) ** 2, 0) / (a.length - 1) / a.length) : 0;   // standard deviation of the mean
const vals = (ctx, k, c) => ctx.okRows(k).map((r) => r.vals[c]).filter((v) => v != null);
// J1-1 长度与质量测量
const calRow = (where) => (ctx) => { const c = mOf(ctx, "caliper").st; if (c.where !== where) return `卡尺要量${{ od: "外径", id: "内径", h: "高度" }[where]}`; return c.clamp ? null : "量爪要夹上再读"; };
const balRow = (side) => (ctx) => {
  const M = MEv(ctx), b = mOf(ctx, "balance"), s = b.st;
  if (s.tilt !== 0) return "天平没调水平（水准泡不在圈中心）";
  if (Math.abs(s.nut) > 0.004) return "天平没调零：先空盘调平衡螺母使指针指中间";
  if (s.obj !== side) return side === "L" ? "样品要放左盘、砝码放右盘" : "复称：样品换到右盘、砝码放左盘";
  if (!s.rel) return "释放横梁才看得出平衡";
  if (Math.abs(s.om) > 0.4) return "指针还在摆，等它停稳";
  void M; return Math.abs(s.th) <= 1 ? null : "指针没在中间（偏 1 格以上）：再加减砝码或移动游码";
};
L["J1-1"] = {
  conds: {
    od: calRow("od"), id: calRow("id"), h: calRow("h"),
    zero: (ctx) => { const s = mOf(ctx, "micrometer").st; return s.mode === "zero" ? null : "测杆、测砧直接闭合（用棘轮），读零点"; },
    ball: (ctx) => { const s = mOf(ctx, "micrometer").st; if (s.mode !== "ball") return "千分尺要夹住钢球"; return s.ratchet ? null : "直接拧紧把钢球压变形了：退开，用棘轮重新夹"; },
    e1: (ctx) => { const m = mOf(ctx, "microscope"), [a] = MEv(ctx).edges(m); return Math.abs(m.st.x - a) <= 0.002 ? null : "竖叉丝要压在细丝左边缘上"; },
    e2: (ctx) => { const m = mOf(ctx, "microscope"), [, b] = MEv(ctx).edges(m); if (Math.abs(m.st.x - b) > 0.002) return "竖叉丝要压在细丝右边缘上";
      const t = ctx.truth("e1"); if (!t || t.pos !== m.st.pos) return "先对准这一处的左边缘并记下";
      return Math.abs((m.st.r - m.st.x) - t.g) <= 0.001 ? null : "两次对准时鼓轮转的方向不一样：读数里带着回程差，要朝同一方向转过去"; },
    w1: balRow("L"), w2: balRow("R"),
    e: (ctx) => { const s = mOf(ctx, "ebalance").st; if (!s.obj) return "样品放上电子天平"; if (!s.paper) return "样品要放在称量纸上"; return Math.abs(s.tare - MK().EBAL.PAPER) < 1e-9 ? null : "没有先放称量纸去皮：读数里含着纸的质量"; },
  },
  checks: {
    od3: (ctx) => new Set(ctx.okRows("od").map((r) => r.sn.truth.pos)).size >= 3,
    id3: (ctx) => new Set(ctx.okRows("id").map((r) => r.sn.truth.pos)).size >= 3,
    h3: (ctx) => new Set(ctx.okRows("h").map((r) => r.sn.truth.pos)).size >= 3,
    squeeze: (ctx) => !!mOf(ctx, "micrometer").st.squeezed,
    b3: (ctx) => new Set(ctx.okRows("ball").map((r) => r.sn.truth.pos)).size >= 3,
    e3: (ctx) => new Set(ctx.okRows("e2").map((r) => r.sn.truth.pos)).size >= 3,
    level: (ctx) => mOf(ctx, "balance").st.tilt === 0,
    fault: () => { const P = root.WQJ1REAL; return !P || P.RG.r3.clear(); },
    bzero: (ctx) => { const s = mOf(ctx, "balance").st; return s.tilt === 0 && s.rel && !s.obj && MEv(ctx).wsum(mOf(ctx, "balance")) === 0 && Math.abs(s.th) <= 0.5 && Math.abs(s.om) < 0.4; },
  },
  truth(ctx, k) {
    const M = MEv(ctx);
    if (k === "od" || k === "id" || k === "h") return { pos: mOf(ctx, "caliper").st.pos };
    if (k === "ball" || k === "zero") return { pos: mOf(ctx, "micrometer").st.pos };
    if (k === "e1" || k === "e2") { const m = mOf(ctx, "microscope"); return { pos: m.st.pos, g: r4(m.st.r - m.st.x) }; }
    void M; return {};
  },
  results(ctx) {
    const out = {}, D = vals(ctx, "od", "c"), d = vals(ctx, "id", "c"), H = vals(ctx, "h", "c"), w1 = ctx.val("w1", "w"), w2 = ctx.val("w2", "w");
    const uB = 0.02 / Math.sqrt(3), uc = (a) => Math.hypot(sdm(a), uB);
    out.m = w1 != null && w2 != null ? { v: Math.sqrt(w1 * w2), tol: 0.005, hint: "复称法 m = √(m₁·m₂)（g），消掉两臂不等长" } : { v: null, why: "左盘、右盘各称一次" };
    if (D.length >= 3 && d.length >= 3 && H.length >= 3 && out.m.v != null) {
      const Dm = mean(D), dm = mean(d), Hm = mean(H), m = out.m.v, rho = 4 * m / (Math.PI * (Dm * Dm - dm * dm) * Hm) * 1000;
      const rel = Math.hypot(2 * Dm * uc(D) / (Dm * Dm - dm * dm), 2 * dm * uc(d) / (Dm * Dm - dm * dm), uc(H) / Hm, (0.02 / Math.sqrt(3)) / m);
      out.rho = { v: rho, tol: 0.002 * rho, U: 2 * rel * rho, hint: "ρ = 4m / [π(D² − d²)H]，D、d、H 取平均（g/cm³）", uhint: "U：每个尺寸合成 A 类（平均值的标准差）和 B 类（卡尺 0.02 mm / √3），按相对不确定度传递，再 ×2" };
    } else out.rho = { v: null, why: "外径、内径、高度各量三处，再称质量" };
    const z = ctx.val("zero", "k"), bl = vals(ctx, "ball", "k");
    if (z != null && bl.length >= 3) { const dd = mean(bl) - z; out.dball = { v: dd, tol: 0.0012, U: 2 * Math.hypot(sdm(bl), MK().MIC.LIMIT / Math.sqrt(3)), hint: "d = 读数平均 − 零点读数（mm，零点带正负号）", uhint: "U：A 类（平均值的标准差）和 B 类（千分尺误差限 0.004 mm / √3）合成，再 ×2" }; }
    else out.dball = { v: null, why: "先读零点，再从三个方向量钢球" };
    const a = ctx.okRows("e1"), b = ctx.okRows("e2"), ds = [];
    for (const r of b) { const l = [...a].reverse().find((x) => x.sn.truth.pos === r.sn.truth.pos); if (l) ds.push(Math.abs(r.vals.x - l.vals.x)); }
    out.dwire = ds.length >= 3 ? { v: mean(ds), tol: 0.0012, hint: "每处 d = |右边缘读数 − 左边缘读数|，三处取平均（mm）" } : { v: null, why: "三处都要量左右两条边" };
    const e = ctx.val("e", "e");
    out.me = e != null ? { v: e, tol: 0.005, hint: "电子天平去皮后的读数（g）" } : { v: null, why: "先用电子天平称" };
    return out;
  },
  explain: (ctx, w) => `铜圆柱密度 ${w.rho.v.toFixed(3)} ± ${w.rho.U.toFixed(3)} g/cm³，复称法质量 ${w.m.v.toFixed(2)} g（电子天平 ${w.me.v.toFixed(2)} g），钢球直径 ${w.dball.v.toFixed(3)} ± ${w.dball.U.toFixed(3)} mm，细丝直径 ${w.dwire.v.toFixed(3)} mm。千分尺不读零点，每个读数都差一个零点；显微镜来回转，读数差一个回程；天平两臂不等长，复称一次就消掉。工厂里检验轴承、销轴也是千分尺加棘轮，读数前先对零。`,
};
const r4 = (x) => Math.round(x * 1e4) / 1e4;
// 第 220 轮: on a real-lab page the 3D room can refuse a row the apparatus is not set up for (root.WQJ1REAL.block(k))
const realWrap = (Lab) => { for (const k of Object.keys(Lab.conds)) { const f = Lab.conds[k]; Lab.conds[k] = (ctx) => { const P = root.WQJ1REAL, m = P && P.block ? P.block(k, ctx) : null; return m || f(ctx); }; } };

// J1-2 牛顿第二定律与动量守恒（气垫导轨）
const AIRD = () => root.WQMECHDYN.K.AIR;
const airRun = (ctx) => mOf(ctx, "airtrack").st.run;
const vOf = (ms) => AIRD().D / (ms / 1000);                        // v = d/Δt, Δt typed in ms
const aOf = (r) => (vOf(r.vals.t2) ** 2 - vOf(r.vals.t1) ** 2) / (2 * (AIRD().XB - AIRD().XA));
const pullRow = (mode) => (ctx) => {
  const s = mOf(ctx, "airtrack").st, R = s.run;
  if (s.mode !== mode) return mode === "force" ? "选“变力”" : "选“变质量”";
  if (!R || R.kind !== "pull" || !R.done) return "释放滑块，等它过了两个光电门再记";
  if (R.tilt !== 0) { const a0 = R.a - 9.8 * R.tilt * AIRD().TILT; return `导轨没调平：a 里混进了重力沿导轨的分量（这次偏 ${(100 * (R.a - a0) / a0).toFixed(1)}%），先调平再测`; }
  return null;
};
L["J1-2"] = {
  conds: {
    f: pullRow("force"), m: pullRow("mass"),
    el: (ctx) => { const R = airRun(ctx); if (!R || R.kind !== "hit" || R.mode !== "spring" || !R.done) return "用弹簧片碰一次，等滑块都过了光电门";
      return R.ev.length >= 3 ? null : "滑块 1 碰后几乎停住，光电门测不到它：给滑块 2 加重片（它重了，滑块 1 会弹回来）"; },
    in: (ctx) => { const R = airRun(ctx); return R && R.kind === "hit" && R.mode === "velcro" && R.done && R.ev.length >= 3 ? null : "用尼龙搭扣碰一次，等两个滑块一起过了光电门 B"; },
    sn: (ctx) => { const R = airRun(ctx); return R && R.kind === "sensor" && R.done ? null : "让滑块 1 撞力传感器，等它弹回来再过一次光电门 A"; },
  },
  checks: {
    air: (ctx) => mOf(ctx, "airtrack").st.air,
    unlevel: (ctx) => mOf(ctx, "airtrack").st.unlevelRun,
    drift: (ctx) => mOf(ctx, "airtrack").st.drifted,
    level: (ctx) => mOf(ctx, "airtrack").st.tilt === 0,
    f5: (ctx) => new Set(ctx.okRows("f").map((r) => r.sn.truth.n)).size >= 5,
    m4: (ctx) => new Set(ctx.okRows("m").map((r) => r.sn.truth.plates)).size >= 4,
    el2: (ctx) => new Set(ctx.okRows("el").map((r) => `${r.sn.truth.m1}/${r.sn.truth.m2}`)).size >= 2,
    fault: () => { const P = root.WQJ1REAL; return !P || P.RG.r3.clear(); },
  },
  truth(ctx, k) {
    const s = mOf(ctx, "airtrack").st, R = s.run || {}, ms = root.WQMECHDYN.air.masses(s);
    if (k === "f" || k === "m") return { n: R.n, plates: R.plates, F: ms.F, Mt: ms.Mt };
    return { m1: r4(R.m1 || 0), m2: r4(R.m2 || 0), who: (R.ev || []).map((e) => e.who), gate: (R.ev || []).map((e) => e.g) };
  },
  results(ctx) {
    const out = {}, f = ctx.okRows("f");
    if (f.length >= 5) { const xs = f.map((r) => r.sn.truth.F), ys = f.map(aOf), mx = mean(xs), my = mean(ys);
      const k = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
      out.k = { v: k, tol: 0.005 * k, hint: "每行 a = (v₂² − v₁²)/(2s)，v = d/Δt；a–F 直线的斜率（kg⁻¹），应等于 1/(M+m)" }; }
    else out.k = { v: null, why: "变力测五个拉力" };
    const m = ctx.okRows("m");
    out.am = m.length >= 4 ? { v: mean(m.map((r) => aOf(r) * r.sn.truth.Mt / r.sn.truth.F)), tol: 0.005, hint: "每行 a·(M+m)/(mg) 的平均，应接近 1" } : { v: null, why: "变质量测四组" };
    const vel = (r) => { const t = r.sn.truth, v = [r.vals.t1, r.vals.t2, r.vals.t3].map(vOf); const v1i = t.who.indexOf(1, 1), v2i = t.who.indexOf(2);
      return { v0: v[0], v1: (t.gate[v1i] === "A" ? -1 : 1) * v[v1i], v2: v[v2i], m1: t.m1, m2: t.m2 }; };
    const el = ctx.okRows("el").map(vel);
    if (el.length >= 2) {
      out.pr = { v: mean(el.map((c) => (c.m1 * c.v1 + c.m2 * c.v2) / (c.m1 * c.v0))), tol: 0.01, hint: "碰后总动量 / 碰前总动量（滑块 1 弹回时速度取负），各次平均" };
      out.e = { v: mean(el.map((c) => (c.v2 - c.v1) / c.v0)), tol: 0.01, hint: "e = (v₂′ − v₁′)/v₁，各次平均" };
    } else { out.pr = { v: null, why: "弹簧片碰两次（两组质量）" }; out.e = { v: null, why: "弹簧片碰两次" }; }
    const vi = ctx.okRows("in").map(vel);
    out.lk = vi.length ? { v: mean(vi.map((c) => 1 - (c.m1 * c.v1 ** 2 + c.m2 * c.v2 ** 2) / (c.m1 * c.v0 ** 2))), tol: 0.01, hint: "损失的动能 / 碰前动能，和 m₂/(m₁+m₂) 比" } : { v: null, why: "尼龙搭扣碰一次" };
    const sn = ctx.okRows("sn");
    out.jr = sn.length ? { v: mean(sn.map((r) => r.vals.j / (r.sn.truth.m1 * (vOf(r.vals.t1) + vOf(r.vals.t2))))), tol: 0.01, hint: "力传感器的冲量 / 动量变化 m₁(v + v′)，应接近 1" } : { v: null, why: "撞一次力传感器" };
    return out;
  },
  explain: (ctx, w) => `a–F 斜率 ${w.k.v.toFixed(3)} kg⁻¹（= 1/(M+m)），a(M+m)/(mg) = ${w.am.v.toFixed(3)}；弹性碰撞动量比 ${w.pr.v.toFixed(3)}、恢复系数 ${w.e.v.toFixed(3)}；完全非弹性碰撞损失动能 ${(100 * w.lk.v).toFixed(1)}%；冲量 / 动量变化 ${w.jr.v.toFixed(3)}。导轨没调平时 a 里混着 g·sinθ，变力直线就不过原点；没开气源推滑块会划伤导轨。汽车碰撞试验用的也是力传感器测冲击力曲线，面积就是冲量。`,
};

// J1-3 转动惯量（三线摆、扭摆）
const slope = (xs, ys) => { const mx = mean(xs), my = mean(ys); return xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0); };
const cntRow = (type, word) => (ctx) => {
  const s = mOf(ctx, type).st, c = s.cnt;
  if (!s.swinging) return "先让它摆起来";
  if (c.state !== "done" || c.key !== s.key()) return `计时器数完预置的周期数再记（${word}）`;
  if (s.big) { const th = 12 * Math.PI / 180, p = 100 * th * th / 16; return `摆角约 12°，超过 5°：周期公式用了小角近似，这样量的周期偏大约 ${p.toFixed(2)}%，转动惯量偏大约 ${(2 * p).toFixed(2)}%；轻轻起摆重测`; }
  return null;
};
L["J1-3"] = {
  conds: {
    t: cntRow("trifilar", "三线摆"), k: cntRow("torsion", "扭摆"),
    sw: (ctx) => { const s = mOf(ctx, "trifilar").st; if (!s.swinging || s.big || s.obj !== "disc") return "只放下盘、轻轻起摆后再用秒表"; return !s.sw.run && s.sw.shown ? null : "按一下开始、摆一个周期后再按一下停"; },
  },
  checks: {
    disc: (ctx) => ctx.okRows("t").some((r) => r.sn.truth.obj === "disc"),
    big: (ctx) => mOf(ctx, "trifilar").st.sawBig,
    ring: (ctx) => ctx.okRows("t").some((r) => r.sn.truth.obj === "ring"),
    cyl4: (ctx) => new Set(ctx.okRows("t").filter((r) => r.sn.truth.obj === "cyl").map((r) => r.sn.truth.xi)).size >= 4,
    t0: (ctx) => ctx.okRows("k").some((r) => r.sn.truth.obj === "tray"),
    tc: (ctx) => ctx.okRows("k").some((r) => r.sn.truth.obj === "cyl"),
    tsph: (ctx) => ctx.okRows("k").some((r) => r.sn.truth.obj === "sphere"),
    rod5: (ctx) => new Set(ctx.okRows("k").filter((r) => r.sn.truth.obj === "rod").map((r) => r.sn.truth.xi)).size >= 5,
    fault: () => { const P = root.WQJ1REAL; return !P || P.RG.r3.clear(); },
  },
  truth(ctx, k) {
    const s = mOf(ctx, k === "k" ? "torsion" : "trifilar").st;
    return { obj: s.obj, xi: s.xi, N: s.cnt.N };
  },
  results(ctx) {
    const out = {}, s = mOf(ctx, "trifilar").st, q = mOf(ctx, "torsion").st, TR = root.WQMECHDYN.K.TRI, TO = root.WQMECHDYN.K.TOR, P2 = 4 * Math.PI * Math.PI;
    const Tof = (r, c) => r.vals[c] / r.sn.truth.N;
    const rowsOf = (k, obj) => ctx.okRows(k).filter((r) => r.sn.truth.obj === obj);
    const Itri = (T, m) => m * 9.8 * s.R * s.r * T * T / (P2 * s.H) * 1e4;         // 10⁻⁴ kg·m²
    const disc = rowsOf("t", "disc"), ring = rowsOf("t", "ring"), cyl = rowsOf("t", "cyl");
    const I0 = disc.length ? Itri(mean(disc.map((r) => Tof(r, "tn"))), s.m0) : null;
    out.I0 = I0 != null ? { v: I0, tol: 0.003 * I0, hint: "I₀ = m₀gRrT²/(4π²H)，T = t/n（10⁻⁴ kg·m²）" } : { v: null, why: "只放下盘测一次" };
    out.Iring = I0 != null && ring.length ? (() => { const v = Itri(mean(ring.map((r) => Tof(r, "tn"))), s.m0 + s.m1) - I0; return { v, tol: 0.006 * Math.abs(v), hint: "I环 = I(盘 + 环) − I₀，总质量用 m₀ + m环（10⁻⁴ kg·m²）" }; })() : { v: null, why: "放圆环测一次" };
    if (cyl.length >= 4) { const xs = cyl.map((r) => TR.XS[r.sn.truth.xi] ** 2), ys = cyl.map((r) => Itri(Tof(r, "tn"), s.m0 + 2 * s.mc) * 1e-4); const v = slope(xs, ys);
      out.mc2 = { v, tol: 0.01 * v, hint: "I 对 d² 作直线，斜率 = 2m柱（kg）：平行轴定理" }; } else out.mc2 = { v: null, why: "小圆柱放四个位置" };
    const sw = ctx.okRows("sw");
    out.swe = sw.length && disc.length ? (() => { const T = mean(disc.map((r) => Tof(r, "tn"))); return { v: 100 * Math.abs(sw[sw.length - 1].vals.s - T) / T, tol: 0.3, hint: "|秒表测的一个周期 − 计时器的周期| / 计时器的周期（%）" }; })() : { v: null, why: "用秒表测一个周期" };
    const tr = rowsOf("k", "tray"), tc = rowsOf("k", "cyl"), tsph = rowsOf("k", "sphere"), rod = rowsOf("k", "rod");
    let Kt = null;
    if (tr.length && tc.length) { const T0 = mean(tr.map((r) => Tof(r, "kn"))), T1 = mean(tc.map((r) => Tof(r, "kn"))); Kt = P2 * (q.mcy * TO.DCY ** 2 / 8) / (T1 * T1 - T0 * T0);
      out.K = { v: Kt, tol: 0.005 * Kt, hint: "K = 4π²I柱/(T₁² − T₀²)，I柱 = mD²/8（N·m/rad）" }; } else out.K = { v: null, why: "空载物盘和标准圆柱各测一次" };
    out.Isph = Kt != null && tsph.length ? (() => { const T = mean(tsph.map((r) => Tof(r, "kn"))), v = Kt * T * T / P2 * 1e4; return { v, tol: 0.006 * v, hint: "I球 = KT²/(4π²)（10⁻⁴ kg·m²，含球托）" }; })() : { v: null, why: "测实心球" };
    if (Kt != null && rod.length >= 5) { const v = slope(rod.map((r) => TO.XS[r.sn.truth.xi] ** 2), rod.map((r) => Tof(r, "kn") ** 2)) * Kt / (2 * P2);
      out.msl = { v, tol: 0.01 * v, hint: "T² 对 x² 作直线，斜率 = 8π²m滑块/K，所以 m滑块 = 斜率 × K/(8π²)（kg）" }; } else out.msl = { v: null, why: "细杆上的滑块放五个位置" };
    return out;
  },
  explain: (ctx, w) => `下盘 I₀ = ${w.I0.v.toFixed(2)}×10⁻⁴ kg·m²，圆环 ${w.Iring.v.toFixed(2)}×10⁻⁴ kg·m²；I–d² 斜率 ${w.mc2.v.toFixed(4)} kg = 2m柱（平行轴定理）；秒表只测一个周期差 ${w.swe.v.toFixed(1)}%，计时器数 10 个周期就小十倍。扭摆 K = ${w.K.v.toFixed(5)} N·m/rad，实心球 ${w.Isph.v.toFixed(2)}×10⁻⁴ kg·m²，由斜率算出滑块质量 ${(w.msl.v * 1000).toFixed(1)} g。摆角超过 5° 周期偏大。机器人关节选电机时，负载的转动惯量就是这样量出来再折算的。`,
};

// J1-4 杨氏模量（光杠杆、应变片）
const yOf = (ctx) => mOf(ctx, "youngs").st;
// 第 219 轮: on the real-lab page a lever reading needs the apparatus set up and the scale seen sharp in the telescope
const R3 = () => (globalThis.WQYOUNG3D && globalThis.WQYOUNG3D.P) || null;
const r3Block = () => { const P = R3(); if (!P) return null; const r = P.r3, o = P.optics();
  if (r.mode === "exam") return o.ok ? null : "望远镜里读不到清楚的标尺像：装置还没调好";
  if (!P.levelOK()) return "底座还没调平：拧三个调平螺丝，让水准泡居中";
  if (r.lever !== "placed") return "光杠杆还没放好（后足在管制器顶面，两前足在平台凹槽里）";
  if (!o.aimed) return "望远镜没对准镜子：从镜筒上方缺口和准星看过去，对准光杠杆的镜面";
  if (!o.onScale) return "望远镜里看不到标尺：调镜面俯仰，让标尺像进到视场中间";
  if (!r.tel.lock) return "望远镜的高度锁紧手轮没拧紧：读数会跟着镜筒下沉";
  if (!o.cross) return "目镜里叉丝不清楚：先转目镜看清叉丝";
  if (!o.sharp) return "标尺像不清楚：转物镜调焦手轮，直到标尺像清楚、上下移眼没有视差";
  return null; };
const loadRow = (dir) => (ctx) => {
  const s = yOf(ctx), up = ctx.okRows("up").filter((r) => r.sn.truth.era === s.era);
  const blk = r3Block(); if (blk) return blk;
  if (dir === "up") {
    if (s.i > 0 && !up.some((r) => r.sn.truth.i === 0)) return "这一组先在零载荷读一次（加、卸预载或碰动光杠杆后都要从零载荷重读）";
    if (s.dir === "down" && s.i > 0) return "现在是在卸载，读数记到“卸载”里";
    return null;
  }
  if (!up.some((r) => r.sn.truth.i === K1().NMAX)) return `先加到 ${K1().NMAX} kg 读完，再一个一个卸`;
  return s.dir === "down" || s.i === K1().NMAX ? null : "卸载读数要在卸砝码的过程中读";
};
const K1 = () => root.WQMECHDYN.K.YNG;
L["J1-4"] = {
  conds: {
    up: loadRow("up"), down: loadRow("down"),
    zero: (ctx) => { const s = mOf(ctx, "micrometer").st; return s.mode === "zero" ? null : "测杆、测砧直接闭合（用棘轮），读零点"; },
    dw: (ctx) => { const s = mOf(ctx, "micrometer").st; if (s.mode !== "ball") return "千分尺要夹住钢丝"; return s.ratchet ? null : "直接拧紧把钢丝压扁了：退开，用棘轮重新夹"; },
    len: () => null,
    sg: (ctx) => { const s = yOf(ctx); const P = R3(); if (P && !P.r3.meter.on) return "应变仪还没开：先打开电源开关"; if (!s.pre) return "先加预载把钢丝拉直"; return s.zeroed ? null : "电桥没调零：读数里带着初始不平衡，先在零载荷调零"; },
  },
  checks: {
    setup: (ctx) => { const P = R3(); return P ? !!yOf(ctx).setupOK : true; },
    fault: (ctx) => { const s = yOf(ctx); return s.faultsClear ? s.faultsClear() && (!R3() || R3().r3.mode === "learn" || Object.keys(R3().r3.faults).length > 0) : true; },
    nopre: (ctx) => new Set(ctx.okRows("up").filter((r) => !r.sn.truth.pre).map((r) => r.sn.truth.i)).size >= 4,
    pre: (ctx) => yOf(ctx).pre,
    bump: (ctx) => yOf(ctx).bumps > 0,
    up8: (ctx) => { const s = yOf(ctx); return new Set(ctx.okRows("up").filter((r) => r.sn.truth.era === s.era && r.sn.truth.pre).map((r) => r.sn.truth.i)).size >= 8; },
    down8: (ctx) => { const s = yOf(ctx); return new Set(ctx.okRows("down").filter((r) => r.sn.truth.era === s.era && r.sn.truth.pre).map((r) => r.sn.truth.i)).size >= 8; },
    d3: (ctx) => new Set(ctx.okRows("dw").map((r) => r.sn.truth.pos)).size >= 3,
    len3: (ctx) => new Set(ctx.okRows("len").map((r) => r.sn.truth.what)).size >= 3,
    sg4: (ctx) => new Set(ctx.okRows("sg").map((r) => r.sn.truth.i)).size >= 4,
  },
  truth(ctx, k) {
    const s = yOf(ctx);
    if (k === "zero" || k === "dw") return { pos: mOf(ctx, "micrometer").st.pos };
    if (k === "len") return { what: mOf(ctx, "ruler").st.what };
    return { i: s.i, era: s.era, pre: s.pre };
  },
  results(ctx) {
    const out = {}, s = yOf(ctx), cur = (k) => ctx.okRows(k).filter((r) => r.sn.truth.era === s.era && r.sn.truth.pre);
    const last = (rows, i) => { const r = [...rows].reverse().find((x) => x.sn.truth.i === i); return r ? r.vals.n : null; };
    const up = cur("up"), dn = cur("down"), nb = [];
    for (let i = 0; i <= 7; i++) { const a = last(up, i), b = last(dn, i); if (a != null && b != null) nb[i] = (a + b) / 2; }
    const full = [0, 1, 2, 3, 4, 5, 6, 7].every((i) => nb[i] != null);
    const dn4 = full ? mean([0, 1, 2, 3].map((i) => nb[i + 4] - nb[i])) : null;
    out.dn = full ? { v: dn4, tol: 0.005 * dn4, hint: "逐差法：每个载荷取加、卸两次读数的平均 n̄ᵢ，Δn = [(n̄₄−n̄₀)+(n̄₅−n̄₁)+(n̄₆−n̄₂)+(n̄₇−n̄₃)]/4（mm，对应 4 kg）" } : { v: null, why: "预载后 0～7 kg 加、卸各读一遍（同一组）" };
    const z = ctx.val("zero", "k"), dw = vals(ctx, "dw", "k");
    const d = z != null && dw.length >= 3 ? mean(dw) - z : null;
    out.d = d != null ? { v: d, tol: 0.0012, hint: "d = 三处读数平均 − 零点（mm）" } : { v: null, why: "读零点，再量钢丝上、中、下三处" };
    const lens = {}; for (const r of ctx.okRows("len")) lens[r.sn.truth.what] = r.vals.l;
    if (dn4 && d && lens.L && lens.D && lens.b) { const E = 8 * 4 * 9.8 * (lens.L / 1000) * (lens.D / 1000) / (Math.PI * (d / 1000) ** 2 * (lens.b / 1000) * (dn4 / 1000)) / 1e11;
      out.E = { v: E, tol: 0.006 * E, hint: "E = 8FLD/(πd²bΔn)，F = 4 kg × 9.8 m/s²（10¹¹ Pa）" }; } else out.E = { v: null, why: "Δn、d、L、D、b 都要有" };
    const sg = ctx.okRows("sg");
    if (sg.length >= 4 && d) { const A = Math.PI * (d / 1000) ** 2 / 4, xs = sg.map((r) => r.vals.e * 1e-6), ys = sg.map((r) => r.sn.truth.i * 9.8 / A); const v = slope(xs, ys) / 1e11;
      out.Esg = { v, tol: 0.01 * v, hint: "σ = mg/A 对 ε 作直线，斜率就是 E（10¹¹ Pa）" }; } else out.Esg = { v: null, why: "应变仪调零后至少读四个载荷，并量出钢丝直径" };
    return out;
  },
  explain: (ctx, w) => `逐差 Δn = ${w.dn.v.toFixed(2)} mm / 4 kg，钢丝直径 ${w.d.v.toFixed(3)} mm，光杠杆法 E = ${w.E.v.toFixed(3)}×10¹¹ Pa，应变片法 ${w.Esg.v.toFixed(3)}×10¹¹ Pa。光杠杆把伸长放大了 2D/b ≈ ${Math.round(2 * 1500 / 70)} 倍；不加预载，前几千克还在拉直钢丝，增量偏大；碰动光杠杆，零点就跳了。机器人的钢丝绳传动、拉力传感器标定也要先预紧、再用应变片测。`,
};

// J1-5 弦振动与驻波
const sOf = (ctx) => mOf(ctx, "sonometer").st;
const resRow = (gen) => (ctx) => {
  const s = sOf(ctx), D = root.WQMECHDYN.son, { a } = D.amp(s);
  if (s.broken) return "弦断了，换一根再测";
  if (!!s.gen !== gen) return gen ? "改用信号源驱动，固定弦长调频率" : "改回固定驱动（200 Hz），移动劈尖找共振";
  return a >= 0.9 ? null : "还没到共振：弦的振幅没到最大（示波器上的幅度也没到最大），再细调";
};
L["J1-5"] = {
  conds: { ln: resRow(false), tm: resRow(false), fr: resRow(true) },
  checks: {
    m05: (ctx) => sOf(ctx).M === 0.5,
    ln1: (ctx) => ctx.okRows("ln").length >= 1,
    ln4: (ctx) => new Set(ctx.okRows("ln").filter((r) => r.sn.truth.M === 0.5).map((r) => r.sn.truth.n)).size >= 4,
    ln3b: (ctx) => new Set(ctx.okRows("ln").filter((r) => r.sn.truth.M === 1).map((r) => r.sn.truth.n)).size >= 3,
    tm5: (ctx) => new Set(ctx.okRows("tm").map((r) => r.sn.truth.M)).size >= 5,
    gen: (ctx) => sOf(ctx).sawGen,
    fr3: (ctx) => ctx.okRows("fr").length >= 3,
    nodes: (ctx) => { const s = sOf(ctx), D = root.WQMECHDYN.son, { a, n } = D.amp(s); return a >= 0.9 && n === 3 && !s.gen; },
  },
  truth(ctx) { const s = sOf(ctx), { n } = root.WQMECHDYN.son.amp(s); return { n, M: s.M, L: s.L, f: s.f }; },
  results(ctx) {
    const out = {}, f0 = root.WQMECHDYN.K.SON.F, lam = (M) => { const r = ctx.okRows("ln").filter((x) => x.sn.truth.M === M); if (new Set(r.map((x) => x.sn.truth.n)).size < 3) return null; return 2 * slope(r.map((x) => x.sn.truth.n), r.map((x) => x.vals.L / 1000)); };
    const l1 = lam(0.5), l2 = lam(1);
    out.lam = l1 ? { v: l1, tol: 0.004 * l1, hint: "张力 0.5 kg：L 对波腹数 n 作直线，斜率 = λ/2（m）" } : { v: null, why: "0.5 kg 下找 n = 1～4 的共振" };
    out.v1 = l1 ? { v: f0 * l1, tol: 0.004 * f0 * l1, hint: "v = fλ，f = 200.0 Hz（m/s）" } : { v: null, why: "先求 λ" };
    out.vr = l1 && l2 ? { v: l2 / l1, tol: 0.006, hint: "1.0 kg 与 0.5 kg 下波长之比，应为 √2" } : { v: null, why: "1.0 kg 下再找三个共振" };
    const tm = ctx.okRows("tm");
    if (new Set(tm.map((r) => r.sn.truth.M)).size >= 5) { const xs = tm.map((r) => r.sn.truth.M * 9.8), ys = tm.map((r) => (f0 * 2 * (r.vals.L / 1000) / r.sn.truth.n) ** 2), k = slope(xs, ys);
      out.mu = { v: 1000 / k, tol: 0.01 * 1000 / k, hint: "每行 v = 2fL/n，v² 对 T = Mg 作直线，斜率 = 1/μ；μ 用 g/m" }; } else out.mu = { v: null, why: "五个张力下各找一次共振" };
    const fr = ctx.okRows("fr");
    out.vg = fr.length >= 3 ? { v: mean(fr.map((r) => 2 * r.sn.truth.L * r.vals.f / r.sn.truth.n)), tol: 0.004 * mean(fr.map((r) => 2 * r.sn.truth.L * r.vals.f / r.sn.truth.n)), hint: "信号源法：每次 v = 2Lf/n（L 用劈尖所在弦长），取平均（m/s）" } : { v: null, why: "信号源扫频找三个共振" };
    return out;
  },
  explain: (ctx, w) => `0.5 kg 下 λ = ${w.lam.v.toFixed(4)} m，v = ${w.v1.v.toFixed(1)} m/s；张力加倍波长变为 ${w.vr.v.toFixed(3)} 倍（√2 = 1.414）；线密度 μ = ${w.mu.v.toFixed(3)} g/m；扫频法 v = ${w.vg.v.toFixed(1)} m/s。张力超过钢丝承受值弦会断。吉他调音、机器人钢丝绳传动的固有频率，都是 v = √(T/μ) 决定的。`,
};

// J1-9 凯特可逆摆
const kOf = (ctx) => mOf(ctx, "kater").st;
L["J1-9"] = {
  conds: {
    p: (ctx) => { const s = kOf(ctx), c = s.cnt;
      if (s.bal) return "摆挂回刀口上再计时";
      if (!s.swinging) return "先拉开放手让它摆起来";
      if (c.state !== "done" || c.key !== s.key()) return "计时器数完预置的周期数再记";
      if (s.askew) return "刀口没放正：每次数出来的周期都不一样（差零点几毫秒到一毫秒），先放正刀口";
      if (s.big) return "摆角约 10°：周期偏大约 0.19%，g 偏小约 0.4%，拉开 2° 左右重测";
      return null; },
    zc: (ctx) => kOf(ctx).bal ? null : "把摆平放在单刀口上，找到平衡位置再读",
    lk: () => null,
  },
  checks: {
    fault: () => { const P = root.WQJ1REAL; return !P || P.RG.r3.clear(); },
    askew: (ctx) => kOf(ctx).askewRuns >= 2,
    square: (ctx) => !kOf(ctx).askew,
    big: (ctx) => kOf(ctx).sawBig,
    t1: (ctx) => ctx.okRows("p").some((r) => r.sn.truth.edge === 1),
    t2: (ctx) => ctx.okRows("p").some((r) => r.sn.truth.edge === 2),
    adjust: (ctx) => { const by = {}; for (const r of ctx.okRows("p")) { const t = r.sn.truth; (by[t.zm] = by[t.zm] || {})[t.edge] = r.vals.t / t.N; }
      return Object.values(by).some((e) => e[1] && e[2] && Math.abs(e[1] - e[2]) < 1e-3); },
    t50: (ctx) => { const by = {}; for (const r of ctx.okRows("p").filter((x) => x.sn.truth.N >= 50)) (by[r.sn.truth.zm] = by[r.sn.truth.zm] || new Set()).add(r.sn.truth.edge); return Object.values(by).some((e) => e.size === 2); },
  },
  truth(ctx, k) { const s = kOf(ctx); return { edge: s.edge, zm: s.zm, N: s.cnt.N, k }; },
  results(ctx) {
    const out = {}, rows = ctx.okRows("p"), by = {};
    for (const r of rows) { const t = r.sn.truth; (by[t.zm] = by[t.zm] || { 1: [], 2: [], n: 0, last: 0 }); by[t.zm][t.edge].push(r); by[t.zm].last = rows.indexOf(r); }
    const cand = Object.entries(by).filter(([, e]) => e[1].length && e[2].length).sort((a, b) => b[1].last - a[1].last)[0];
    const lk = ctx.val("lk", "l");
    if (!cand || lk == null) { out.gs = out.g = { v: null, why: "同一摆锤位置正挂、倒挂都测，并量刀口间距" }; out.T1 = out.T2 = { v: null, why: "正挂、倒挂都测" }; return out; }
    const [zm, e] = cand, best = (a) => { const n = Math.max(...a.map((r) => r.sn.truth.N)); return mean(a.filter((r) => r.sn.truth.N === n).map((r) => r.vals.t / n)); };
    const T1 = best(e[1]), T2 = best(e[2]), Lm = lk / 1000;
    out.T1 = { v: T1, tol: 2e-5, hint: `摆锤在 ${(+zm * 1000).toFixed(1)} mm：正挂周期 T₁ = t/n（用周期数最多的那次，s）` };
    out.T2 = { v: T2, tol: 2e-5, hint: "倒挂周期 T₂（s）" };
    out.gs = { v: 4 * Math.PI ** 2 * Lm / ((T1 + T2) / 2) ** 2, tol: 2e-4 * 9.8, hint: "近似：g = 4π²L/T²，T 取 T₁、T₂ 的平均（m/s²）" };
    const z = ctx.okRows("zc").filter((r) => String(r.sn.truth.zm) === zm).map((r) => r.vals.z);
    if (z.length) { const h1 = z[z.length - 1] / 1000 - 0.150, g = 8 * Math.PI ** 2 / ((T1 * T1 + T2 * T2) / Lm + (T1 * T1 - T2 * T2) / (2 * h1 - Lm));
      out.g = { v: g, tol: 1e-4 * g, hint: "贝塞尔公式：8π²/g = (T₁² + T₂²)/L + (T₁² − T₂²)/(2h₁ − L)，h₁ = 重心到刀口 1 的距离（m/s²）" }; }
    else out.g = { v: null, why: "在这个摆锤位置把摆放在刀口上找重心" };
    return out;
  },
  explain: (ctx, w) => `T₁ = ${w.T1.v.toFixed(5)} s，T₂ = ${w.T2.v.toFixed(5)} s；近似公式 g = ${w.gs.v.toFixed(4)} m/s²，贝塞尔公式 g = ${w.g.v.toFixed(4)} m/s²。T₁、T₂ 越接近，结果越不依赖重心位置。刀口放歪，周期一次一个样；摆角大了周期变长、g 偏小。地质勘探用的重力仪，测的就是这样万分之一的 g 差别。`,
};

// J1-6 液体黏滞系数（落球法）
const vOfS = (ctx) => mOf(ctx, "viscometer").st;
L["J1-6"] = {
  conds: {
    zero: (ctx) => mOf(ctx, "micrometer").st.mode === "zero" ? null : "测杆、测砧直接闭合（用棘轮），读零点",
    bd: (ctx) => { const s = mOf(ctx, "micrometer").st; if (s.mode !== "ball") return "千分尺要夹住钢球"; return s.ratchet ? null : "直接拧紧把钢球压住了：退开，用棘轮重新夹"; },
    ft: (ctx) => { const s = vOfS(ctx), R = s.run;
      if (s.laser) return "两道光电门才给 A→B 的时间：改回两道光电门";
      if (!R || R.t < R.tB) return "放球，等小球过了光电门 B 再记";
      if (R.ai === 0) return "上光电门离液面只有 20 mm：小球还带着入液时的扰动，过这一段偏快，时间偏短，黏度偏小；把 A 移到 60 mm 以下";
      if (R.wall) return "小球贴着管壁落：管壁附近阻力大得多，落得慢，黏度偏大；从量筒中心放球";
      return null; },
  },
  checks: {
    bd2: (ctx) => { const by = {}; for (const r of ctx.okRows("bd")) (by[r.sn.truth.ball] = by[r.sn.truth.ball] || new Set()).add(r.sn.truth.pos); return Object.values(by).filter((x) => x.size >= 3).length >= 2; },
    near: (ctx) => vOfS(ctx).sawNear, wall: (ctx) => vOfS(ctx).sawWall,
    laser: (ctx) => { const s = vOfS(ctx), R = s.run; return s.sawLaser && !!R && R.done; },
    f2: (ctx) => new Set(ctx.okRows("ft").filter((r) => r.sn.truth.liq === "gear" && r.sn.truth.T === 20).map((r) => r.sn.truth.ball)).size >= 2,
    f30: (ctx) => ctx.okRows("ft").some((r) => r.sn.truth.liq === "gear" && r.sn.truth.T === 30),
    fg: (ctx) => ctx.okRows("ft").some((r) => r.sn.truth.liq === "gly" && r.sn.truth.T === 20),
    fault: () => { const P = root.WQJ1REAL; return !P || P.RG.r3.clear(); },
  },
  truth(ctx, k) { const s = vOfS(ctx), R = s.run || {};
    if (k === "zero" || k === "bd") return { ball: s.ball, pos: mOf(ctx, "micrometer").st.pos };
    return { liq: R.liq, T: R.T, ball: R.ball, rho: root.WQMECHDYN.vis.rho({ liq: R.liq, T: R.T }) }; },
  results(ctx) {
    const out = {}, V = root.WQMECHDYN.K.VIS, z = ctx.val("zero", "k"), dOf = {};
    for (const b of [0, 1, 2]) { const a = ctx.okRows("bd").filter((r) => r.sn.truth.ball === b).map((r) => r.vals.k); if (a.length >= 3 && z != null) dOf[b] = mean(a) - z; }
    const eta = (liq, T, corr) => { const r = ctx.okRows("ft").filter((x) => x.sn.truth.liq === liq && x.sn.truth.T === T && dOf[x.sn.truth.ball] != null); if (!r.length) return null;
      return mean(r.map((x) => { const d = dOf[x.sn.truth.ball] / 1000; return (7800 - x.sn.truth.rho) * 9.8 * d * d * x.vals.t / (18 * V.L * (corr ? 1 + 2.4 * d / V.D : 1)); })); };
    const e20 = eta("gear", 20, true), e20n = eta("gear", 20, false), e30 = eta("gear", 30, true), eg = eta("gly", 20, true);
    const R = (v, h, why) => v != null ? { v, tol: 0.01 * v, hint: h } : { v: null, why };
    out.e20 = R(e20, "η = (ρs − ρ)g d² t/[18 l (1 + 2.4d/D)]，各个球平均（Pa·s）", "量过直径的球在 20 °C 齿轮油里落一次");
    out.e20n = R(e20n, "同上但不乘管壁修正 (1 + 2.4d/D)（Pa·s）", "同上");
    out.e30 = R(e30, "30 °C 齿轮油（Pa·s）", "30 °C 齿轮油里落一次（球要量过直径）");
    out.eg = R(eg, "20 °C 甘油（Pa·s）", "20 °C 甘油里落一次（球要量过直径）");
    return out;
  },
  explain: (ctx, w) => `齿轮油 20 °C η = ${w.e20.v.toFixed(3)} Pa·s（不修正管壁 ${w.e20n.v.toFixed(3)}，偏大 ${(100 * (w.e20n.v / w.e20.v - 1)).toFixed(0)}%），30 °C ${w.e30.v.toFixed(3)} Pa·s；甘油 20 °C ${w.eg.v.toFixed(3)} Pa·s。温度升 10 °C 黏度掉一半左右，所以机器人减速器冬天冷启动阻力大。上光电门离液面太近黏度偏小，贴壁落黏度偏大。`,
};

// J1-7 金属比热容（混合法）
const cOf = (ctx) => mOf(ctx, "calorimeter").st;
const lineAt = (pts, t) => { const k = slope(pts.map((p) => p[0]), pts.map((p) => p[1])), mx = mean(pts.map((p) => p[0])), my = mean(pts.map((p) => p[1])); return my + k * (t - mx); };
L["J1-7"] = {
  conds: {
    wt: (ctx) => cOf(ctx).weigh ? null : "先把要称的东西放到天平上",
    tb: () => null,
    tp: (ctx) => { const s = cOf(ctx);
      if (s.clock == null) return "内筒放进量热器、开秒表后再读温度";
      if (s.dropped && s.dropDur > 1) return `投样品用了 ${s.dropDur} s：样品在空气里散热，进水时已比沸水浴低了几度，c 偏小；倒掉重做`;
      return null; },
  },
  checks: {
    cup: (ctx) => ctx.okRows("wt").some((r) => r.sn.truth.what === "cup"),
    water: (ctx) => ctx.okRows("wt").some((r) => r.sn.truth.what === "cupw"),
    samp: (ctx) => ctx.okRows("wt").some((r) => r.sn.truth.what === "samp"),
    heat: (ctx) => cOf(ctx).heatT >= 240,
    pre3: (ctx) => ctx.okRows("tp").filter((r) => r.sn.truth.t0 == null).length >= 3,
    drop: (ctx) => { const s = cOf(ctx); return s.dropped && s.dropDur <= 1; },
    post: (ctx) => { const a = ctx.okRows("tp").filter((r) => r.sn.truth.t0 != null); return a.length >= 15 && Math.max(...a.map((r) => r.sn.truth.t - r.sn.truth.t0)) >= 240; },
    daq: (ctx) => { const s = cOf(ctx); return s.sawDaq && s.log.length >= 60; },
  },
  truth(ctx, k) { const s = cOf(ctx); return k === "wt" ? { what: s.weigh, samp: s.samp } : { t: s.clock, t0: s.t0, samp: s.samp }; },
  results(ctx) {
    const out = {}, tp = ctx.okRows("tp"), t0 = (tp.find((r) => r.sn.truth.t0 != null) || { sn: { truth: {} } }).sn.truth.t0;
    const pre = tp.filter((r) => r.sn.truth.t0 == null).map((r) => [r.sn.truth.t, r.vals.T]), post = tp.filter((r) => r.sn.truth.t0 != null && r.sn.truth.t - r.sn.truth.t0 >= 120).map((r) => [r.sn.truth.t, r.vals.T]);
    const t1 = t0 != null && pre.length >= 3 ? lineAt(pre, t0) : null, tf = t0 != null && post.length >= 4 ? lineAt(post, t0) : null;
    out.t1 = t1 != null ? { v: t1, tol: 0.05, hint: "投入前各点连直线，延长到投入时刻（°C）" } : { v: null, why: "投入前至少读三次" };
    out.tf = tf != null ? { v: tf, tol: 0.05, hint: "投入 2 分钟以后的降温段连直线，反向延长到投入时刻：修正了散热的末温（°C）" } : { v: null, why: "投入后读到 4 分钟以上" };
    const w = (k) => { const r = ctx.okRows("wt").filter((x) => x.sn.truth.what === k); return r.length ? r[r.length - 1].vals.w : null; };
    const mc = w("cup"), mw = w("cupw") != null && mc != null ? w("cupw") - mc : null, ms = w("samp"), tb = ctx.val("tb", "b");
    const cc = (T) => (mw * 4.18 + mc * 0.900) * (T - t1) / (ms * (tb - T));
    if ([mc, mw, ms, tb, t1, tf].every((v) => v != null)) {
      const c = cc(tf), mx = Math.max(...tp.filter((r) => r.sn.truth.t0 != null).map((r) => r.vals.T)), cn = cc(mx);
      out.c = { v: c, tol: 0.01 * c, hint: "c = (m水c水 + m筒c铝)(T末 − T初)/[m样(T样 − T末)]，T 用外推修正后的值（J/(g·K)）" };
      out.cn = { v: cn, tol: 0.01 * cn, hint: "同上，但 T末 直接用读到的最高温度（J/(g·K)）" };
    } else { out.c = { v: null, why: "称内筒、内筒 + 水、样品，读沸水浴温度，并外推出初温、末温" }; out.cn = { v: null, why: "同上" }; }
    return out;
  },
  explain: (ctx, w) => `外推初温 ${w.t1.v.toFixed(2)} °C、末温 ${w.tf.v.toFixed(2)} °C；比热容 ${w.c.v.toFixed(3)} J/(g·K)，直接用最高温度算得 ${w.cn.v.toFixed(3)}（偏小 ${(100 * (1 - w.cn.v / w.c.v)).toFixed(1)}%）。混合过程中量热器一直在向外散热，最高温度比“不散热时的末温”低，所以要作图外推；投样品慢了，样品在路上散热，c 也偏小。机器人电机的温升计算要用到外壳、线圈材料的比热容。`,
};

// J1-8 不良导体导热系数（稳态法）
const ncOf = (ctx) => mOf(ctx, "conductivity").st;
L["J1-8"] = {
  conds: {
    st: (ctx) => { const s = ncOf(ctx), D = root.WQMECHDYN.con;
      if (s.phase !== "steady") return "稳态读数要在样品夹在加热盘和散热盘之间时读";
      if (!s.heat) return "先开加热";
      if (!s.pressed) return "样品和盘之间没压紧，有一层空气：空气层的热阻算进了“样品”，导热系数偏小；拧紧螺旋压紧再等稳态";
      if (!D.steady(s)) { s.sawEarly = true; return "还没到稳态（散热盘 10 分钟内温度变化还大于 0.1 °C）：这时 E₁ − E₂ 偏大、散热盘温度偏低，算出的导热系数偏小；再等"; }
      return null; },
    cl: (ctx) => ncOf(ctx).phase === "cool" ? null : "冷却读数要在移开加热盘、散热盘单独冷却时读",
  },
  checks: {
    press: (ctx) => ncOf(ctx).pressed, heat: (ctx) => ncOf(ctx).heat, daq: (ctx) => ncOf(ctx).sawDaq, early: (ctx) => ncOf(ctx).sawEarly,
    steady: (ctx) => root.WQMECHDYN.con.steady(ncOf(ctx)),
    reheat: (ctx) => ncOf(ctx).phase !== "steady",
    cl8: (ctx) => { const st = ctx.okRows("st"), e2 = st.length ? st[st.length - 1].vals.e2 : null; return e2 != null && ctx.okRows("cl").filter((r) => Math.abs(r.vals.e - e2) <= 0.15).length >= 4 && ctx.okRows("cl").length >= 8; },
  },
  truth(ctx) { const s = ncOf(ctx); return { t: s.clock, phase: s.phase }; },
  results(ctx) {
    const out = {}, C = root.WQMECHDYN.K.CON, s = ncOf(ctx), st = ctx.okRows("st"), last = st[st.length - 1];
    if (!last) { out.e1 = out.e2 = out.rate = out.lam = { v: null, why: "稳态时读 E₁、E₂" }; return out; }
    const e1 = last.vals.e1, e2 = last.vals.e2;
    out.e1 = { v: e1, tol: 0.002, hint: "稳态时加热盘热电偶读数（mV）" }; out.e2 = { v: e2, tol: 0.002, hint: "稳态时散热盘热电偶读数（mV）" };
    const near = ctx.okRows("cl").filter((r) => Math.abs(r.vals.e - e2) <= 0.15);
    if (near.length < 4) { out.rate = out.lam = { v: null, why: "冷却时在 E₂ 上下 0.15 mV 内至少读四次" }; return out; }
    const rate = -slope(near.map((r) => r.sn.truth.t), near.map((r) => r.vals.e));
    out.rate = { v: rate, tol: 0.03 * rate, hint: "冷却曲线在 E₂ 附近的斜率：取 E₂ ± 0.15 mV 内的点作直线（mV/s，取正值）" };
    const lam = s.mp * 385 * rate * (C.RP + 2 * C.HP) / (2 * C.RP + 2 * C.HP) * C.HB / ((e1 - e2) * Math.PI * C.RB ** 2);
    out.lam = { v: lam, tol: 0.03 * lam, hint: "λ = m c (dE/dt) (R_P + 2h_P)/(2R_P + 2h_P) · h_B/[(E₁ − E₂)πR_B²]（W/(m·K)）" };
    return out;
  },
  explain: (ctx, w) => `稳态 E₁ = ${w.e1.v.toFixed(3)} mV、E₂ = ${w.e2.v.toFixed(3)} mV，E₂ 处冷却速率 ${(w.rate.v * 1000).toFixed(3)} µV/s，橡胶导热系数 λ = ${w.lam.v.toFixed(3)} W/(m·K)。稳态时通过样品的热流等于散热盘向外散的热，这个散热速率用冷却法在同一温度下测出；因子 (R_P + 2h_P)/(2R_P + 2h_P) 是稳态时只有下表面和侧面散热。没到稳态、没压紧，λ 都偏小。机器人电机、电池包的隔热垫、导热垫选型，看的就是这个数。`,
};

// 第 220 轮: the J1 labs that are real-lab pages
for (const k of ["J1-1", "J1-2", "J1-3", "J1-6", "J1-9"]) realWrap(L[k]);
root.WQBENCHLABS = L;
})(typeof window !== "undefined" ? window : globalThis);
