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

root.WQBENCHLABS = L;
})(typeof window !== "undefined" ? window : globalThis);
