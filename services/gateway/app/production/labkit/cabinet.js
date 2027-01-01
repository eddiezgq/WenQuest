// WenQuest electrical control cabinet (第 215 轮，J5-5): relay–contactor control of a three-phase induction motor that
// drives a lead-screw worktable. The student wires terminal to terminal — main circuit (QF → FU1 → KM1 / KM2 → FR → M)
// and control circuit (FU2 → FR 95-96 → SB1 → SB2 / SB3 → KM coils → N) — checks it dead with the multimeter's
// resistance range, switches QF on and presses the buttons.
//
// Simulation, in 5 ms logic steps on the wall clock:
//  · conduction is a union of wires and closed contacts (breaker, fuses, contactor main / auxiliary contacts, thermal
//    relay, push buttons, limit switches); each connected set of terminals carries the supply it touches
//    (L1, L2, L3 or N). Two different supplies in one set is a short circuit: the fuse whose removal clears it blows
//    (both FU1 poles in a phase-to-phase short), else the breaker trips.
//  · a coil is energised when its two ends sit on different supplies: 220 V (phase–neutral) is its rating; 380 V
//    (phase–phase) overheats and burns it in about 3 s. Pull-in 20 ms, drop-out 15 ms; contact bounce is not modelled.
//  · the motor turns forward when U, V, W carry L1, L2, L3 in that cyclic order, in reverse when two are swapped; two
//    phases only (a blown fuse) it hums and does not start. The worktable runs 40 mm/s at full speed; SQ1 (left) and
//    SQ2 (right) are struck 10 mm before the hard stops. Against a hard stop, jammed by the student, or single-phased,
//    the motor draws locked-rotor current and the thermal relay trips (inverse time, about 5 s at 5.5 × setting).
// All component values are example values (示例值).
//
//   const C = WQCABINET.make(B, mods)   C.wire(a, b), C.press(id, down), C.step(dt), C.ohm(a, b), C.read()
(function (root) {
"use strict";
const K = {
  VPH: 220, COIL_R: 480, WIND_R: 8.2, PULL: 0.020, DROP: 0.015, COIL_BURN: 3.0,
  IN: 2.0, I0: 1.05, ILR: 12.0, FR_SET: 2.2, FR_TAU: 143, FR_COOL: 60,
  SPEED: 40, XMAX: 400, SQ: 10, TAU_M: 0.25, DT: 0.005,
};
const PH = ["L1", "L2", "L3"];
const TYPES = {
  supply: { label: "三相四线电源 380 / 220 V", terms: ["L1", "L2", "L3", "N", "PE"], w: 190 },
  qf: { label: "断路器 QF", terms: ["1", "3", "5", "2", "4", "6"], w: 150 },
  fu3: { label: "主电路熔断器 FU1", terms: ["1", "3", "5", "2", "4", "6"], w: 150 },
  fu1: { label: "控制熔断器 FU2", terms: ["1", "2"], w: 110 },
  km: { label: "接触器", terms: ["1", "3", "5", "2", "4", "6", "A1", "A2", "13", "14", "21", "22"], w: 250 },
  fr: { label: "热继电器 FR", terms: ["1", "3", "5", "2", "4", "6", "95", "96"], w: 200 },
  stop: { label: "停止按钮", terms: ["1", "2"], w: 100 },
  start: { label: "按钮", terms: ["1", "2", "3", "4"], w: 130 },
  sq: { label: "行程开关", terms: ["1", "2", "3", "4"], w: 130 },
  motor: { label: "三相异步电动机 + 丝杠工作台", terms: ["U", "V", "W", "PE"], w: 330 },
};
// the contact pairs of each type, and when each one conducts
function pairs(m, C) {
  const s = m.st, p = [];
  const main = [["1", "2"], ["3", "4"], ["5", "6"]];
  switch (m.type) {
    case "qf": if (s.on) p.push(...main); break;
    case "fu3": main.forEach((q, i) => { if (s.ok[i]) p.push(q); }); break;
    case "fu1": if (s.ok) p.push(["1", "2"]); break;
    case "km": if (s.closed) p.push(...main, ["13", "14"]); else p.push(["21", "22"]); break;
    case "fr": p.push(...main); if (!s.trip) p.push(["95", "96"]); break;
    case "stop": if (!s.pressed) p.push(["1", "2"]); break;
    case "start": if (s.pressed) p.push(["3", "4"]); else p.push(["1", "2"]); break;
    case "sq": if (C.sqHit(m)) p.push(["3", "4"]); else p.push(["1", "2"]); break;
    default: break;
  }
  return p.map(([a, b]) => [m.id + "." + a, m.id + "." + b, m.id + ":" + a + b]);
}

class Cabinet {
  constructor(B, mods) {
    this.B = B; this.mods = mods.map((m) => ({ ...m, st: init(m.type) })); this.wires = []; this.nextW = 1;
    this.dmm = { r: null, b: null }; this.clamp = "U"; this.t = 0; this.acc = 0;
    if (!B.events) B.events = [];
    this.flags = {}; this.log = [];
  }
  mod(id) { return this.mods.find((m) => m.id === id); }
  ofType(t) { return this.mods.filter((m) => m.type === t); }
  ev(kind, text, part) { this.B.events.push({ t: Date.now(), kind, text, part }); }
  live() { return this.ofType("qf").some((q) => q.st.on); }
  wire(a, b) {
    for (const t of [a, b]) { const [m, k] = t.split("."); if (!this.mod(m) || !TYPES[this.mod(m).type].terms.includes(k)) throw new Error(`没有接线端 ${t}`); }
    if (a === b) throw new Error("同一个接线端");
    if (this.live()) this.ev("warn", "带电接线！先分断 QF 再改线");
    const w = { id: "w" + this.nextW++, a, b }; this.wires.push(w); return w;
  }
  unwire(id) { if (this.live()) this.ev("warn", "带电拆线！先分断 QF"); this.wires = this.wires.filter((w) => w.id !== id); }
  wnet() { const par = {}, find = (x) => { if (par[x] === undefined) par[x] = x; while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (const w of this.wires) { const a = find(w.a), b = find(w.b); if (a !== b) par[b] = a; } return find; }
  sqHit(m) { const mo = this.ofType("motor")[0]; if (!mo) return false; const x = mo.st.x; return m.end === "L" ? x <= K.SQ : x >= K.XMAX - K.SQ; }
  // ---------------------------------------------------------------- conduction: wires + closed contacts
  nets(skip) {
    const par = {}, find = (x) => { if (par[x] === undefined) par[x] = x; while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[b] = a; };
    for (const w of this.wires) uni(w.a, w.b);
    for (const m of this.mods) for (const [a, b, key] of pairs(m, this)) if (key !== skip) uni(a, b);
    return find;
  }
  // which supply each net carries; a set with more than one is a short circuit
  supplies(find) {
    const map = new Map();
    for (const s of this.ofType("supply")) for (const k of [...PH, "N"]) {
      const r = find(s.id + "." + k); if (!map.has(r)) map.set(r, new Set()); map.get(r).add(k);
    }
    return (t) => map.get(find(t)) || new Set();
  }
  shortIn(skip) {
    const find = this.nets(skip), sup = this.supplies(find);
    for (const s of this.ofType("supply")) for (const k of [...PH, "N"]) { const x = sup(s.id + "." + k); if (x.size > 1) return [...x]; }
    return null;
  }
  // ---------------------------------------------------------------- one logic step
  tick(dt) {
    // 1) short circuits: blow the fuse that clears it, else trip the breaker
    const sh = this.shortIn();
    if (sh) {
      const cand = [];
      for (const m of this.mods) if (m.type === "fu3" || m.type === "fu1") for (const [, , key] of pairs(m, this)) if (!this.shortIn(key)) cand.push([m, key]);
      if (cand.length) {
        for (const [m, key] of cand) { const i = m.type === "fu3" ? ["12", "34", "56"].indexOf(key.split(":")[1]) : 0; if (m.type === "fu3") m.st.ok[i] = false; else m.st.ok = false; }
        const names = cand.map(([m, key]) => `${m.name || m.id}${m.type === "fu3" ? "（" + { "12": "L1", "34": "L2", "56": "L3" }[key.split(":")[1]] + " 相）" : ""}`).join("、");
        this.ev("fuse", `短路（${sh.join("—")}）！${names} 熔断${sh.filter((x) => PH.includes(x)).length >= 2 ? "：两个接触器同时吸合、相间短路——控制电路里缺互锁" : ""}。分断 QF，换熔体再试`);
      } else { for (const q of this.ofType("qf")) q.st.on = false; this.ev("trip", `短路（${sh.join("—")}）在熔断器之前，断路器 QF 瞬时跳闸`); }
      this.flags.short = true;
    }
    const find = this.nets(), sup = this.supplies(find), one = (t) => { const x = sup(t); return x.size === 1 ? [...x][0] : null; };
    // 2) coils
    for (const m of this.ofType("km")) {
      const s = m.st, a = one(m.id + ".A1"), b = one(m.id + ".A2");
      const u = a && b && a !== b ? (a === "N" || b === "N" ? K.VPH : K.VPH * Math.sqrt(3)) : 0;
      s.u = s.burnt ? 0 : u;
      if (u > 300 && !s.burnt) { s.heat += dt; if (s.heat >= K.COIL_BURN) { s.burnt = true; this.ev("burn", `${m.name || m.id} 线圈烧了：加了 380 V（两根相线之间），线圈额定 220 V`); } }
      const want = s.u > 150;
      if (want !== s.closed) { s.t += dt; if (s.t >= (want ? K.PULL : K.DROP)) { s.closed = want; s.t = 0; this.onKm(m); } } else s.t = 0;
    }
    // 3) motor and worktable
    const mo = this.ofType("motor")[0];
    if (mo) {
      const s = mo.st, u = one(mo.id + ".U"), v = one(mo.id + ".V"), w = one(mo.id + ".W"), ph = [u, v, w].filter((x) => PH.includes(x));
      let dir = 0, single = false;
      if (ph.length === 3 && new Set(ph).size === 3) { const i = (x) => PH.indexOf(x); dir = (i(v) - i(u) + 3) % 3 === 1 ? 1 : -1; }
      else if (new Set(ph).size === 2) single = true;
      const atStop = (dir > 0 && s.x >= K.XMAX) || (dir < 0 && s.x <= 0);
      const locked = dir !== 0 && (s.jam || atStop);
      s.dir = dir; s.single = single;
      const target = locked ? 0 : dir;
      s.n += (target - s.n) * Math.min(1, dt / K.TAU_M);
      s.x = Math.max(0, Math.min(K.XMAX, s.x + s.n * K.SPEED * dt));
      const slip = dir ? Math.min(1, Math.abs(dir - s.n)) : 0;
      s.i = single ? K.ILR * 0.87 : dir ? (locked ? K.ILR : K.I0 + (K.ILR - K.I0) * Math.max(0, slip - 0.05) / 0.95) : 0;
      if (dir && !locked) { if (dir > 0) s.ranF = true; else s.ranR = true; }
      // the thermal relay on the motor current
      const fr = this.ofType("fr")[0];
      if (fr) {
        const f = fr.st, r = s.i / K.FR_SET;
        if (r > 1.05) f.heat += (r * r - 1) * dt / K.FR_TAU; else f.heat = Math.max(0, f.heat - dt / K.FR_COOL);
        if (locked || single) { f.lockT = (f.lockT || 0) + dt; } else if (!s.i) f.lockT = 0;
        if (!f.trip && f.heat >= 1) { f.trip = true; f.tripT = f.lockT || null; this.ev("fr", `热继电器 FR 动作：电动机电流 ${s.i.toFixed(1)} A（整定 ${K.FR_SET} A）${f.tripT ? "，堵转 " + f.tripT.toFixed(1) + " s 后" : ""}，95-96 断开、接触器释放。等它冷却，按复位`); this.flags.frTrip = f.tripT; }
      }
      // travel between the limit switches: from leaving one to reaching the other
      const onL = s.x <= K.SQ, onR = s.x >= K.XMAX - K.SQ;
      if (s.wasL && !onL) s.leftL = this.t;
      if (s.wasR && !onR) s.leftR = this.t;
      if (onR && !s.wasR && s.leftL != null) { s.travel = this.t - s.leftL; s.leftL = null; this.flags.travel = s.travel; }
      if (onL && !s.wasL && s.leftR != null) { s.travel = this.t - s.leftR; s.leftR = null; this.flags.travel = s.travel; }
      s.wasL = onL; s.wasR = onR;
      if (s.dir && s.lastDir && s.dir !== s.lastDir && (onL || onR) && this.ofType("sq").some((q) => this.sqHit(q))) { this.flags.autoRev = (this.flags.autoRev || 0) + 1; }
      if (s.dir) s.lastDir = s.dir;
    }
    this.t += dt;
  }
  onKm(m) {
    const other = this.ofType("km").find((k) => k !== m);
    const btn = this.ofType("start").filter((b) => b.st.pressed).map((b) => b.id);
    this.log.push({ t: this.t, km: m.id, closed: m.st.closed, pressed: btn, other: other && other.st.closed });
  }
  press(id, down) {
    const m = this.mod(id); if (!m) throw new Error("没有按钮 " + id);
    const was = m.st.pressed; m.st.pressed = !!down;
    if (down && !was) this.pressLog = { id, t: this.t, km: Object.fromEntries(this.ofType("km").map((k) => [k.id, k.st.closed])) };
    if (!down && was) this.releaseAt = { id, t: this.t };
  }
  step(dt) {
    this.acc += dt;
    while (this.acc >= K.DT) { this.acc -= K.DT; this.tick(K.DT); this.watch(); }
  }
  // what the student has demonstrated: jog, self-holding, interlock refusing, direct reversal, automatic reversal
  watch() {
    const km = this.ofType("km"), k1 = km.find((k) => k.id === "KM1"), k2 = km.find((k) => k.id === "KM2"), mo = this.ofType("motor")[0];
    if (!k1 || !k2 || !mo) return;
    const f = this.flags, s = mo.st;
    const r = this.releaseAt, pl = this.pressLog;
    if (r && pl && pl.id === r.id && r.t - pl.t > 0.3) {
      const since = this.t - r.t, kk = r.id === "SB2" ? k1 : r.id === "SB3" ? k2 : null;
      if (kk && since > 0.1 && !r.jogSeen) {
        r.jogSeen = true;
        const ranWhileHeld = this.log.some((e) => e.km === kk.id && e.closed && e.t >= pl.t && e.t <= r.t);
        if (ranWhileHeld && !kk.st.closed) f.jog = true;                          // ran while held, dropped on release: jog
      }
      if (kk && since > 0.5 && !r.holdSeen) { r.holdSeen = true; if (kk.st.closed && s.dir) f.hold = true; }          // still running after release: self-holding
    }
    if (this.pressLog && this.pressLog.id === "SB3" && this.pressLog.km.KM1) {
      const dtp = this.t - this.pressLog.t;
      if (dtp > 0.15 && !this.pressLog.seen) {
        this.pressLog.seen = true;
        if (k1.st.closed && !k2.st.closed && s.dir > 0) f.ilock = true;           // KM1's NC contact keeps KM2 out: stop first
        if (!k1.st.closed && k2.st.closed && s.dir < 0) f.direct = true;          // the button's NC contact drops KM1 first: straight to reverse
      }
    }
    if (f.hold && this.pressLog && this.pressLog.id === "SB1" && !k1.st.closed && !k2.st.closed) f.stopped = true;
    if (s.ranR) f.rev = true;
  }
  // ---------------------------------------------------------------- the instruments
  ohm(a, b) {                         // multimeter, resistance range, at the two probe points
    if (!a || !b) return null;
    if (this.live()) {
      const find = this.nets(), sup = this.supplies(find);
      if (sup(a).size || sup(b).size) return { live: true };
    }
    const find = this.nets();
    if (find(a) === find(b)) return { r: 0.2 };
    const links = [];
    for (const m of this.ofType("km")) if (!m.st.burnt) links.push([m.id + ".A1", m.id + ".A2", K.COIL_R]);
    for (const m of this.ofType("motor")) links.push([m.id + ".U", m.id + ".V", 2 * K.WIND_R], [m.id + ".V", m.id + ".W", 2 * K.WIND_R], [m.id + ".W", m.id + ".U", 2 * K.WIND_R]);
    let best = null;
    for (const [p, q, r] of links) if ((find(p) === find(a) && find(q) === find(b)) || (find(p) === find(b) && find(q) === find(a))) best = best == null ? r : 1 / (1 / best + 1 / r);
    return best == null ? { r: Infinity } : { r: best };
  }
  read() {
    const out = {}, d = this.ohm(this.dmm.r, this.dmm.b);
    if (d) out.r = d.live ? { live: true, text: "带电！" } : d.r === Infinity ? { v: Infinity, text: "OL" } : { v: d.r, text: d.r < 10 ? d.r.toFixed(1) + " Ω" : d.r.toFixed(0) + " Ω", res: d.r < 10 ? 0.1 : 1 };
    const mo = this.ofType("motor")[0];
    if (mo) { const i = mo.st.i; out.i = { v: i, text: i.toFixed(2) + " A", res: 0.01 }; }
    const fr = this.ofType("fr")[0];
    out.t = { v: fr && fr.st.tripT != null ? fr.st.tripT : mo && mo.st.travel != null ? mo.st.travel : null };
    return out;
  }
  replaceFuses() {
    if (this.live()) { this.ev("warn", "带电换熔体！先分断 QF"); return false; }
    for (const m of this.ofType("fu3")) m.st.ok = [true, true, true];
    for (const m of this.ofType("fu1")) m.st.ok = true;
    if (this.flags.short) this.flags.fuses = true;
    return true;
  }
}
function init(type) {
  switch (type) {
    case "qf": return { on: false };
    case "fu3": return { ok: [true, true, true] };
    case "fu1": return { ok: true };
    case "km": return { closed: false, t: 0, u: 0, heat: 0, burnt: false };
    case "fr": return { trip: false, heat: 0 };
    case "stop": case "start": return { pressed: false };
    case "motor": return { x: 200, n: 0, i: 0, dir: 0, jam: false, lastDir: 0, wasL: false, wasR: false };
    default: return {};
  }
}

// ================================================================ the page: the cabinet, its terminals and the instruments
function mount(o) {
  const { B, S, shelf, deskEl, act, ui } = o, el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const C = new Cabinet(B, S.panel); B.cab = C; o.C = C;
  const NS = "http://www.w3.org/2000/svg", sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const dm = el("div", "inst pwm"), cl = el("div", "inst pwm"), tm = el("div", "inst pwm");
  dm.innerHTML = `<div class="inst-brand"><b>WQ-M1</b><span>万用表 · 电阻档（通断）</span></div><div class="pw-lcd" id="cR">——</div><div class="krow"><button data-t="vR">红表笔</button><button data-t="vB">黑表笔</button><button data-t="vX">收回表笔</button></div>`;
  cl.innerHTML = `<div class="inst-brand"><b>WQ-CA1</b><span>钳形电流表 · 夹在电动机引线上</span></div><div class="pw-lcd" id="cI">——</div><div class="krow"><button data-c="U">夹 U</button><button data-c="V">夹 V</button><button data-c="W">夹 W</button></div>`;
  tm.innerHTML = `<div class="inst-brand"><b>WQ-T1</b><span>计时器（行程 / 堵转到 FR 动作）</span></div><div class="pw-lcd" id="cT">——</div>`;
  shelf.append(dm, cl, tm);
  const tool = { t: null, first: null, sel: null };
  const hint = el("div", "bb-hint"); hint.textContent = "点一个接线端，再点另一个，就接上一根线";
  for (const b of dm.querySelectorAll("[data-t]")) b.onclick = () => {
    const t = b.dataset.t;
    if (t === "vX") { C.dmm = { r: null, b: null }; act("probe", "off"); return draw(); }
    tool.t = t; tool.first = null; hint.textContent = `点一个接线端，把${t === "vR" ? "红" : "黑"}表笔搭上去`;
  };
  for (const b of cl.querySelectorAll("[data-c]")) b.onclick = () => { C.clamp = b.dataset.c; act("clamp", C.clamp); draw(); };
  const wrap = el("div", "pw-wrap"), bar = el("div", "pw-bar"), svg = sv("svg", { viewBox: "0 0 1000 560", class: "pw-svg" });
  wrap.append(bar, svg, hint); deskEl.appendChild(wrap);
  bar.innerHTML = `<button id="cbDel">拆掉选中的导线</button><button id="cbCancel">取消</button><button id="cbFuse">换熔体</button><button id="cbJam" class="warn">卡住工作台（堵转试验）</button>`;
  bar.querySelector("#cbDel").onclick = () => { if (tool.sel) { C.unwire(tool.sel); act("unwire", tool.sel); tool.sel = null; draw(); } };
  bar.querySelector("#cbCancel").onclick = () => { tool.t = null; tool.first = null; tool.sel = null; hint.textContent = "点一个接线端，再点另一个，就接上一根线"; draw(); };
  bar.querySelector("#cbFuse").onclick = () => { if (C.replaceFuses()) act("fuses"); draw(); };
  bar.querySelector("#cbJam").onclick = () => { const mo = C.ofType("motor")[0]; mo.st.jam = !mo.st.jam; act("jam", mo.st.jam); draw(); };
  const pos = {}, WCOL = { main: ["#1f1f1f", "#7b3f00", "#6e6e6e"], ctl: "#c0392b" };
  for (const m of C.mods) {
    const T = TYPES[m.type], w = m.w || T.w || 120, h = m.type === "motor" ? 150 : 96; m.box = { x: m.x, y: m.y, w, h };
    T.terms.forEach((k, i) => { pos[m.id + "." + k] = [m.x + (w / (T.terms.length + 1)) * (i + 1), m.y + h - 14]; });
  }
  const isMain = (t) => /\.(1|2|3|4|5|6|L1|L2|L3|U|V|W)$/.test(t) && !/^(SB|SQ)/.test(t) && !/^FU2/.test(t);
  function ctl(g, x, y, text, on, f, hold) {
    const b = sv("g", { class: "pw-btn" }); b.appendChild(sv("rect", { x, y, width: Math.max(26, text.length * 10 + 10), height: 18, rx: 4, fill: on ? "#f2c94c" : "#e3e7ea", stroke: "#7a8590" }));
    const t = sv("text", { x: x + 5, y: y + 13, "font-size": 11, fill: "#222" }); t.textContent = text; b.appendChild(t);
    if (hold) { b.addEventListener("pointerdown", (e) => { e.stopPropagation(); f(true); draw(); }); b.addEventListener("pointerup", (e) => { e.stopPropagation(); f(false); draw(); }); b.addEventListener("pointerleave", () => { f(false); draw(); }); }
    else b.addEventListener("click", (e) => { e.stopPropagation(); f(); draw(); });
    g.appendChild(b);
  }
  function draw() {
    svg.innerHTML = "";
    svg.appendChild(sv("rect", { x: 0, y: 0, width: 1000, height: 560, rx: 10, fill: "#8c939b" }));
    svg.appendChild(sv("rect", { x: 10, y: 10, width: 980, height: 540, rx: 6, fill: "#d9dcd4", stroke: "#6d747b" }));
    for (let y = 120; y < 540; y += 180) svg.appendChild(sv("rect", { x: 14, y: y - 4, width: 972, height: 8, fill: "#b9bcb4" }));       // DIN rails
    const rd = C.read();
    for (const m of C.mods) {
      const T = TYPES[m.type], { x, y, w, h } = m.box, s = m.st, g = sv("g", {});
      g.appendChild(sv("rect", { x, y, width: w, height: h, rx: 5, fill: m.type === "motor" ? "#eef0ea" : "#f4f4f0", stroke: "#8d948f" }));
      const lab = sv("text", { x: x + 8, y: y + 15, "font-size": 11.5, fill: "#223", "font-weight": 600 }); lab.textContent = m.name || T.label; g.appendChild(lab);
      if (m.type === "qf") ctl(g, x + 8, y + 24, s.on ? "合 ON" : "分 OFF", s.on, () => { s.on = !s.on; act("qf", s.on); });
      if (m.type === "fu3" || m.type === "fu1") (m.type === "fu3" ? s.ok : [s.ok]).forEach((ok, i) => { const t = sv("rect", { x: x + 12 + i * 40, y: y + 26, width: 28, height: 12, rx: 3, fill: ok ? "#e9d9a6" : "#444", stroke: "#776" }); g.appendChild(t); if (!ok) { const tx = sv("text", { x: x + 16 + i * 40, y: y + 52, "font-size": 10, fill: "#c00" }); tx.textContent = "熔断"; g.appendChild(tx); } });
      if (m.type === "km") {
        g.appendChild(sv("rect", { x: x + 10, y: y + 24, width: 60, height: 22, rx: 3, fill: s.closed ? "#f2c94c" : "#c8ccd0", stroke: "#666" }));
        const t = sv("text", { x: x + 78, y: y + 40, "font-size": 10.5, fill: s.burnt ? "#c00" : "#333" }); t.textContent = s.burnt ? "线圈烧毁" : s.closed ? "吸合" : s.u > 0 ? "线圈得电…" : "释放"; g.appendChild(t);
      }
      if (m.type === "fr") { const t = sv("text", { x: x + 8, y: y + 38, "font-size": 10.5, fill: s.trip ? "#c00" : "#333" }); t.textContent = s.trip ? "已动作（95-96 断开）" : `整定 ${K.FR_SET} A`; g.appendChild(t); if (s.trip) ctl(g, x + 130, y + 24, "复位", false, () => { if (s.heat < 0.6) { s.trip = false; act("frreset"); } else C.ev("warn", "热元件还没冷却，复位不了"); }); }
      if (m.type === "stop" || m.type === "start") {
        const col = m.type === "stop" ? "#c0392b" : m.color === "black" ? "#333" : "#1e8449";
        g.appendChild(sv("circle", { cx: x + 24, cy: y + 38, r: s.pressed ? 11 : 13, fill: col, stroke: "#222", class: "pw-btn" }));
        ctl(g, x + 44, y + 29, s.pressed ? "按住中" : "按下", s.pressed, (d) => { C.press(m.id, d); act("press", m.id, d); }, true);
      }
      if (m.type === "sq") { const hit = C.sqHit(m); const t = sv("text", { x: x + 8, y: y + 38, "font-size": 10.5, fill: hit ? "#b9770e" : "#333" }); t.textContent = hit ? "被压下" : "未压"; g.appendChild(t); }
      if (m.type === "motor") {
        const x0 = x + 20, x1 = x + w - 20, tx = x0 + (x1 - x0) * s.x / K.XMAX;
        g.appendChild(sv("rect", { x: x0, y: y + 70, width: x1 - x0, height: 6, fill: "#777" }));
        for (let k = 0; k < 24; k++) g.appendChild(sv("line", { x1: x0 + k * (x1 - x0) / 24 + ((s.x / 3) % 12), y1: y + 70, x2: x0 + k * (x1 - x0) / 24 + 6 + ((s.x / 3) % 12), y2: y + 76, stroke: "#aaa" }));
        g.appendChild(sv("rect", { x: tx - 22, y: y + 46, width: 44, height: 22, rx: 3, fill: "#5d7fa3", stroke: "#2c3e50" }));
        for (const [xx, t] of [[x0 + (x1 - x0) * K.SQ / K.XMAX, "SQ1"], [x0 + (x1 - x0) * (1 - K.SQ / K.XMAX), "SQ2"]]) { g.appendChild(sv("rect", { x: xx - 3, y: y + 40, width: 6, height: 30, fill: "#b9770e" })); const tt = sv("text", { x: xx, y: y + 36, "font-size": 9.5, "text-anchor": "middle", fill: "#333" }); tt.textContent = t; g.appendChild(tt); }
        const info = sv("text", { x: x + 8, y: y + 100, "font-size": 11, fill: "#223" });
        info.textContent = `${s.dir > 0 ? "正转 → 向右" : s.dir < 0 ? "反转 ← 向左" : s.single ? "缺相：嗡嗡响，转不起来" : "停"}  ${Math.round(Math.abs(s.n) * 1440)} r/min${s.jam ? "  · 工作台被卡住" : ""}`;
        g.appendChild(info);
      }
      for (const k of T.terms) {
        const [px, py] = pos[m.id + "." + k], tid = m.id + "." + k;
        g.appendChild(sv("rect", { x: px - 7, y: py - 7, width: 14, height: 14, rx: 2, fill: /^(L1|U)$/.test(k) ? "#d4ac0d" : /^(L2|V)$/.test(k) ? "#27ae60" : /^(L3|W)$/.test(k) ? "#c0392b" : k === "N" ? "#2a5fd0" : k === "PE" ? "#2e8b3c" : "#c9b27a", stroke: tool.first === tid ? "#ff9f1a" : "#333", "stroke-width": tool.first === tid ? 3 : 1, class: "pw-term", "data-t": tid }));
        const t = sv("text", { x: px, y: py + 19, "font-size": T.terms.length > 8 ? 8.5 : 9.5, "text-anchor": "middle", fill: "#333" }); t.textContent = k; g.appendChild(t);
      }
      svg.appendChild(g);
    }
    C.wires.forEach((wv, i) => {
      const [x1, y1] = pos[wv.a], [x2, y2] = pos[wv.b], sag = 24 + 8 * (i % 5), main = isMain(wv.a) && isMain(wv.b);
      svg.appendChild(sv("path", { d: `M${x1} ${y1} C${x1} ${y1 + sag} ${x2} ${y2 + sag} ${x2} ${y2}`, fill: "none", stroke: tool.sel === wv.id ? "#ff9f1a" : main ? WCOL.main[i % 3] : WCOL.ctl, "stroke-width": main ? 3.6 : 2.4, "stroke-linecap": "round", class: "pw-wire", "data-id": wv.id }));
    });
    for (const [k, col] of [["r", "#e02020"], ["b", "#111"]]) if (C.dmm[k]) { const [x, y] = pos[C.dmm[k]]; svg.appendChild(sv("path", { d: `M${x + 3} ${y - 6} l10 -26`, stroke: col, "stroke-width": 4, "stroke-linecap": "round" })); }
    dm.querySelector("#cR").textContent = rd.r ? rd.r.text : "——";
    const mo = C.ofType("motor")[0];
    cl.querySelector("#cI").textContent = mo ? `${C.clamp}  ${rd.i.text}` : "——";
    const fr = C.ofType("fr")[0], s = mo && mo.st;
    tm.querySelector("#cT").textContent = fr && fr.st.tripT != null ? `FR ${fr.st.tripT.toFixed(1)} s` : s && s.travel != null ? `行程 ${s.travel.toFixed(1)} s` : "——";
    ui.cabRead = rd;
  }
  svg.addEventListener("click", (e) => {
    const t = e.target.closest(".pw-term"), w = e.target.closest(".pw-wire");
    if (t) {
      const id = t.dataset.t;
      try {
        if (tool.t === "vR" || tool.t === "vB") { C.dmm[tool.t === "vR" ? "r" : "b"] = id; act("probe", tool.t, id); tool.t = null; }
        else if (!tool.first) tool.first = id;
        else { C.wire(tool.first, id); act("wire", tool.first, id); tool.first = null; }
        hint.textContent = "点一个接线端，再点另一个，就接上一根线"; hint.classList.remove("bad");
      } catch (err) { hint.textContent = err.message; hint.classList.add("bad"); tool.first = null; }
      return draw();
    }
    if (w) { tool.sel = w.dataset.id; hint.textContent = "选中了一根导线：按“拆掉选中的导线”"; draw(); }
  });
  o.draw = draw;
  B.snap = () => {
    const r = ui.cabRead || C.read(), inst = {}, auto = {};
    if (r.r && !r.r.live && r.r.v !== Infinity) inst["cab.r"] = { v: r.r.v, tol: 0.005 * r.r.v + 1.5 * r.r.res, how: "按万用表的分辨力" };
    if (r.i) inst["cab.i"] = { v: r.i.v, tol: 0.01 * r.i.v + 0.02, how: "按钳形表的分辨力" };
    if (r.t && r.t.v != null) inst["cab.t"] = { v: r.t.v, tol: 0.06, how: "按计时器的分辨力（0.1 s）" };
    auto["cab.state"] = C.ofType("km").map((k) => `${k.id} ${k.st.closed ? "吸合" : "释放"}`).join("、");
    return { inst, auto, cab: { live: C.live(), probes: { ...C.dmm }, clamp: C.clamp } };
  };
  draw();
  return o;
}
const PLUGIN = {
  mount(o) { if (!o.INST.includes("cabinet")) return; this.o = mount(o); },
  frame(dt) { const o = this.o; if (!o) return; o.C.step(dt); o.draw(); },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQCABINET = { K, TYPES, Cabinet, make: (B, mods) => new Cabinet(B, mods), PLUGIN };
if (typeof module !== "undefined" && module.exports) module.exports = root.WQCABINET;
})(typeof window !== "undefined" ? window : globalThis);
