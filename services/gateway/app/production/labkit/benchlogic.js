// WenQuest electronics bench — digital logic (第 215 轮，J5-8): 74LS chips on the breadboard, the logic trainer box
// (+5 V, four logic switches, a single-pulse / clock output, four LED indicators, a seven-segment display) and an 8-channel
// logic analyzer. The chips are simulated at the logic level with unit gate delays (10 ns, 74LS class): a net's level comes
// from whatever drives it (the box, a switch, a chip output); a TTL input left open reads HIGH; two outputs driving a net
// to opposite levels fight (the chip heats up and, if left, burns); a chip without +5 V and GND does nothing.
// Delays and the trainer's parameters are example values (示例值).
//
//   WQLOGIC.step(B, realDt)   advance the trainer's clock and settle the logic; records what the analyzer's channels see
//   WQLOGIC.state(B)          { on, sw, led, segs, digit, la } as the box and analyzer show it now
(function (root) {
"use strict";
const W = root.WQBENCH;
const TD = 10e-9;                                   // one gate delay (74LS ≈ 10 ns, 示例值)
const NAND = (a) => (a.every((x) => x) ? 0 : 1), AND = (a) => (a.every((x) => x) ? 1 : 0), XOR = (a) => (a[0] ^ a[1]), NOT = (a) => (a[0] ? 0 : 1);
const quad = (f) => [[f, [1, 2], 3], [f, [4, 5], 6], [f, [9, 10], 8], [f, [12, 13], 11]];
const CHIPS = {
  U7400: { label: "74LS00 四 2 输入与非门", pins: 14, vcc: 14, gnd: 7, gates: quad(NAND) },
  U7408: { label: "74LS08 四 2 输入与门", pins: 14, vcc: 14, gnd: 7, gates: quad(AND) },
  U7486: { label: "74LS86 四 2 输入异或门", pins: 14, vcc: 14, gnd: 7, gates: quad(XOR) },
  U7404: { label: "74LS04 六反相器", pins: 14, vcc: 14, gnd: 7, gates: [[NOT, [1], 2], [NOT, [3], 4], [NOT, [5], 6], [NOT, [9], 8], [NOT, [11], 10], [NOT, [13], 12]] },
  U7420: { label: "74LS20 双 4 输入与非门", pins: 14, vcc: 14, gnd: 7, gates: [[NAND, [1, 2, 4, 5], 6], [NAND, [9, 10, 12, 13], 8]] },
  // 74LS161: 1 CLR̄ 2 CLK 3–6 A–D 7 ENP 8 GND 9 LOAD̄ 10 ENT 11 QD 12 QC 13 QB 14 QA 15 RCO 16 VCC
  U74161: { label: "74LS161 四位二进制计数器", pins: 16, vcc: 16, gnd: 8, seq: "161", outs: [14, 13, 12, 11, 15] },
  // 74LS48: 7 A 1 B 2 C 6 D (3 LT̄ 4 BI/RBO 5 RBĪ) → 13 a 12 b 11 c 10 d 9 e 15 f 14 g (active high, for a common-cathode display)
  U7448: { label: "74LS48 七段译码器", pins: 16, vcc: 16, gnd: 8, seq: "48", outs: [13, 12, 11, 10, 9, 15, 14] },
};
// the 74LS48's segment table, codes 0–15 (6 without the top bar, 9 without the bottom; 10–14 odd glyphs, 15 blank)
const SEG48 = ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "cdefg", "abc", "abcdefg", "abcfg", "deg", "cdg", "bfg", "adfg", "defg", ""];
const DIGIT = {}; SEG48.slice(0, 10).forEach((s, d) => (DIGIT[s] = d));
for (const [k, c] of Object.entries(CHIPS)) W.PARTS[k] = { kind: "IC", nom: 0, tol: 0, label: c.label, pins: c.pins, rng2: true };

// the trainer's and the analyzer's terminals
const T = { lgV: "实验箱 +5 V", lgG: "实验箱 GND", cp: "实验箱 CP（单脉冲 / 时钟）", laG: "逻辑分析仪 GND" };
for (let k = 1; k <= 4; k++) { T["sw" + k] = `逻辑开关 S${k}`; T["led" + k] = `LED 指示 L${k}`; }
for (const s of "abcdefg") T["sg" + s] = `数码管 ${s}`;
for (let k = 0; k < 8; k++) T["la" + k] = `逻辑分析仪 D${k}`;
Object.assign(W.TERMS, T);
W.EXTRA_LEADS = Object.assign(W.EXTRA_LEADS || {}, { lgV: "#e3342f", lgG: "#1f1f1f", cp: "#ff8a1a", laG: "#555",
  sw1: "#8e44ad", sw2: "#9b59b6", sw3: "#a569bd", sw4: "#bb8fce", led1: "#27ae60", led2: "#2ecc71", led3: "#58d68d", led4: "#82e0aa",
  ...Object.fromEntries([..."abcdefg"].map((s) => ["sg" + s, "#c0392b"])), ...Object.fromEntries([...Array(8)].map((_, k) => ["la" + k, ["#f1c40f", "#3498db", "#e67e22", "#1abc9c", "#e84393", "#95a5a6", "#6c5ce7", "#00b894"][k]])) });
W.EXTRA_INST_TERMS = Object.assign(W.EXTRA_INST_TERMS || {}, {
  logic: ["lgV", "lgG", "sw1", "sw2", "sw3", "sw4", "cp", "led1", "led2", "led3", "led4", ..."abcdefg".split("").map((s) => "sg" + s)],
  la: ["la0", "la1", "la2", "la3", "la4", "la5", "la6", "la7", "laG"],
});
W.EXTRA_LEAD_X = Object.assign(W.EXTRA_LEAD_X || {}, { lgV: 30, lgG: 46, sw1: 62, sw2: 74, sw3: 86, sw4: 98, cp: 112, led1: 128, led2: 140, led3: 152, led4: 164,
  sga: 180, sgb: 190, sgc: 200, sgd: 210, sge: 220, sgf: 230, sgg: 240, la0: 860, la1: 870, la2: 880, la3: 890, la4: 900, la5: 910, la6: 920, la7: 930, laG: 950 });

const CLOCKS = { off: 0, "1": 1, "10": 10, "1000": 1000 };
function L(B) {
  if (!B.lg) B.lg = { on: false, sw: [0, 0, 0, 0], clk: "off", cp: 0, t: 0, pulseEnd: null, nextEdge: null, chips: {}, vals: {}, la: { tr: {}, last: {} }, hot: {} };
  return B.lg;
}
const chipOf = (lg, p) => lg.chips[p.id] || (lg.chips[p.id] = { q: 0, clk: 1, out: {}, pend: null });

// one settle at time t: unit-delay iterations until nothing changes. Returns the contention found (outputs fighting).
function settle(B, t, opt = {}) {
  const lg = L(B), net = B.nets(), C = B.clips, rec = opt.rec !== false;
  const ics = B.parts.filter((p) => W.PARTS[p.type].kind === "IC" && !p.dmg);
  const pinNet = (p, n) => net(p.pins[n - 1]);
  const fights = new Set(); let boxShort = false;
  const resolve = () => {
    const dr = new Map(), add = (n, v, who) => { if (n == null) return; if (!dr.has(n)) dr.set(n, []); dr.get(n).push([v, who]); };
    if (C.lgG) add(net(C.lgG), 0, "box");
    if (lg.on) {
      if (C.lgV) add(net(C.lgV), 1, "box");
      for (let k = 1; k <= 4; k++) if (C["sw" + k]) add(net(C["sw" + k]), lg.sw[k - 1], "box");
      if (C.cp) add(net(C.cp), opt.cp != null ? opt.cp : lg.cp, "box");
    }
    for (const p of ics) { const st = chipOf(lg, p); for (const [pin, v] of Object.entries(st.out)) add(pinNet(p, +pin), v, p.id); }
    const vals = {};
    for (const [n, ds] of dr) {
      const hi = ds.some(([v]) => v === 1), lo = ds.some(([v]) => v === 0);
      if (hi && lo) { vals[n] = "X"; for (const [, w] of ds) if (w !== "box") fights.add(w); if (ds.filter(([, w]) => w === "box").length > 1 && ds.some(([v, w]) => w === "box" && v === 1) && ds.some(([v, w]) => w === "box" && v === 0)) boxShort = true; }
      else vals[n] = hi ? 1 : 0;
    }
    return vals;
  };
  const powered = (p, vals) => { const c = CHIPS[p.type]; return lg.on && vals[pinNet(p, c.vcc)] === 1 && C.lgG && pinNet(p, c.gnd) === net(C.lgG) && C.lgV && pinNet(p, c.vcc) === net(C.lgV); };
  const inp = (vals, p, n) => { const v = vals[pinNet(p, n)]; return v === undefined || v === "X" ? 1 : v; };   // open TTL input = HIGH
  let vals = resolve();
  for (let k = 0; k < 80; k++) {
    let changed = false;
    for (const p of ics) {
      const c = CHIPS[p.type], st = chipOf(lg, p), was = JSON.stringify(st.out);
      if (!powered(p, vals)) { st.out = {}; st.pend = null; if (was !== "{}") changed = true; continue; }
      const out = {};
      if (c.gates) for (const [f, ins, o] of c.gates) out[o] = f(ins.map((n) => inp(vals, p, n)));
      else if (c.seq === "161") {
        const clr = inp(vals, p, 1), clk = inp(vals, p, 2), load = inp(vals, p, 9), enp = inp(vals, p, 7), ent = inp(vals, p, 10);
        if (!clr) { if (st.q !== 0 && !st.pend) st.pend = { q: 0, k: k + 1 }; }
        else if (clk && !st.clk) {                                        // rising clock edge
          const d = inp(vals, p, 3) | (inp(vals, p, 4) << 1) | (inp(vals, p, 5) << 2) | (inp(vals, p, 6) << 3);
          if (!load) st.pend = { q: d, k: k + 1 }; else if (enp && ent) st.pend = { q: (st.q + 1) & 15, k: k + 1 };
        }
        st.clk = clk;
        if (st.pend && k >= st.pend.k) { st.q = st.pend.q; st.pend = null; }
        if (st.pend) changed = true;
        [14, 13, 12, 11].forEach((pin, i) => (out[pin] = (st.q >> i) & 1));
        out[15] = st.q === 15 && ent ? 1 : 0;
      } else if (c.seq === "48") {
        const code = inp(vals, p, 7) | (inp(vals, p, 1) << 1) | (inp(vals, p, 2) << 2) | (inp(vals, p, 6) << 3);
        const lt = inp(vals, p, 3), bi = inp(vals, p, 4), segs = !lt ? "abcdefg" : !bi ? "" : SEG48[code];
        [..."abcdefg"].forEach((s, i) => (out[c.outs[i]] = segs.includes(s) ? 1 : 0));
      }
      if (JSON.stringify(out) !== was) { st.out = out; changed = true; }
    }
    const nv = resolve();
    if (rec) record(B, lg, t + (k + 1) * TD, nv, net);
    vals = nv;
    if (!changed) break;
  }
  lg.vals = vals;
  return { fights, boxShort };
}
// what each analyzer channel sees: its net's level if its ground is the circuit's; open inputs read LOW (pull-down)
function laLevels(B, lg, vals, net) {
  const C = B.clips, gOk = C.laG && C.lgG && net(C.laG) === net(C.lgG), out = [];
  for (let k = 0; k < 8; k++) {
    if (!C["la" + k]) { out.push(null); continue; }
    if (!gOk) { out.push(Math.random() < 0.5 ? 1 : 0); continue; }                // no common ground: the trace jumps about
    const v = vals[net(C["la" + k])]; out.push(v === 1 ? 1 : 0);
  }
  return out;
}
function record(B, lg, t, vals, net) {
  const lv = laLevels(B, lg, vals, net);
  lv.forEach((v, k) => {
    if (v == null) return;
    const tr = lg.la.tr[k] || (lg.la.tr[k] = []);
    if (!tr.length || tr[tr.length - 1][1] !== v) { tr.push([t, v]); if (tr.length > 30000) tr.splice(0, tr.length - 20000); }
  });
}

// advance the trainer by realDt seconds of wall clock
function step(B, realDt) {
  const lg = L(B), t1 = lg.t + realDt, f = CLOCKS[lg.clk] || 0;
  let n = 0;
  if (f && lg.on) {
    const half = 0.5 / f; if (lg.nextEdge == null || lg.nextEdge < lg.t) lg.nextEdge = Math.ceil(lg.t / half) * half;
    while (lg.nextEdge <= t1 && n < 4000) { lg.cp ^= 1; settle(B, lg.nextEdge); lg.nextEdge += half; n++; }
  } else lg.nextEdge = null;
  if (lg.pulseEnd != null && lg.pulseEnd <= t1) { lg.cp = 0; settle(B, lg.pulseEnd); lg.pulseEnd = null; }
  lg.t = t1;
  const r = settle(B, t1);
  if (r.boxShort) { lg.on = false; B.events.push({ t: Date.now(), kind: "short", text: "实验箱 +5 V 被短路到 GND：电源保护关断（指示灯灭）。查接线再开" }); settle(B, t1); }
  for (const id of Object.keys(lg.hot)) if (!r.fights.has(id)) lg.hot[id] = Math.max(0, lg.hot[id] - realDt);
  for (const id of r.fights) {
    lg.hot[id] = (lg.hot[id] || 0) + realDt;
    const p = B.parts.find((q) => q.id === id);
    if (p && !p.dmg && lg.hot[id] > 1.5) { p.dmg = "dead"; B.events.push({ t: Date.now(), kind: "dead", part: id, text: `${W.PARTS[p.type].label.split(" ")[0]} 的输出和别的输出（或电源）顶在一起，芯片发烫烧坏了，换一片` }); }
    else if (p && !p.dmg && lg.hot[id] > 0.3 && !lg["warn" + id]) { lg["warn" + id] = true; B.events.push({ t: Date.now(), kind: "hot", part: id, text: `${W.PARTS[p.type].label.split(" ")[0]} 发烫：两个输出接在一起互相顶着（一个拉高、一个拉低）` }); }
  }
}
function pulse(B) { const lg = L(B); if (!lg.on) return; lg.cp = 1; settle(B, lg.t); lg.pulseEnd = lg.t + 0.02; }
function state(B) {
  const lg = L(B), net = B.nets(), C = B.clips, lvl = (t) => (C[t] && lg.on ? lg.vals[net(C[t])] : undefined);
  const led = [1, 2, 3, 4].map((k) => (lvl("led" + k) === 1 ? 1 : 0));
  const segs = [..."abcdefg"].filter((s) => lvl("sg" + s) === 1).join("");
  return { on: lg.on, sw: [...lg.sw], led, segs, digit: segs in DIGIT ? DIGIT[segs] : null, clk: lg.clk, cp: lg.cp };
}
// what the circuit would do, without touching it: the levels with the switches set to sw (majority-voter check), or the
// display / counter after each of n clock pulses (counter checks). Restores everything afterwards.
function probe(B, fn) {
  const lg = L(B), save = JSON.stringify({ sw: lg.sw, cp: lg.cp, chips: lg.chips, vals: lg.vals });
  try { return fn(lg); } finally { const s = JSON.parse(save); Object.assign(lg, s); }
}
function truthTable(B, ledTerm) {
  return probe(B, (lg) => [...Array(8)].map((_, m) => { lg.sw = [(m >> 2) & 1, (m >> 1) & 1, m & 1, lg.sw[3]]; settle(B, lg.t, { rec: false }); const C = B.clips, net = B.nets(); return C[ledTerm] && lg.on ? (lg.vals[net(C[ledTerm])] === 1 ? 1 : 0) : null; }));
}
function sequence(B, n, readQ) {
  return probe(B, (lg) => { const out = []; for (let k = 0; k < n; k++) { settle(B, lg.t, { rec: false, cp: 1 }); lg.cp = 1; settle(B, lg.t, { rec: false, cp: 0 }); lg.cp = 0; out.push(readQ ? readQ(lg) : state(B).digit); } return out; });
}
// analyzer capture: the window of 10 divisions around the latest trigger edge on channel src (or the latest time)
function capture(B, la) {
  const lg = L(B), tr = lg.la.tr, span = la.tdiv * 10, now = lg.t;
  let tc = null; const ch = tr[la.src] || [];
  for (let i = ch.length - 1; i > 0; i--) { const [t, v] = ch[i]; if (t + span / 2 > now) continue; if ((la.edge === "rise" && v === 1) || (la.edge === "fall" && v === 0)) { tc = t; break; } }
  const trig = tc != null; if (!trig) tc = now - span / 2;
  const t0 = tc - span / 2, rows = [];
  for (let k = 0; k < 8; k++) {
    const c = tr[k]; if (!B.clips["la" + k] || !c) { rows.push(null); continue; }
    let i = c.length - 1; while (i > 0 && c[i][0] > t0) i--;
    const seg = [[t0, c[i] && c[i][0] <= t0 ? c[i][1] : 0]];
    for (let j = i + 1; j < c.length && c[j][0] <= t0 + span; j++) seg.push([c[j][0], c[j][1]]);
    rows.push(seg);
  }
  return { t0, span, trig, rows, tdiv: la.tdiv };
}
// cursor readout: X1, X2 in divisions from the left edge of the capture
function cursors(cap, x1, x2) { return { dt: Math.abs(x2 - x1) * cap.tdiv, t1: cap.t0 + x1 * cap.tdiv, t2: cap.t0 + x2 * cap.tdiv }; }
// low pulses of a channel inside a capture: [[start, end]]
function pulses(cap, k, level = 0) {
  const r = cap.rows[k]; if (!r) return [];
  const out = []; for (let i = 1; i < r.length; i++) if (r[i][1] === level && i + 1 < r.length) out.push([r[i][0], r[i + 1][0]]);
  return out;
}

// ================================================================ the trainer's and the analyzer's front panels
const LA_TDIVS = [1e-8, 2e-8, 5e-8, 1e-7, 2e-7, 5e-7, 1e-6, 1e-5, 1e-4, 1e-3, 2e-3, 5e-3, 1e-2, 2e-2, 5e-2, 0.1, 0.2, 0.5];
function mount(o) {
  const { B, INST, shelf, act } = o, ui = o.ui, el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const lg = L(B);
  ui.la = { tdiv: 1e-3, src: 0, edge: "rise", run: true, single: null, cap: null, cur: null };
  if (INST.includes("logic")) {
    const bx = el("div", "inst lgbox");
    bx.innerHTML = `<div class="inst-brand"><b>WQ-DL1</b><span>数字电路实验箱</span></div>
      <div class="lg-body"><div class="lg-col"><h5>电源 +5 V</h5><button id="lgOn" class="pwr">⏻</button><i id="lgLed" class="lamp"></i></div>
      <div class="lg-col"><h5>逻辑开关</h5><div class="lg-sw">${[1, 2, 3, 4].map((k) => `<button data-sw="${k}" class="sw">S${k}<b>0</b></button>`).join("")}</div></div>
      <div class="lg-col"><h5>CP</h5><div class="krow"><button id="lgP">单脉冲</button></div><div class="krow">${Object.keys(CLOCKS).map((k) => `<button data-clk="${k}">${k === "off" ? "停" : k === "1000" ? "1 kHz" : k + " Hz"}</button>`).join("")}</div></div>
      <div class="lg-col"><h5>LED</h5><div class="lg-leds">${[1, 2, 3, 4].map((k) => `<span><i id="lgL${k}" class="lamp g"></i>L${k}</span>`).join("")}</div></div>
      <div class="lg-col"><h5>数码管（共阴）</h5><svg id="lgSeg" viewBox="0 0 60 90" width="54" height="80"></svg></div></div>`;
    shelf.appendChild(bx);
    const $ = (s) => bx.querySelector(s);
    $("#lgOn").onclick = () => { lg.on = !lg.on; act("logicpower", lg.on); };
    bx.querySelectorAll("[data-sw]").forEach((b) => (b.onclick = () => { const k = +b.dataset.sw; lg.sw[k - 1] ^= 1; act("switch", "S" + k, lg.sw[k - 1]); }));
    $("#lgP").onclick = () => { pulse(B); act("pulse"); };
    bx.querySelectorAll("[data-clk]").forEach((b) => (b.onclick = () => { lg.clk = b.dataset.clk; act("clock", lg.clk); }));
    const SEGP = { a: "12,6 48,6 44,12 16,12", b: "50,8 50,42 44,38 44,14", c: "50,48 50,82 44,76 44,52", d: "12,84 48,84 44,78 16,78", e: "10,48 10,82 16,76 16,52", f: "10,8 10,42 16,38 16,14", g: "12,45 18,41 42,41 48,45 42,49 18,49" };
    o.drawLogic = () => {
      const s = state(B);
      $("#lgLed").classList.toggle("on", lg.on); $("#lgOn").classList.toggle("on", lg.on);
      bx.querySelectorAll("[data-sw]").forEach((b) => { const v = lg.sw[+b.dataset.sw - 1]; b.querySelector("b").textContent = v; b.classList.toggle("on", !!v); });
      bx.querySelectorAll("[data-clk]").forEach((b) => b.classList.toggle("on", b.dataset.clk === lg.clk));
      s.led.forEach((v, i) => $("#lgL" + (i + 1)).classList.toggle("on", !!v));
      $("#lgSeg").innerHTML = `<rect width="60" height="90" rx="4" fill="#160606"/>` + Object.entries(SEGP).map(([k, pts]) => `<polygon points="${pts}" fill="${s.segs.includes(k) ? "#ff3b2f" : "#3a1512"}"/>`).join("");
    };
  }
  if (INST.includes("la")) {
    const la = ui.la, bx = el("div", "inst labox");
    bx.innerHTML = `<div class="inst-brand"><b>WQ-LA8</b><span>逻辑分析仪 · 8 通道 · 1 GSa/s</span></div>
      <div class="la-body"><canvas width="640" height="300"></canvas>
      <div class="la-ctl"><div class="krow"><span>时基</span><button data-l="t-">◀</button><b id="laT"></b><button data-l="t+">▶</button></div>
        <div class="krow"><span>触发</span><button data-l="src" id="laSrc"></button><button data-l="edge" id="laEdge"></button><button data-l="run" id="laRun"></button><button data-l="single" id="laSgl">单次</button></div>
        <div class="krow"><button data-l="cur" id="laCur">光标</button><button data-l="csel" id="laCsel">X1</button><button data-l="c--">◀◀</button><button data-l="c-">◀</button><button data-l="c+">▶</button><button data-l="c++">▶▶</button></div>
        <div id="laRd" class="dim"></div></div></div>`;
    shelf.appendChild(bx);
    const cv = bx.querySelector("canvas"), g = cv.getContext("2d");
    bx.querySelectorAll("[data-l]").forEach((b) => (b.onclick = () => {
      const a = b.dataset.l, i = LA_TDIVS.indexOf(la.tdiv);
      if (a === "t-") la.tdiv = LA_TDIVS[Math.max(0, i - 1)]; if (a === "t+") la.tdiv = LA_TDIVS[Math.min(LA_TDIVS.length - 1, i + 1)];
      if (a === "src") la.src = (la.src + 1) % 8; if (a === "edge") la.edge = la.edge === "rise" ? "fall" : "rise";
      if (a === "run") { la.run = !la.run; la.single = null; } if (a === "single") { la.single = "armed"; la.run = true; }
      if (a === "cur") la.cur = la.cur ? null : { x1: 4, x2: 6, k: "x1" }; if (a === "csel" && la.cur) la.cur.k = la.cur.k === "x1" ? "x2" : "x1";
      const d = { "c--": -0.5, "c-": -0.02, "c+": 0.02, "c++": 0.5 }[a]; if (d && la.cur) la.cur[la.cur.k] = Math.max(0, Math.min(10, +(la.cur[la.cur.k] + d).toFixed(3)));
      act("la", a);
    }));
    o.drawLA = () => {
      if (la.run) { const c = capture(B, la); if (!(la.single === "armed" && !c.trig)) { la.cap = c; if (la.single === "armed") { la.single = "done"; la.run = false; } } }
      const cap = la.cap, Wc = cv.width, Hc = cv.height, rh = Hc / 8;
      g.fillStyle = "#0b0f14"; g.fillRect(0, 0, Wc, Hc);
      g.strokeStyle = "rgba(140,160,180,.25)"; for (let i = 0; i <= 10; i++) { g.beginPath(); g.moveTo(40 + i * (Wc - 40) / 10 + .5, 0); g.lineTo(40 + i * (Wc - 40) / 10 + .5, Hc); g.stroke(); }
      g.font = "11px monospace";
      g.strokeStyle = "rgba(140,160,180,.18)"; for (let k = 1; k < 8; k++) { g.beginPath(); g.moveTo(0, k * rh + .5); g.lineTo(Wc, k * rh + .5); g.stroke(); }
      for (let k = 0; k < 8; k++) {
        g.fillStyle = W.EXTRA_LEADS["la" + k]; g.fillText("D" + k, 6, k * rh + rh * 0.6);
        const r = cap && cap.rows[k]; if (!r) continue;
        g.strokeStyle = W.EXTRA_LEADS["la" + k]; g.lineWidth = 1.5; g.beginPath();
        const X = (t) => 40 + (t - cap.t0) / cap.span * (Wc - 40), Y = (v) => k * rh + (v ? rh * 0.28 : rh * 0.72);
        g.moveTo(X(cap.t0), Y(r[0][1]));
        for (let i = 1; i < r.length; i++) { g.lineTo(X(r[i][0]), Y(r[i - 1][1])); g.lineTo(X(r[i][0]), Y(r[i][1])); }
        g.lineTo(X(cap.t0 + cap.span), Y(r[r.length - 1][1])); g.stroke();
      }
      if (la.cur && cap) { g.setLineDash([4, 4]); for (const k of ["x1", "x2"]) { const x = 40 + la.cur[k] / 10 * (Wc - 40); g.strokeStyle = la.cur.k === k ? "#fff" : "#999"; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, Hc); g.stroke(); } g.setLineDash([]); }
      const fT = (t) => (t >= 1e-3 ? +(t * 1e3).toPrecision(4) + " ms" : t >= 1e-6 ? +(t * 1e6).toPrecision(4) + " µs" : +(t * 1e9).toPrecision(4) + " ns");
      bx.querySelector("#laT").textContent = fT(la.tdiv) + "/div"; bx.querySelector("#laSrc").textContent = "源 D" + la.src; bx.querySelector("#laEdge").textContent = la.edge === "rise" ? "↑" : "↓";
      bx.querySelector("#laRun").textContent = la.run ? "RUN" : "STOP"; bx.querySelector("#laSgl").classList.toggle("on", !!la.single);
      ui.laRead = la.cur && cap ? cursors(cap, la.cur.x1, la.cur.x2) : null;
      bx.querySelector("#laRd").textContent = (cap && cap.trig ? "已触发" : "未触发") + (ui.laRead ? `　ΔT = ${fT(ui.laRead.dt)}　1/ΔT = ${ui.laRead.dt ? (1 / ui.laRead.dt >= 1e3 ? (1 / ui.laRead.dt / 1e3).toPrecision(4) + " kHz" : (1 / ui.laRead.dt).toPrecision(4) + " Hz") : "—"}` : "");
    };
  }
  return o;
}
const PLUGIN = {
  mount(o) { this.o = mount(o); },
  frame(dt) { const o = this.o; if (!o) return; if (o.B.parts.some((p) => W.PARTS[p.type].kind === "IC") || L(o.B).on) step(o.B, dt); if (o.drawLogic) o.drawLogic(); if (o.drawLA) o.drawLA(); },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQLOGIC = { CHIPS, SEG48, DIGIT, TD, step, settle, pulse, state, truthTable, sequence, capture, cursors, pulses, L, LA_TDIVS, PLUGIN };
if (typeof module !== "undefined" && module.exports) module.exports = root.WQLOGIC;
})(typeof window !== "undefined" ? window : globalThis);
