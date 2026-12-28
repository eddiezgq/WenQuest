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

root.WQBENCHLABS = L;
})(typeof window !== "undefined" ? window : globalThis);
