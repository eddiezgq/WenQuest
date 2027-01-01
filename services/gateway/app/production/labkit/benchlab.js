// WenQuest electronics bench — the lab layer shared by E1 / E2 (第 214 轮).
//
// A scenario (labs/vlab/E1|E2/machine_labs.yaml) says which parts and instruments are on the bench, the circuit variants
// the guide asks for as schematics, the record table (what the student reads off which instrument, under which condition),
// the results to work out, and the tasks. This file:
//   · matches what is on the breadboard against a schematic (part roles, pin by pin, nets one-to-one — a short or a missing
//     link fails the match), so "connect it as in the diagram" is checked on the real topology, not on hole names;
//   · keeps the record table: pressing 记录 snapshots every instrument as its screen shows it at that moment; the student
//     types what they read, which is checked against that snapshot within the instrument's resolution;
//   · checks results against the lab's truth (labkit/benchlabs.js: theory with this student's real part values, or the
//     student's own recorded rows) and writes the report.
//
//   schematic: { nets: { gnd: "@E", vcc: "@ps1p", ... }, parts: { R1: [R10k, vcc, b], Q1: [Q9013, {E: e, B: b, C: c}] } }
//     "@E" = earth; "@term" = the net a lead's clip is on ("@ps1n|@ps2p": both clips on that one net)
(function (root) {
"use strict";
const W = root.WQBENCH;
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };

// ---------------------------------------------------------------- schematic matching
function pinIndex(type, key) {
  type = type.split("|")[0];
  const T = W.PARTS[type];
  if (T.kind === "Q" || T.kind === "REG") { const i = T.pinout.indexOf(key); if (i < 0) throw new Error(`${type} 没有 ${key} 脚`); return i; }
  return +key - 1;                                    // op-amp / pot: pin numbers from 1; 2-pin parts: 1 = a, 2 = b
}
// orientations a role may take: list of [pinIndex, schNet]
function roleOptions(type, spec) {
  type = type.split("|")[0];
  const T = W.PARTS[type];
  if (Array.isArray(spec)) {                          // 2-pin [n1, n2]
    const [n1, n2] = spec, polar = T.polar || T.kind === "D";
    return polar ? [[[0, n1], [1, n2]]] : [[[0, n1], [1, n2]], [[0, n2], [1, n1]]];
  }
  const base = Object.entries(spec).map(([k, n]) => [pinIndex(type, k), n]);
  if (T.kind === "POT" && (spec["1"] !== undefined || spec["3"] !== undefined)) {   // the ends of a pot are alike (a rheostat uses either end)
    return [base, Object.entries(spec).map(([k, n]) => [pinIndex(type, k === "1" ? "3" : k === "3" ? "1" : k), n])];
  }
  return [base];
}
function match(B, sch) {
  const net = B.nets();
  const fixed = {};
  for (const [n, spec] of Object.entries(sch.nets || {})) {
    if (typeof spec !== "string" || !spec.startsWith("@")) continue;
    const alts = spec.split("|").map((x) => x.replace(/^@/, ""));
    let phys = null;
    for (const a of alts) {
      const p = a === "E" ? "E" : B.clips[a] ? net(B.clips[a]) : undefined;
      if (p === undefined) return { ok: false, why: `${W.TERMS[a] || a} 还没接` };
      if (phys !== null && p !== phys) return { ok: false, why: `${alts.map((x) => W.TERMS[x] || x).join("、")} 应该接在同一点` };
      phys = p;
    }
    fixed[n] = phys;
  }
  // instrument roles: "@VM" / "@AM": the meter across two nets (voltage on the V Ω jack, current on the mA jack);
  // "@CH1" / "@CH2": a probe tip on a net with its ground clip on earth; "@GEN": the generator's output on a net
  for (const [r, [type, ...nn]] of Object.entries(sch.parts).filter(([, v]) => String(v[0]).startsWith("@"))) {
    const c = B.clips, bindI = (sn, phys) => {
      if (fixed[sn] !== undefined && fixed[sn] !== phys) return false;
      fixed[sn] = phys; return true;
    };
    if (type === "@VM" || type === "@AM") {
      if (!c.dmmV || !c.dmmCom) return { ok: false, why: "万用表两支表笔都要接上" };
      if (type === "@AM" && B.dmm.jack !== "mA") return { ok: false, why: "测电流：红表笔要插在 mA 孔，表串进电路" };
      if (type === "@VM" && B.dmm.jack !== "V") return { ok: false, why: "测电压：红表笔要插在 V Ω 孔" };
      const a = net(c.dmmV), b = net(c.dmmCom), [n1, n2] = nn;
      const f1 = fixed[n1], f2 = fixed[n2];
      const fwd = (f1 === undefined || f1 === a) && (f2 === undefined || f2 === b);
      if (fwd) { bindI(n1, a); bindI(n2, b); } else if ((f1 === undefined || f1 === b) && (f2 === undefined || f2 === a)) { bindI(n1, b); bindI(n2, a); }
      else return { ok: false, why: type === "@AM" ? "电流表没有串在要测的支路里" : "表笔没有接在要测的两点上" };
    } else if (type === "@CH1" || type === "@CH2") {
      const k = type === "@CH1" ? "ch1" : "ch2";
      if (!c[k]) return { ok: false, why: `${k.toUpperCase()} 探头还没接` };
      if (!c[k + "g"] || net(c[k + "g"]) !== "E") return { ok: false, why: `${k.toUpperCase()} 的地夹要夹在电路的地上` };
      if (!bindI(nn[0], net(c[k]))) return { ok: false, why: `${k.toUpperCase()} 探头没夹在要测的点上` };
    } else if (type === "@GEN") {
      if (!c.genOut) return { ok: false, why: "信号源还没接" };
      if (!bindI(nn[0], net(c.genOut))) return { ok: false, why: "信号源输出没接在电路的输入端" };
    }
  }
  const roles = Object.entries(sch.parts).filter(([, v]) => !String(v[0]).startsWith("@")).map(([r, [type, ...rest]]) => {
    const spec = rest.length === 1 && typeof rest[0] === "object" ? rest[0] : rest;      // [type, n1, n2] or [type, {pin: net}]
    return { r, type, opts: roleOptions(type, spec), listed: new Set(roleOptions(type, spec)[0].map(([i]) => i)) };
  });
  const avail = B.parts.filter((p) => !p.dmg);
  const is = (p, ro) => ro.type.split("|").includes(p.type);
  for (const ro of roles) {
    if (!avail.some((p) => is(p, ro))) {
      const t0 = ro.type.split("|")[0], dmg = B.parts.find((p) => is(p, ro) && p.dmg);
      return { ok: false, why: dmg ? `${W.PARTS[dmg.type].label} 坏了，换一个新的` : `还没插 ${ro.r}（${ro.type.split("|").map((t) => W.PARTS[t].label).join(" 或 ")}）`, t0 };
    }
  }
  roles.sort((a, b) => avail.filter((p) => is(p, a)).length - avail.filter((p) => is(p, b)).length);
  const s2p = { ...fixed }, p2s = {};
  for (const [s, p] of Object.entries(fixed)) { if (p2s[p] !== undefined && p2s[p] !== s) return { ok: false, why: `${s} 和 ${p2s[p]} 被接到了一起（短路）` }; p2s[p] = s; }
  const used = new Set();
  let best = 0;
  function bind(pairs, trail) {
    for (const [s, p] of pairs) {
      if (s2p[s] !== undefined && s2p[s] !== p) return false;
      if (p2s[p] !== undefined && p2s[p] !== s) return false;
      if (s2p[s] === undefined) { s2p[s] = p; p2s[p] = s; trail.push([s, p]); }
    }
    return true;
  }
  const unbind = (trail) => { for (const [s, p] of trail) { delete s2p[s]; delete p2s[p]; } };
  function go(k) {
    best = Math.max(best, k);
    if (k === roles.length) return true;
    const ro = roles[k];
    for (const p of avail) {
      if (!is(p, ro) || used.has(p.id)) continue;
      const pins = p.pins || [p.a, p.b];
      for (const o of ro.opts) {
        const trail = [];
        if (bind(o.map(([i, s]) => [s, net(pins[i])]), trail)) {
          used.add(p.id); ro.part = p; ro.listed = new Set(o.map(([i]) => i));     // the pins this orientation uses
          if (go(k + 1)) return true;
          used.delete(p.id);
        }
        unbind(trail);
      }
    }
    return false;
  }
  if (!go(0)) return { ok: false, why: `接线和原理图对不上（${roles[Math.min(best, roles.length - 1)].r} 附近），对照图逐个检查每只脚接到哪` };
  // nothing else may hang on the circuit's nets: unlisted pins of the matched parts, and parts not in the schematic
  const mapped = new Set(Object.values(s2p).filter((p) => p !== null));
  for (const ro of roles) {
    const pins = ro.part.pins || [ro.part.a, ro.part.b];
    for (let i = 0; i < pins.length; i++) if (!ro.listed.has(i) && mapped.has(net(pins[i]))) return { ok: false, why: `${ro.r} 的第 ${i + 1} 脚不该接在电路上` };
  }
  for (const p of B.parts) {
    if (used.has(p.id)) continue;
    if ((p.pins || [p.a, p.b]).some((h) => mapped.has(net(h)))) return { ok: false, why: `多出来的 ${W.PARTS[p.type].label} 接在电路里${p.dmg ? "（还是坏的）" : ""}` };
  }
  return { ok: true, map: { ...s2p }, parts: Object.fromEntries(roles.map((ro) => [ro.r, ro.part])) };
}
// a hole on the physical net a schematic net was matched to (for reading node voltages)
function holeOn(B, physNet) {
  const net = B.nets();
  for (const p of B.parts) for (const h of p.pins || [p.a, p.b]) if (net(h) === physNet) return h;
  for (const h of Object.values(B.clips)) if (net(h) === physNet) return h;
  return null;
}

// ---------------------------------------------------------------- instrument snapshot and reading tolerances
function snapshot(B, ui, S) {
  if (B.snap) return Object.assign({ t: Date.now(), match: {} }, B.snap(ui));          // 第 215 轮: a bench with its own instruments
  const s = B.scope, a = s.last, sn = { t: Date.now(), gen: { on: B.gen.on, f: B.gen.freq, vpp: B.gen.vpp, wave: B.gen.wave, offset: B.gen.offset },
    ps: { on: B.ps.on, 1: { ...B.ps.read[1], set: { ...B.ps.ch[1] } }, 2: { ...B.ps.read[2], set: { ...B.ps.ch[2] } } }, dmm: null, tdiv: s.tdiv, match: {} };
  const r = ui.dmmRead || B.dmm.read();
  sn.dmm = { mode: B.dmm.mode, text: r.text, value: r.value, acc: r.acc, res: r.res, over: r.over, warn: r.warn, unit: r.unit };
  for (const c of [1, 2]) {
    sn["ch" + c] = a && a.ch[c].connected ? { ...s.measure(c), vdiv: s.ch[c].vdiv, tol: (v) => s.tolerance(c, v), trig: a.trig } : null;
    if (sn["ch" + c] && ui.fft) { const m = sn["ch" + c], th = s.thd(c, B.gen.on ? B.gen.freq : m.freq); sn["ch" + c].thd = th ? th.thd * 100 : null; }
  }
  sn.ps1i = Math.abs(B.ps.read[1].i); sn.ps2i = Math.abs(B.ps.read[2].i);
  sn.ph = a && a.trig ? s.phase() : null;
  sn.cur = ui.cur ? { ...s.cursors(ui.cur.src || 2, ui.cur.x1, ui.cur.x2, ui.cur.y1, ui.cur.y2), src: ui.cur.src || 2 } : null;
  for (const [k, v] of Object.entries(S.variants || {})) sn.match[k] = match(B, v).ok;
  if (root.WQLOGIC && B.lg) sn.lg = root.WQLOGIC.state(B);                          // 第 215 轮: the logic trainer and analyzer
  sn.la = ui.laRead ? { dt: ui.laRead.dt } : null;
  return sn;
}
const UNIT = { "%": 1, ns: 1e-9, W: 1, V: 1, mV: 1e-3, A: 1, mA: 1e-3, "µA": 1e-6, "µV": 1e-6, "Ω": 1, "kΩ": 1e3, Hz: 1, kHz: 1e3, s: 1, ms: 1e-3, "µs": 1e-6, "°": 1, "": 1 };
// what the student should have read for column `col` in snapshot `sn`, in SI units, with the tolerance
function truthOf(col, sn, B) {
  if (sn.inst) { const r = sn.inst[col.src]; return r && r.v != null ? r : null; }
  const [inst, q] = col.src.split(".");
  if (inst === "dmm") {
    const d = sn.dmm; if (d.value == null || d.over || d.warn) return null;
    return { v: d.value, tol: (d.acc || 0) + 1.5 * (d.res || 0) + 1e-12, how: "按表的精度" };
  }
  if (inst === "ch1" || inst === "ch2") {
    const m = sn[inst]; if (!m) return null;
    if (q === "vpp") return { v: m.vpp, tol: m.tol(m.vpp), divs: m.divs, how: "按示波器分辨力" };
    if (q === "mean") return { v: m.mean, tol: m.tol(Math.abs(m.mean)) + 0.02 * m.vdiv, how: "按示波器分辨力" };
    if (q === "freq") return m.freq ? { v: m.freq, tol: m.freq * 0.02 } : null;
    if (q === "acrms") return { v: m.acrms, tol: m.tol(m.acrms) };
    if (q === "thd") return m.thd == null ? null : { v: m.thd, tol: 0.05 * m.thd + 0.05, how: "FFT 屏上的 THD" };
  }
  if (inst === "ph") return sn.ph == null ? null : { v: sn.ph, tol: 3 };
  if (inst === "cur") { const c = sn.cur; if (!c) return null; const v = q === "dt" ? c.dt : q === "f" ? c.f : c.dv; return v == null ? null : { v, tol: Math.abs(v) * 0.01 + 1e-12 }; }
  if (inst === "ps1" || inst === "ps2") { const p = sn.ps[inst[2]]; return { v: q === "i" ? Math.abs(p.i) : p.v, tol: q === "i" ? 0.0015 : 0.015 }; }
  if (inst === "gen") return { v: q === "vpp" ? sn.gen.vpp : sn.gen.f, tol: 1e-9 + (q === "vpp" ? 0 : sn.gen.f * 1e-6) };
  if (inst === "lg") { const g = sn.lg; if (!g) return null; if (q === "seg") return g.digit == null ? null : { v: g.digit, tol: 0.01, how: "数码管显示" }; const m = /^led(\d)$/.exec(q); return m ? { v: g.led[+m[1] - 1], tol: 0.01, how: "LED 亮 = 1" } : null; }
  if (inst === "la") return sn.la ? { v: sn.la.dt, tol: sn.la.dt * 0.005 + 1e-12, how: "光标读数" } : null;
  void B; return null;
}

// ---------------------------------------------------------------- the panel
function mount(o) {
  const { B, S, ui, act, msg } = o, LAB = (root.WQBENCHLABS || {})[S.id] || {};
  const R = S.record, rows = [], res = { checked: null, report: null };
  const box = el("div", "bn-gen");
  const conds = R.conds || [{ k: "-", label: "—" }];
  box.innerHTML = `<h4>${R.title}</h4>
    <div class="krow"><label>条件 <select id="lCond">${conds.map((c) => `<option value="${c.k}">${c.label}</option>`).join("")}</select></label><button id="lRec">记录这一点</button></div>
    <div class="dim">${R.note || "按“记录”时自动记下各仪器此刻的显示；读数自己从屏幕 / 表上读、自己填，按仪器的分辨力核对。"}</div>
    <table class="dt"><thead><tr><th>#</th><th>条件</th>${(R.auto || []).map((a) => `<th>${a.label}</th>`).join("")}${R.cols.map((c) => `<th>${c.label}</th>`).join("")}<th></th></tr></thead><tbody id="lRows"></tbody></table>
    ${R.plot ? '<canvas id="lPlot" width="520" height="200"></canvas>' : ""}
    <h4>结果</h4><div class="gres">${(S.results || []).map((r) => `<label>${r.label} <input data-r="${r.k}" size="7">${r.u ? ` ± <input data-u="${r.k}" size="5" title="扩展不确定度 U（k = 2）">` : ""}${r.unit ? " " + r.unit : ""}</label>`).join("")}</div>
    <div class="krow"><button id="lChk">核对结果</button><button id="lRep">生成并保存实验报告</button></div><div id="lOut" class="dim"></div>`;
  const $ = (id) => box.querySelector("#" + id);
  const ctx = { B, S, rows, res, ui, match: (v) => match(B, typeof v === "string" ? S.variants[v] : v), holeOn: (n) => holeOn(B, n), W };
  ctx.V = (variant, n) => { const m = ctx.match(variant); if (!m.ok) return null; const h = holeOn(B, m.map[n]); return m.map[n] === "E" ? 0 : h ? B.voltsAt(h) : null; };
  ctx.part = (variant, role) => { const m = ctx.match(variant); return m.ok ? m.parts[role] : null; };
  ctx.real = (variant, role) => { const p = ctx.part(variant, role); return p ? B.real[p.type] : null; };
  ctx.okRows = (k) => rows.filter((r) => r.cond === k && r.ok);
  ctx.val = (k, col) => { const r = ctx.okRows(k); return r.length ? r[r.length - 1].vals[col] : null; };
  ctx.truth = (k) => { const r = ctx.okRows(k); return r.length ? r[r.length - 1].sn.truth : null; };
  ctx.leads = (variant, n1, n2) => {       // the meter across two nets of a matched variant
    const m = ctx.match(variant); if (!m.ok) return `电路不是这一步要求的接法：${m.why}`;
    const N = B.nets(), c = B.clips; if (!c.dmmV || !c.dmmCom) return "万用表两支表笔都要接上";
    const a = N(c.dmmV), b = N(c.dmmCom), x = m.map[n1], y = m.map[n2];
    return (a === x && b === y) || (a === y && b === x) ? null : "表笔没有接在要测的两点上";
  };
  const condOk = (c, sn) => {
    if (c.variant && !sn.match[c.variant]) return `电路不是“${c.label}”的接法（对照原理图）`;
    if (c.dmm && sn.dmm.mode !== c.dmm) return `万用表档位应在 ${c.dmm}`;
    if (c.lab && LAB.conds && LAB.conds[c.lab]) { const w = LAB.conds[c.lab](ctx, sn); if (w) return w; }
    return null;
  };
  $("lRec").onclick = () => {
    const c = conds.find((x) => x.k === $("lCond").value), sn = snapshot(B, ui, S);
    const why = condOk(c, sn);
    if (!why && LAB.truth) { try { sn.truth = LAB.truth(ctx, c.k); } catch (e) { sn.truth = null; } }   // what the circuit really did then
    const row = { cond: c.k, label: c.label, sn, vals: {}, ok: null, why: why || "" , bad: !!why };
    rows.push(row); act("record", c.k); draw();
    if (why) msg(`这一行记下了，但${why}`, true);
    const inp = box.querySelector("#lRows tr:last-child input"); if (inp) inp.focus();
  };
  function judge(r) {
    if (r.bad) { r.ok = false; return; }
    const cd = conds.find((x) => x.k === r.cond) || {};
    for (const c of R.cols.filter((c) => !cd.cols || cd.cols.includes(c.k))) {
      const v = r.vals[c.k]; if (v == null) { r.ok = null; return; }
      const t = truthOf(c, r.sn, B);
      if (!t) { r.ok = false; r.why = `那时 ${c.label} 没有有效读数（没接、超量程或没触发）`; return; }
      const unit = cd.unit || c.unit || "";
      const si = v * (UNIT[unit] ?? 1);
      if (t.divs != null && (t.divs > 8 || t.divs < 2)) { r.ok = false; r.why = t.divs > 8 ? "那时波形超出屏幕（削顶），换大一档伏/格再读" : "那时波形不到 2 格，换小一档伏/格再读"; return; }
      if (Math.abs(si - t.v) > t.tol) { r.ok = false; r.why = `${c.label} 和当时的显示不符（${t.how || "容差"} ±${fmt(t.tol / (UNIT[unit] ?? 1))} ${unit}）`; return; }
    }
    r.ok = true; r.why = "";
  }
  const fmt = (x) => (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 1 ? x.toFixed(3) : x.toPrecision(2));
  function draw() {
    const tb = $("lRows"); tb.innerHTML = "";
    rows.forEach((r, i) => {
      const autos = (R.auto || []).map((a) => `<td>${autoText(a, r.sn)}</td>`).join("");
      const tr = el("tr", r.ok === false ? "bad" : r.ok ? "ok" : "", `<td>${i + 1}</td><td>${r.label}</td>${autos}${R.cols.map((c) => { const cd = conds.find((x) => x.k === r.cond) || {}; return !cd.cols || cd.cols.includes(c.k) ? `<td><input size="6" data-c="${c.k}" value="${r.vals[c.k] ?? ""}"> ${cd.unit || c.unit || ""}</td>` : "<td class='dim'>—</td>"; }).join("")}<td>${r.ok == null ? "" : r.ok ? "✓" : "✗ " + r.why}</td>`);
      tr.querySelectorAll("input").forEach((inp) => (inp.onchange = () => { const v = parseFloat(inp.value); r.vals[inp.dataset.c] = Number.isFinite(v) ? v : null; judge(r); act("row", i); draw(); }));
      tb.appendChild(tr);
    });
    if (R.plot && LAB.plot) LAB.plot(ctx, $("lPlot"));
  }
  function autoText(a, sn) {
    if (sn.auto) return sn.auto[a.src] || "—";
    const [inst, q] = a.src.split(".");
    if (inst === "gen") return q === "f" ? (sn.gen.f >= 1e3 ? (sn.gen.f / 1e3).toPrecision(5) + " kHz" : sn.gen.f.toPrecision(4) + " Hz") : sn.gen.vpp + " Vpp";
    if (inst === "ps1" || inst === "ps2") return sn.ps[inst[2]].set.v.toFixed(2) + " V";
    if (inst === "vdiv") return sn[q] ? (sn[q].vdiv >= 1 ? sn[q].vdiv + " V" : sn[q].vdiv * 1000 + " mV") : "—";
    if (inst === "dmm") return sn.dmm.mode;
    if (inst === "lg") return sn.lg ? sn.lg.sw.slice(0, 3).join(" ") : "—";
    return "";
  }
  $("lChk").onclick = () => {
    const want = LAB.results ? LAB.results(ctx) : {};
    const out = [], ok = {};
    for (const r of S.results || []) {
      const v = parseFloat(box.querySelector(`[data-r="${r.k}"]`).value), w = want[r.k];
      if (w == null || w.v == null) { ok[r.k] = false; out.push(`${r.label} ✗（${(w && w.why) || "先把需要的数据记全"}）`); continue; }
      const tol = (w.tol != null ? w.tol : (r.tol || 0.03) * Math.abs(w.v)) + 1e-12;
      ok[r.k] = Number.isFinite(v) && Math.abs(v - w.v) <= tol;     // results are in the units the scenario shows
      let why = ok[r.k] ? "" : w.hint || "";
      if (r.u) {                                                       // 第 217 轮: the student's own uncertainty, judged against this student's instruments
        const u = parseFloat(box.querySelector(`[data-u="${r.k}"]`).value), c = uCheck(u, w.U);
        if (c !== "ok") { ok[r.k] = false; why = (why ? why + "；" : "") + U_WHY[c] + (w.uhint ? "：" + w.uhint : ""); }
      }
      out.push(`${r.label} ${ok[r.k] ? "✓" : "✗" + (why ? "（" + why + "）" : "")}`);
    }
    res.checked = { ok, all: Object.values(ok).every(Boolean), want };
    $("lOut").innerHTML = out.join(" · ") + (res.checked.all && LAB.explain ? "<br>" + LAB.explain(ctx, want) : "");
    act("check");
  };
  $("lRep").onclick = () => {
    if (!res.checked) return msg("先核对结果", true);
    const need = (R.require || []).filter((k) => !ctx.okRows(k).length);
    const dmg = B.events.filter((e) => ["burn", "bulge", "dead", "fuse", "bent", "shock", "scratch", "broken"].includes(e.kind));
    const vals = Object.fromEntries((S.results || []).map((r) => { const v = box.querySelector(`[data-r="${r.k}"]`).value, u = r.u ? box.querySelector(`[data-u="${r.k}"]`).value : ""; return [r.label, u ? `${parseFloat(v)} ± ${parseFloat(u)}` : parseFloat(v)]; }));
    res.report = { "实验": S.title, "记录行数": rows.length, "读数核对通过": rows.filter((r) => r.ok).length, ...vals,
      "缺少的测量": need.map((k) => conds.find((c) => c.k === k).label).join("、") || "无",
      "过程中的损坏": dmg.map((e) => e.text).join("；") || "无", "换保险丝": B.dmm ? B.dmm.fusesUsed : 0,
      "安全": B.events.some((e) => e.kind === "shock") ? "发生触电事故" : "无事故",
      "判定": res.checked.all && !need.length && !B.events.some((e) => e.kind === "shock") ? "合格" : "不合格", "日期": new Date().toISOString().slice(0, 10) };
    root.WQLABREC.save(S.item, { scene: S.id, task: "report", text: "实验报告", values: { ...res.report, rows: rows.map((r) => ({ cond: r.cond, vals: r.vals, ok: r.ok })) }, complete: res.report["判定"] === "合格" }).catch(() => {});
    msg(`实验报告已保存：${res.report["判定"]}${need.length ? "（还缺：" + res.report["缺少的测量"] + "）" : ""}`, res.report["判定"] !== "合格");
    act("report");
  };
  // checks the tasks can name
  const CH = new Proxy({}, { get(_, name) {
    if (typeof name !== "string") return undefined;
    const [kind, ...a] = name.split(":");
    if (kind === "match") return () => ctx.match(a[0]).ok;
    if (kind === "row") return () => a.every((k) => ctx.okRows(k).length > 0);
    if (kind === "rows") return () => ctx.okRows(a[0]).length >= +a[1];
    if (kind === "ps") return () => B.ps.on && Math.abs(B.ps.ch[+a[0]].v - +a[1]) < 0.051 && (a[2] == null || Math.abs(B.ps.ch[+a[0]].i - +a[2]) < 0.0051) && !B.ps.read[+a[0]].cc;
    if (kind === "gen") return () => B.gen.on && (!a[0] || B.gen.wave === a[0]) && (!a[1] || Math.abs(B.gen.freq / +a[1] - 1) < 0.01) && (!a[2] || Math.abs(B.gen.vpp - +a[2]) < 1e-6);
    if (kind === "results") return () => !!(res.checked && res.checked.all);
    if (kind === "report") return () => !!(res.report && res.report["判定"] === "合格");
    if (kind === "lab") return () => !!(LAB.checks && LAB.checks[a[0]] && LAB.checks[a[0]](ctx));
    return undefined;
  } });
  draw();
  return { el: box, CH, rows, res, ctx };
}

// a student's expanded uncertainty U against the reference worked out from this student's instruments: within 0.5–2×
// is the right method and size; otherwise say which way it is off (第 217 轮)
function uCheck(u, ref) {
  if (!Number.isFinite(u) || u <= 0) return "none";
  if (!(ref > 0)) return "ok";
  const r = u / ref;
  if (r >= 0.5 && r <= 2) return "ok";
  if (r > 10 || r < 0.1) return "order";
  return r > 2 ? "big" : "small";
}
const U_WHY = { none: "没填不确定度 U", big: "不确定度估大了", small: "不确定度估小了（漏了某项）", order: "不确定度数量级不对" };
root.WQBENCHGEN = { match, holeOn, snapshot, truthOf, mount, UNIT, uCheck };
if (typeof module !== "undefined" && module.exports) module.exports = root.WQBENCHGEN;
})(typeof window !== "undefined" ? window : globalThis);
