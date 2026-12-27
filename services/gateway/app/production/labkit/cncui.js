// WenQuest example CNC operator panel (第 210 轮): the screen, the MDI keyboard, the machine operator panel and the
// handwheel of "问渠示例数控系统 WQ-0iM", driving a WQCNC.Controller (labkit/cnc.js).
//
//   const ui = WQCNCUI.mount(element, controller, { onEvent })
//   ui.screenCanvas   — the 640×480 screen (drawn at 2×); the 3D machine's pendant uses it as a texture
//
// Our own design: no FANUC artwork, colours or trademarks.
(function (root) {
"use strict";
const N = root.WQCNC;
const W = 640, H = 480, PX = 2;

const MODES = [["EDIT", "编辑", "✎"], ["MEM", "自动", "▶"], ["MDI", "MDI", "⌨"], ["REF", "回零", "⌂"], ["JOG", "手动", "✋"], ["INC", "增量", "⋯"], ["HND", "手轮", "◎"]];
const SWS = [["SBK", "单段", "▮▶"], ["BDT", "跳段", "/"], ["OPS", "选择停", "M01"], ["DRN", "空运行", "≈"], ["MLK", "机床锁", "🔒"]];
const FEED_STEPS = [0, 1, 2, 4, 6, 8, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100, 105, 110, 120, 130, 140, 150];
const RAPID_STEPS = [0, 25, 50, 100];
const SP_STEPS = [50, 60, 70, 80, 90, 100, 110, 120];

function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

function mount(host, c, opts = {}) {
  host.classList.add("wqcnc");
  host.innerHTML = "";
  const body = el("div", "cnc-body");
  host.appendChild(body);

  // ---------------- top: screen unit + MDI keyboard
  const top = el("div", "cnc-top"); body.appendChild(top);
  const scrUnit = el("div", "cnc-scrunit"); top.appendChild(scrUnit);
  scrUnit.appendChild(el("div", "cnc-brand", `<b>WQ-0iM</b><span>问渠示例数控系统</span>`));
  const bezel = el("div", "cnc-bezel"); scrUnit.appendChild(bezel);
  const cv = document.createElement("canvas"); cv.width = W * PX; cv.height = H * PX; cv.className = "cnc-lcd"; bezel.appendChild(cv);
  const g = cv.getContext("2d");
  const softRow = el("div", "cnc-soft"); scrUnit.appendChild(softRow);
  for (let i = 0; i <= 6; i++) {
    const b = el("button", "k soft" + (i === 0 || i === 6 ? " arrow" : ""), i === 0 ? "◁" : i === 6 ? "▷" : "");
    b.onclick = () => c.key("SOFT" + i);
    softRow.appendChild(b);
  }

  const kb = el("div", "cnc-mdi"); top.appendChild(kb);
  const fnRow = el("div", "kgrid fn"); kb.appendChild(fnRow);
  [["POS", "位置"], ["PROG", "程序"], ["OFS", "偏置/设定"], ["SYS", "系统"], ["MSG", "信息"], ["GRAPH", "图形"]].forEach(([k, l]) => {
    const b = el("button", "k fnk", `<i>${k === "OFS" ? "OFS/SET" : k === "MSG" ? "MESSAGE" : k === "SYS" ? "SYSTEM" : k}</i><span>${l}</span>`); b.dataset.k = k; b.onclick = () => c.key(k); fnRow.appendChild(b);
  });
  const addr = el("div", "kgrid addr"); kb.appendChild(addr);
  const keys = ["O", "N", "G", "7", "8", "9", "X", "Y", "Z", "4", "5", "6", "M", "S", "T", "1", "2", "3", "F", "H", "EOB", "-", "0", ".",
    "I", "J", "K", "R", "P", "Q", "A", "C", "D", "(", ")", "/"];
  for (const k of keys) {
    const b = el("button", "k " + (/[0-9.-]/.test(k) ? "num" : "adr") + (k === "EOB" ? " eob" : ""), k === "EOB" ? "EOB<small>;</small>" : k);
    b.onclick = () => c.key(k); addr.appendChild(b);
  }
  const edit = el("div", "kgrid edit"); kb.appendChild(edit);
  [["SHIFT", "SHIFT", ""], ["CAN", "CAN", "取消"], ["INPUT", "INPUT", "输入"], ["ALTER", "ALTER", "替换"], ["INSERT", "INSERT", "插入"], ["DELETE", "DELETE", "删除"],
    ["PGUP", "PAGE ▲", "翻页"], ["UP", "▲", ""], ["PGDN", "PAGE ▼", "翻页"], ["LEFT", "◀", ""], ["DOWN", "▼", ""], ["RIGHT", "▶", ""], ["HELP", "HELP", "帮助"], ["RESET", "RESET", "复位"]].forEach(([k, l, s]) => {
    const b = el("button", "k ed " + k.toLowerCase(), `<i>${l}</i>${s ? `<span>${s}</span>` : ""}`); b.onclick = () => c.key(k); edit.appendChild(b);
  });

  // ---------------- bottom: machine operator panel
  const mcp = el("div", "cnc-mcp"); body.appendChild(mcp);
  let into = mcp;
  const sec = (title, cls) => { const s = el("div", "mcp-sec " + (cls || "")); s.appendChild(el("div", "mcp-title", title)); into.appendChild(s); return s; };
  const pwr = sec("电源", "pwr");
  into = el("div", "mcp-rest"); mcp.appendChild(into);
  const on = el("button", "pb green", "<span>NC<br>ON</span>"); on.onclick = () => c.mcp("PWR_ON");
  const off = el("button", "pb red", "<span>NC<br>OFF</span>"); off.onclick = () => c.mcp("PWR_OFF");
  pwr.append(on, off);
  const es = el("button", "estop", "<span>急停</span>"); pwr.appendChild(es);
  es.onclick = () => c.mcp("ESTOP", !c.estop);

  const led = [];
  const key = (parent, name, label, icon, onClick, cls = "") => {
    const b = el("button", "mk " + cls, `<em class="led"></em><b>${icon || ""}</b><span>${label}</span>`);
    b.onpointerdown = e => { e.preventDefault(); onClick(true); };
    b.onpointerup = b.onpointerleave = () => onClick(false);
    parent.appendChild(b); led.push([b, name]); return b;
  };
  const modeSec = sec("方式选择", "modes");
  const mg = el("div", "mgrid"); modeSec.appendChild(mg);
  for (const [k, l, ic] of MODES) key(mg, "mode:" + k, l, ic, d => d && c.mcp(k));
  const swSec = sec("程序检查", "sws");
  const sg = el("div", "mgrid"); swSec.appendChild(sg);
  for (const [k, l, ic] of SWS) key(sg, "sw:" + k, l, ic, d => d && c.mcp(k));
  key(sg, "door", "防护门", "▯▯", d => d && c.mcp("DOOR"));

  const spSec = sec("主轴 · 冷却", "spin");
  const spg = el("div", "mgrid"); spSec.appendChild(spg);
  key(spg, "sp:CW", "正转", "↻", d => d && c.mcp("CW"));
  key(spg, "sp:STOP", "停止", "■", d => d && c.mcp("SSTOP"));
  key(spg, "sp:CCW", "反转", "↺", d => d && c.mcp("CCW"));
  key(spg, "cool", "冷却", "💧", d => d && c.mcp("COOL"));
  key(spg, "light", "照明", "☼", d => d && c.mcp("LIGHT"));

  const cyc = sec("循环", "cyc");
  const st = el("button", "cyc-start", "<em class='led'></em><span>循环启动</span>"); st.onclick = () => c.mcp("START"); cyc.appendChild(st);
  const hd = el("button", "cyc-hold", "<em class='led'></em><span>进给保持</span>"); hd.onclick = () => c.mcp("HOLD"); cyc.appendChild(hd);

  const jogSec = sec("手动进给（按住走）", "jog");
  const jg = el("div", "jgrid"); jogSec.appendChild(jg);
  for (const a of ["X", "Y", "Z", "A", "C"]) {
    key(jg, "jog:+" + a, "+" + a, "", d => c.mcp("J+" + a, d), "jk");
  }
  key(jg, "rapid", "快速", "⇶", d => c.mcp("RAPID", d), "jk rapid");
  for (const a of ["X", "Y", "Z", "A", "C"]) key(jg, "jog:-" + a, "−" + a, "", d => c.mcp("J-" + a, d), "jk");

  const knobSec = sec("倍率", "knobs"); const kn = el("div", "kn-row"); knobSec.appendChild(kn);
  const knobs = [
    knob(kn, "进给 / 手动速度 %", FEED_STEPS, () => c.ov.feed, v => c.set("feedOv", v)),
    knob(kn, "快移 %", RAPID_STEPS, () => c.ov.rapid, v => c.set("rapidOv", v), v => v === 0 ? "F0" : v),
    knob(kn, "主轴 %", SP_STEPS, () => c.ov.spindle, v => c.set("spOv", v)),
  ];

  // ---------------- handwheel pendant
  const mpg = el("div", "cnc-mpg"); host.appendChild(mpg);
  mpg.appendChild(el("div", "mpg-title", "手轮"));
  const axK = knob(mpg, "轴选", ["OFF", "X", "Y", "Z", "A", "C"], () => c.hnd.axis, v => c.set("hAxis", v), null, "small");
  const mulK = knob(mpg, "倍率", [1, 10, 100], () => c.hnd.mul, v => c.set("hMul", v), v => "×" + v, "small");
  const wheel = el("div", "mpg-wheel"); mpg.appendChild(wheel);
  const dial = el("div", "mpg-dial"); wheel.appendChild(dial);
  for (let i = 0; i < 100; i += 1) { const t = el("i", i % 10 ? "" : "big"); t.style.transform = `rotate(${i * 3.6}deg)`; dial.appendChild(t); }
  dial.appendChild(el("b", "mpg-grip"));
  wheel.appendChild(el("div", "mpg-hint", "拖动转动 · 滚轮也可"));
  let wAng = 0, wLast = null, wAcc = 0;
  const wTurn = deg => { wAng += deg; dial.style.transform = `rotate(${wAng}deg)`; wAcc += deg / 3.6; const n = Math.trunc(wAcc); if (n) { wAcc -= n; c.handle(n); } };
  wheel.onpointerdown = e => { wheel.setPointerCapture(e.pointerId); const r = wheel.getBoundingClientRect(); wLast = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
  wheel.onpointermove = e => { if (wLast == null) return; const r = wheel.getBoundingClientRect(); const a = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); let d = (a - wLast) * 180 / Math.PI; if (d > 180) d -= 360; if (d < -180) d += 360; wLast = a; wTurn(d); };
  wheel.onpointerup = () => { wLast = null; };
  wheel.onwheel = e => { e.preventDefault(); wTurn(e.deltaY < 0 ? 3.6 : -3.6); };

  // ---------------- physical keyboard
  const kmap = { Enter: "INPUT", Insert: "INSERT", Delete: "DELETE", Backspace: "CAN", Escape: "RESET", ArrowUp: "UP", ArrowDown: "DOWN", ArrowLeft: "LEFT", ArrowRight: "RIGHT", PageUp: "PGUP", PageDown: "PGDN", ";": "EOB", F1: "SOFT1", F2: "SOFT2", F3: "SOFT3", F4: "SOFT4", F5: "SOFT5" };
  const onKey = e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    let k = kmap[e.key];
    if (!k && e.key.length === 1) { const u = e.key.toUpperCase(); if (/[A-Z0-9.\-/()]/.test(u)) k = u; }
    if (k) { e.preventDefault(); c.key(k); }
  };
  if (opts.keyboard !== false) window.addEventListener("keydown", onKey);

  // ---------------- refresh
  let dirty = true, blink = 0;
  c.on(ev => { dirty = true; if (opts.onEvent) opts.onEvent(ev, c); });
  function refresh() {
    for (const [b, name] of led) {
      let on = false;
      if (name.startsWith("mode:")) on = c.power && c.mode === name.slice(5);
      else if (name.startsWith("sw:")) on = c.power && c.sw[name.slice(3)];
      else if (name === "door") on = c.power && c.door;
      else if (name === "cool") on = c.power && c.coolant;
      else if (name === "light") on = c.power && c.light;
      else if (name === "sp:CW") on = c.power && c.spindle?.dir === 1;
      else if (name === "sp:CCW") on = c.power && c.spindle?.dir === -1;
      else if (name === "sp:STOP") on = c.power && !c.spindle?.dir;
      else if (name.startsWith("jog:")) on = c.power && c.jog && ("+-"[c.jog.dir > 0 ? 0 : 1] + c.jog.axis) === name.slice(4);
      else if (name === "rapid") on = c.power && c.rapidKey;
      b.classList.toggle("on", !!on);
      if (name.startsWith("jog:") && c.power && c.mode === "REF") { const a = name.slice(5); b.classList.toggle("refd", !!c.refed[a]); } else b.classList.remove("refd");
    }
    st.classList.toggle("on", c.power && c.status === "STRT" && !!c.exec && !c.exec.held);
    hd.classList.toggle("on", c.power && c.status === "HOLD");
    es.classList.toggle("down", !!c.estop);
    on.classList.toggle("lit", !!c.power);
    knobs.forEach(k => k.sync()); axK.sync(); mulK.sync();
    const labs = c.softLabels();
    [...softRow.children].forEach((b, i) => b.classList.toggle("blank", i > 0 && i < 6 && !labs[i - 1]));
    [...fnRow.children].forEach(b => b.classList.toggle("on", c.power && c.screen?.fn === b.dataset.k));
  }
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    c.tick(dt);
    blink = (blink + dt) % 1;
    if (dirty || c.exec || c.jog || c.hTarget || c.alarm) { drawScreen(g, c, blink); refresh(); dirty = false; }
    raf = requestAnimationFrame(frame);
  }
  let raf = requestAnimationFrame(frame);
  drawScreen(g, c, 0); refresh();
  return { screenCanvas: cv, destroy() { cancelAnimationFrame(raf); window.removeEventListener("keydown", onKey); } };
}

// a rotary switch: click the left / right half, drag, or scroll
function knob(parent, title, steps, get, set, label, cls = "") {
  const w = el("div", "knob " + cls);
  const face = el("div", "knob-face");
  const n = steps.length, span = n > 8 ? 270 : n > 3 ? 210 : 120;
  const ang = i => -span / 2 + span * i / Math.max(1, n - 1);
  const scale = el("div", "knob-scale"); w.appendChild(scale);
  steps.forEach((v, i) => {
    if (n > 12 && i % 3 && i !== n - 1) return;
    const t = el("span", "", label ? label(v) : v);
    const a = (ang(i) - 90) * Math.PI / 180, R = cls ? 40 : 52;
    t.style.left = `calc(50% + ${Math.cos(a) * R}px)`; t.style.top = `calc(50% + ${Math.sin(a) * R}px)`;
    scale.appendChild(t);
  });
  w.appendChild(face); face.appendChild(el("i", "knob-ptr"));
  w.appendChild(el("div", "knob-title", title));
  const idx = () => { const v = get(); let k = steps.indexOf(v); if (k < 0) { k = 0; let best = 1e9; steps.forEach((s, i) => { const d = Math.abs(+s - +v); if (d < best) { best = d; k = i; } }); } return k; };
  const go = d => { const k = Math.max(0, Math.min(n - 1, idx() + d)); set(steps[k]); };
  face.onclick = e => { const r = face.getBoundingClientRect(); go(e.clientX < r.left + r.width / 2 ? -1 : 1); };
  face.onwheel = e => { e.preventDefault(); go(e.deltaY < 0 ? 1 : -1); };
  parent.appendChild(w);
  return { sync() { face.style.transform = `rotate(${ang(idx())}deg)`; } };
}

// ------------------------------------------------------------------ screen
const C = { bg: "#0d1820", panel: "#14242f", line: "#24394a", txt: "#e8eef2", dim: "#7f9cb0", acc: "#f2b134", ok: "#5fd38d", bad: "#ff5a52", blue: "#56b3f0", cur: "#f2b134" };
const MONO = "'DejaVu Sans Mono','Consolas','Menlo',monospace";
const SANS = "'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif";

function drawScreen(g, c, blink) {
  g.setTransform(PX, 0, 0, PX, 0, 0);
  g.fillStyle = "#050809"; g.fillRect(0, 0, W, H);
  if (!c.power) { g.fillStyle = "#0a0f12"; g.fillRect(0, 0, W, H); return; }
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  const s = c.screen, prog = c.programs[c.cur.prog];
  // title bar
  g.fillStyle = C.panel; g.fillRect(0, 0, W, 28);
  const titles = { POS: ["现在位置（绝对坐标）", "现在位置（相对坐标）", "现在位置（综合）"], PROG: ["程序", "程序目录", "程序检视"], OFS: ["刀具补偿", "设定", "工件坐标系"], MSG: ["报警信息", "报警履历"], GRAPH: ["刀具轨迹 XY", "刀具轨迹 XZ", "刀具轨迹 YZ"], SYS: ["系统信息"] };
  text(g, (titles[s.fn] || [""])[s.page] || titles[s.fn][0], 10, 19, 15, C.txt, SANS, "bold");
  const pn = c.mode === "MDI" ? "O0000 (MDI)" : prog ? `O${String(prog.number).padStart(4, "0")}` : "O----";
  const blk = prog && prog.blocks[c.cur.block];
  const nn = blk && blk.find(w => /^N/.test(w));
  text(g, `${pn}  ${nn || ""}`, W - 10, 19, 14, C.acc, MONO, "", "right");
  // body
  g.save(); g.beginPath(); g.rect(0, 28, W, H - 28 - 74); g.clip();
  ({ POS: drawPos, PROG: drawProg, OFS: drawOfs, MSG: drawMsg, GRAPH: drawGraph, SYS: drawSys })[s.fn](g, c, blink);
  g.restore();
  // key-in line
  const y0 = H - 74;
  g.fillStyle = "#0a1319"; g.fillRect(0, y0, W, 24);
  const m = c.messages[0];
  text(g, ">" + c.keyBuf + (blink < 0.5 ? "_" : ""), 8, y0 + 17, 15, C.txt, MONO);
  if (m && !c.keyBuf) text(g, m, W - 8, y0 + 17, 12, C.acc, SANS, "", "right");
  // status line
  const y1 = H - 50;
  g.fillStyle = C.panel; g.fillRect(0, y1, W, 20);
  const st = c.stateLine();
  const cells = [[st.mode, C.txt], [st.status === "ALM" ? "****" : st.status === "RSET" ? "****" : st.status, st.status === "STRT" ? C.ok : C.txt], [st.motion || "***", C.txt], [st.emg ? "-EMG-" : st.alm ? "ALM" : "", C.bad]];
  let x = 8;
  for (const [t, col] of cells) { if (t === "ALM" || t === "-EMG-") { if (blink < 0.6) { g.fillStyle = C.bad; g.fillRect(x - 3, y1 + 2, g.measureText(t).width + 30, 16); text(g, t, x, y1 + 15, 13, "#fff", MONO, "bold"); } } else text(g, t, x, y1 + 15, 13, col, MONO, "bold"); x += 88; }
  const d = new Date(); text(g, d.toTimeString().slice(0, 8), W - 8, y1 + 15, 13, C.dim, MONO, "", "right");
  // soft key labels (aligned with the physical keys)
  const y2 = H - 30, labs = c.softLabels();
  const kw = (W - 2 * 46) / 5;
  for (let i = 0; i < 5; i++) {
    const x0 = 46 + i * kw;
    g.fillStyle = labs[i] ? "#1d3445" : "#111e27"; roundRect(g, x0 + 3, y2 + 3, kw - 6, 24, 3); g.fill();
    if (labs[i]) text(g, labs[i], x0 + kw / 2, y2 + 20, 13, C.txt, SANS, "", "center");
  }
  text(g, "◁", 22, y2 + 20, 13, C.dim, SANS, "", "center"); text(g, "▷", W - 22, y2 + 20, 13, C.dim, SANS, "", "center");
}

function text(g, t, x, y, size, col, font, weight = "", align = "left") {
  g.font = `${weight} ${size}px ${font}`; g.fillStyle = col; g.textAlign = align; g.fillText(t, x, y);
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const F = N ? N.fmt : (v => v.toFixed(3));

function infoBox(g, c, x, y) {
  const fa = c.exec && c.exec.seg && !c.exec.seg.rapid ? (c.sw.DRN ? c.cfg.dryFeed : c.modal.F) * c.ov.feed / 100 : c.jog && !c.rapidKey ? c.cfg.jogFeed * c.ov.feed / 100 : 0;
  const rows = [["实际进给", `${Math.round(fa)} mm/min`], ["主轴转速", `${Math.round(c.spindle.rpm)} r/min`], ["S 指令", `${c.modal.S || c.spindle.s || 0}`], ["刀具", `T${String(c.tool).padStart(2, "0")}`],
    ["进给倍率", `${c.ov.feed}%`], ["快移倍率", c.ov.rapid ? `${c.ov.rapid}%` : "F0"], ["主轴倍率", `${c.ov.spindle}%`], ["运行时间", hms(c.runTime)], ["循环时间", hms(c.cycleTime)], ["加工零件数", `${c.parts}`]];
  rows.forEach(([k, v], i) => { text(g, k, x, y + i * 26, 13, C.dim, SANS); text(g, v, x + 196, y + i * 26, 14, C.txt, MONO, "", "right"); });
}
function hms(s) { s = Math.floor(s); return `${Math.floor(s / 3600)}H${String(Math.floor(s / 60) % 60).padStart(2, "0")}M${String(s % 60).padStart(2, "0")}S`; }

function drawPos(g, c) {
  const s = c.screen;
  if (s.page === 0 || s.page === 1) {
    const p = s.page === 0 ? c.abs : c.relPos;
    c.ax.forEach((a, i) => {
      const y = 78 + i * 56;
      text(g, a, 28, y, 40, C.acc, MONO, "bold");
      const unref = !c.refed[a];
      text(g, F(p[a]), 380, y, 40, C.txt, MONO, "bold", "right");
      if (unref) text(g, "未回零", 392, y - 8, 11, C.bad, SANS);
    });
    g.fillStyle = C.line; g.fillRect(410, 40, 1, 300);
    infoBox(g, c, 422, 60);
  } else {
    const cols = [["相对坐标", c.relPos], ["绝对坐标", c.abs], ["机械坐标", c.mv], ["剩余移动量", togo(c)]];
    cols.forEach(([t, p], j) => {
      const x = 14 + (j % 2) * 200, y = 52 + Math.floor(j / 2) * 150;
      text(g, t, x, y, 13, C.dim, SANS);
      c.ax.forEach((a, i) => { text(g, a, x + 4, y + 22 + i * 24, 18, C.acc, MONO, "bold"); text(g, F(p[a]), x + 180, y + 22 + i * 24, 18, C.txt, MONO, "", "right"); });
    });
    g.fillStyle = C.line; g.fillRect(410, 40, 1, 300);
    infoBox(g, c, 422, 60);
  }
}
function togo(c) { const o = {}; const s = c.exec && c.exec.seg; for (const a of c.ax) o[a] = s ? (s.to[a] - c.mv[a]) : (c.hTarget?.[a] || 0); return o; }

function drawProg(g, c, blink) {
  const s = c.screen;
  if (s.page === 1 && c.mode !== "MDI") {
    text(g, "程序号        段数    说明", 16, 52, 13, C.dim, SANS);
    Object.values(c.programs).sort((a, b) => a.number - b.number).forEach((p, i) => {
      const y = 78 + i * 24, isCur = p.number === c.cur.prog;
      if (isCur) { g.fillStyle = "#1d3445"; g.fillRect(8, y - 17, W - 16, 22); }
      const cm = (p.blocks.find(b => b.some(w => w.startsWith("("))) || []).find(w => w.startsWith("(")) || "";
      text(g, `O${String(p.number).padStart(4, "0")}`, 16, y, 15, isCur ? C.acc : C.txt, MONO);
      text(g, String(p.blocks.length), 170, y, 15, C.txt, MONO, "", "right");
      text(g, cm.replace(/[()]/g, "") + (p.locked ? "  〔保护〕" : ""), 200, y, 13, C.dim, SANS);
    });
    text(g, `存储器已用 ${Object.values(c.programs).reduce((n, p) => n + p.blocks.length, 0)} 段`, W - 14, H - 90, 12, C.dim, SANS, "", "right");
    return;
  }
  if (s.page === 2 && c.mode !== "MDI") return drawCheck(g, c);
  const p = c.mode === "MDI" ? c.mdi : c.programs[c.cur.prog];
  if (!p) { text(g, c.mode === "EDIT" ? "键入 O1234 按 INSERT 建立新程序；键入已有程序号按[O检索]打开" : "没有选中的程序", 16, 60, 14, C.dim, SANS); return; }
  const lines = p.blocks, curB = c.cur.block;
  const rows = 14, first = Math.max(0, Math.min(curB - 5, lines.length - rows));
  text(g, c.mode === "MDI" ? "O0000;  (MDI 程序，执行完自动清除)" : `O${String(p.number).padStart(4, "0")};`, 12, 50, 15, C.dim, MONO);
  for (let i = 0; i < rows && first + i < lines.length; i++) {
    const bi = first + i, y = 74 + i * 22;
    const running = c.exec && c.exec.prog === p && c.exec.bi === bi;
    if (bi === curB && c.mode !== "EDIT") { g.fillStyle = running ? "#2b4a22" : "#1d3445"; g.fillRect(6, y - 16, W - 12, 21); }
    let x = 12;
    g.font = `15px ${MONO}`;
    lines[bi].forEach((wd, wi) => {
      const w = g.measureText(wd).width;
      const isCur = c.mode === "EDIT" || c.mode === "MDI" ? bi === curB && wi === c.cur.word : false;
      if (isCur) { g.fillStyle = C.cur; g.fillRect(x - 2, y - 15, w + 4, 19); }
      text(g, wd, x, y, 15, isCur ? "#000" : wd.startsWith("(") ? C.ok : /^N/.test(wd) ? C.dim : C.txt, MONO);
      x += w + 9;
    });
    text(g, ";", x - 8, y, 15, C.dim, MONO);
  }
  if (!lines.length) text(g, "（空）键入字后按 INSERT；按 EOB 分段", 12, 74, 14, C.dim, SANS);
  if (c.mode === "EDIT" && c.cur.word === -1 && lines.length) { /* cursor before first word */ }
  void blink;
}

function drawCheck(g, c) {
  const p = c.programs[c.cur.prog], md = c.modal;
  const b = p && p.blocks[c.cur.block];
  text(g, "现在段", 16, 52, 13, C.dim, SANS);
  text(g, b ? b.join(" ") + ";" : "", 16, 76, 16, C.txt, MONO);
  text(g, "模态", 16, 112, 13, C.dim, SANS);
  const gs = [`G${String(md.mot).padStart(2, "0")}`, `G${md.plane}`, `G${md.dist}`, md.wcs, md.tlc ? "G43" : "G49", `G${md.cutterComp}`, `G${md.cyc}`, `G${md.ret}`, "G21", "G94"];
  gs.forEach((t, i) => text(g, t, 16 + (i % 5) * 76, 140 + Math.floor(i / 5) * 26, 17, C.acc, MONO, "bold"));
  [["F", md.F], ["S", md.S], ["T", c.tool], ["H", md.h], ["D", 0]].forEach(([k, v], i) => { text(g, k, 16 + i * 76, 210, 17, C.acc, MONO, "bold"); text(g, String(v), 34 + i * 76, 210, 17, C.txt, MONO); });
  text(g, "绝对坐标", 16, 246, 13, C.dim, SANS);
  const ab = c.abs; c.ax.forEach((a, i) => { text(g, a, 16, 270 + i * 22, 16, C.acc, MONO, "bold"); text(g, F(ab[a]), 170, 270 + i * 22, 16, C.txt, MONO, "", "right"); });
  infoBox(g, c, 422, 246 - 186);
}

function drawOfs(g, c) {
  const s = c.screen;
  if (s.page === 0) {
    const hdr = ["号", "长度形状 H", "长度磨损", "半径形状 D", "半径磨损"];
    const xs = [16, 190, 310, 450, 570];
    hdr.forEach((t, i) => text(g, t, xs[i], 50, 13, C.dim, SANS, "", i ? "right" : "left"));
    const cur = Math.max(1, s.cur || 1), first = Math.max(1, Math.min(cur - 4, c.cfg.tools - 8));
    for (let i = 0; i < 9; i++) {
      const n = first + i, y = 76 + i * 24, t = c.to[n];
      if (n === c.tool) { g.fillStyle = "#16301f"; g.fillRect(6, y - 17, W - 12, 22); }
      text(g, String(n).padStart(3, "0"), 16, y, 15, n === c.tool ? C.ok : C.txt, MONO);
      ["H", "HW", "D", "DW"].forEach((f, j) => {
        const sel = n === cur && j === s.col;
        const tx = F(t[f]);
        if (sel) { g.font = `15px ${MONO}`; const w = g.measureText(tx).width; g.fillStyle = C.cur; g.fillRect(xs[j + 1] - w - 4, y - 15, w + 8, 19); }
        text(g, tx, xs[j + 1], y, 15, sel ? "#000" : C.txt, MONO, "", "right");
      });
    }
    machLine(g, c);
  } else if (s.page === 2) {
    const sets = ["EXT", "G54", "G55", "G56", "G57", "G58", "G59"], n = c.ax.length;
    const curSet = Math.floor(s.cur / n), pageStart = Math.min(Math.max(0, curSet - 1), sets.length - 4);
    for (let k = 0; k < 4; k++) {
      const si = pageStart + k, set = sets[si];
      const x = 14 + (k % 2) * 312, y = 52 + Math.floor(k / 2) * 150;
      text(g, `${set === "EXT" ? "00 EXT（公共）" : (si) + " " + set}`, x, y, 13, set === c.modal.wcs ? C.ok : C.dim, SANS, "bold");
      c.ax.forEach((a, i) => {
        const sel = si * n + i === s.cur, tx = F(c.wo[set][a]), yy = y + 22 + i * 22;
        text(g, a, x + 10, yy, 15, C.acc, MONO, "bold");
        if (sel) { g.font = `15px ${MONO}`; const w = g.measureText(tx).width; g.fillStyle = C.cur; g.fillRect(x + 200 - w - 4, yy - 15, w + 8, 19); }
        text(g, tx, x + 200, yy, 15, sel ? "#000" : C.txt, MONO, "", "right");
      });
    }
    machLine(g, c);
  } else {
    const rows = [["参数写入", "0（不可）"], ["TV 检查", "0"], ["穿孔代码", "1（ISO）"], ["输入单位", "0（公制 mm）"], ["I/O 通道", "4（存储卡）"], ["自动加序号", "0"],
      ["开机要回零", c.cfg.requireRef ? "1（增量编码器）" : "0"], ["门互锁", "1（门开不能自动运行）"]];
    rows.forEach(([k, v], i) => { text(g, k, 20, 60 + i * 28, 14, C.dim, SANS); text(g, v, 220, 60 + i * 28, 15, C.txt, MONO); });
  }
}
function machLine(g, c) {
  const y = H - 74 - 56;
  g.fillStyle = C.line; g.fillRect(0, y - 6, W, 1);
  text(g, "机械坐标", 12, y + 12, 12, C.dim, SANS);
  text(g, "相对坐标", 12, y + 34, 12, C.dim, SANS);
  const r = c.relPos;
  c.ax.forEach((a, i) => {
    text(g, `${a}${F(c.m[a]).padStart(9)}`, 80 + i * 112, y + 12, 13, C.txt, MONO);
    text(g, `${a}${F(r[a]).padStart(9)}`, 80 + i * 112, y + 34, 13, C.txt, MONO);
  });
}

function drawMsg(g, c) {
  const list = c.screen.page === 1 ? c.history : c.alarms;
  if (!list.length) { text(g, c.screen.page === 1 ? "没有报警履历" : "没有报警", 16, 60, 15, C.dim, SANS); }
  list.slice(0, 12).forEach((a, i) => {
    const y = 60 + i * 30;
    text(g, a.code, 16, y, 16, C.bad, MONO, "bold");
    text(g, a.text, 100, y, 15, C.txt, SANS);
    if (c.screen.page === 1) text(g, new Date(a.t).toTimeString().slice(0, 8), W - 14, y, 12, C.dim, MONO, "", "right");
  });
  if (c.screen.page === 0 && list.length) text(g, "排除原因后按 RESET（复位）解除", 16, H - 100, 13, C.acc, SANS);
}

function drawGraph(g, c) {
  const [u, v] = [["X", "Y"], ["X", "Z"], ["Y", "Z"]][c.screen.page || 0];
  const pts = c.path, ab = c.abs;
  const all = pts.concat([ab]);
  let u0 = Math.min(...all.map(p => p[u])), u1 = Math.max(...all.map(p => p[u])), v0 = Math.min(...all.map(p => p[v])), v1 = Math.max(...all.map(p => p[v]));
  const pad = Math.max(10, (u1 - u0) * 0.08, (v1 - v0) * 0.08); u0 -= pad; u1 += pad; v0 -= pad; v1 += pad;
  const bx = 20, by = 40, bw = W - 40, bh = H - 74 - 60;
  const sc = Math.min(bw / (u1 - u0), bh / (v1 - v0));
  const ox = bx + (bw - (u1 - u0) * sc) / 2, oy = by + bh - (bh - (v1 - v0) * sc) / 2;
  const P = p => [ox + (p[u] - u0) * sc, oy - (p[v] - v0) * sc];
  g.strokeStyle = C.line; g.lineWidth = 1; g.strokeRect(bx, by, bw, bh);
  // work zero
  const [zx, zy] = P({ [u]: 0, [v]: 0 });
  g.strokeStyle = C.dim; g.beginPath(); g.moveTo(zx - 10, zy); g.lineTo(zx + 10, zy); g.moveTo(zx, zy - 10); g.lineTo(zx, zy + 10); g.stroke();
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = P(pts[i - 1]), [x1, y1] = P(pts[i]);
    g.strokeStyle = pts[i].cut ? C.ok : "#5a7a90"; g.setLineDash(pts[i].cut ? [] : [4, 3]); g.lineWidth = pts[i].cut ? 1.6 : 1;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
  g.setLineDash([]);
  const [tx, ty] = P(ab); g.fillStyle = C.acc; g.beginPath(); g.arc(tx, ty, 4, 0, 7); g.fill();
  text(g, `${u} →   ${v} ↑   绝对坐标；实线切削，虚线快移`, bx + 6, by + 16, 12, C.dim, SANS);
}

function drawSys(g, c) {
  const rows = [["系统", "问渠示例数控系统 WQ-0iM（教学用，虚构）"], ["机床", c.cfg.name], ["控制轴", c.ax.join(" ")],
    ...c.cfg.axes.filter(a => !a.continuous).map(a => [`${a.id} 行程`, `${F(a.min - a.ref)} ～ ${F(a.max - a.ref)} ${a.type === "linear" ? "mm" : "°"}`]),
    ["C 轴", "连续回转"], ["最高转速", `${c.cfg.maxRpm} r/min`], ["刀具补偿", `${c.cfg.tools} 组`], ["快移", "X/Y/Z 30 m/min"]];
  rows.forEach(([k, v], i) => { text(g, k, 20, 58 + i * 28, 14, C.dim, SANS); text(g, v, 140, 58 + i * 28, 14, C.txt, SANS); });
}

root.WQCNCUI = { mount, drawScreen };
})(typeof window !== "undefined" ? window : globalThis);
