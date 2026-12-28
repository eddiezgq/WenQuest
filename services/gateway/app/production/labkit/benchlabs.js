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

root.WQBENCHLABS = L;
})(typeof window !== "undefined" ? window : globalThis);
