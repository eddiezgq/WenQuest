// WenQuest electronics bench page (第 213 轮，样板三): the breadboard, the parts box, the leads, and the front panels of the
// function generator, the oscilloscope and the multimeter. The engine is WQBENCH (bench.js); the scenario (tasks, the
// circuit the guide asks for) comes from labs/vlab/E1/machine_labs.yaml through vlab/wqlab/machine_labs.py.
//
//   WQBENCHUI.boot({ scenario })
(function (root) {
"use strict";
const W = root.WQBENCH;
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const H = { "content-type": "application/json", "x-wqlab": "1" };
const post = (u, b) => fetch(u, { method: "POST", headers: H, body: JSON.stringify(b) }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
const fmtV = (v) => (v == null ? "—" : Math.abs(v) >= 1 ? v.toFixed(3) + " V" : (v * 1000).toFixed(1) + " mV");
const fmtF = (f) => (f >= 1e6 ? (f / 1e6).toFixed(4) + " MHz" : f >= 1e3 ? (f / 1e3).toFixed(4) + " kHz" : f.toFixed(2) + " Hz");
const fmtDiv = (v) => (v >= 1 ? v + " V" : v * 1000 + " mV");
const fmtT = (t) => (t >= 1e-3 ? t * 1e3 + " ms" : t >= 1e-6 ? +(t * 1e6).toFixed(3) + " µs" : +(t * 1e9).toFixed(1) + " ns");
const LEADS = {                                     // lead colours on the bench
  genOut: "#e0322a", genGnd: "#1c1c1c", ch1: "#e8c21a", ch1g: "#2a2a2a", ch2: "#21b5d6", ch2g: "#333", dmmV: "#d8262b", dmmCom: "#111",
  ps1p: "#e3342f", ps1n: "#1f1f1f", ps2p: "#f06a2a", ps2n: "#3a3a3a", psG: "#2c8a3c", acA: "#7a4bd0", acB: "#4b2a90",
};
const INST_TERMS = { gen: ["genOut", "genGnd"], scope: ["ch1", "ch1g", "ch2", "ch2g"], dmm: ["dmmV", "dmmCom"], ps: ["ps1p", "ps1n", "ps2p", "ps2n", "psG"], ac: ["acA", "acB"] };
const LEGACY_PARTS = ["R10", "R47", "R100", "R1k", "L10m", "L33m", "C10n", "C47n", "C100n", "C1u"];
const KIND_CN = { R: "电阻", L: "电感", C: "电容", POT: "", SW: "", D: "", Q: "", U: "", REG: "", LC: "", IC: "" };
Object.assign(LEADS, W.EXTRA_LEADS || {}); Object.assign(INST_TERMS, W.EXTRA_INST_TERMS || {});   // 第 215 轮: plug-in instruments (logic trainer, analyzer)
const WEIGHTS = [0, 0.5, 1, 2, 5, 20];          // 称重传感器上放的砝码（kg）；20 kg 是超载
const fmtI = (i) => (Math.abs(i) >= 1 ? i.toFixed(3) + " A" : (i * 1000).toFixed(1) + " mA");

function seedOf(sc) {
  let s = 0;
  try { s = +localStorage.getItem("wqlab-student-seed") || 0; if (!s) { s = (Math.random() * 2 ** 31) >>> 0; localStorage.setItem("wqlab-student-seed", s); } } catch (e) { s = 12345; }
  return (s ^ [...sc.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) >>> 0;
}

function boot(D) {
  const S = D.scenario;
  const B = new W.Bench({ seed: S.seed || seedOf(S) });
  const INST = S.instruments || ["gen", "scope", "dmm"];
  const ui = { meas: true, fft: false, cur: null, ledI: {} };
  const LAB = (root.WQBENCHLABS || {})[S.id] || null;
  const app = document.getElementById("app"); app.innerHTML = ""; app.className = "bn";
  const left = el("div", "bn-left"), right = el("div", "bn-right"); app.append(left, right);
  const shelf = el("div", "bn-shelf"), deskEl = el("div", "bn-desk"); left.append(shelf, deskEl);
  const bar = el("div", "bn-bar"); left.prepend(bar);

  // ================================================================ oscilloscope
  const sc = el("div", "inst scope");
  sc.innerHTML = `<div class="inst-brand"><b>WQ-DS2</b><span>数字示波器 · 2 通道 50 MHz 1 GSa/s</span></div>
    <div class="scope-body"><div class="scope-screen"><canvas width="780" height="520"></canvas><div class="scope-top"><span id="sTrig"></span><span id="sTb"></span></div>
      <div class="scope-bot"><span id="sC1" class="c1"></span><span id="sC2" class="c2"></span><span id="sTl"></span></div><div class="scope-meas" id="sMeas"></div></div>
    <div class="scope-ctl">
      <div class="kgrp"><h5>垂直 CH1</h5><div class="krow"><button data-a="v1-">◀</button><span id="kV1"></span><button data-a="v1+">▶</button></div>
        <div class="krow"><button data-a="o1-">▼</button><span>位置</span><button data-a="o1+">▲</button></div><div class="krow"><button data-a="cp1" id="kCp1"></button><button data-a="px1" id="kPx1"></button></div></div>
      <div class="kgrp"><h5>垂直 CH2</h5><div class="krow"><button data-a="v2-">◀</button><span id="kV2"></span><button data-a="v2+">▶</button></div>
        <div class="krow"><button data-a="o2-">▼</button><span>位置</span><button data-a="o2+">▲</button></div><div class="krow"><button data-a="cp2" id="kCp2"></button><button data-a="px2" id="kPx2"></button></div></div>
      <div class="kgrp"><h5>水平</h5><div class="krow"><button data-a="t-">◀</button><span id="kT"></span><button data-a="t+">▶</button></div></div>
      <div class="kgrp"><h5>触发</h5><div class="krow"><button data-a="ts" id="kTs"></button><button data-a="tsl" id="kTsl"></button></div>
        <div class="krow"><button data-a="tl-">▼</button><span id="kTl"></span><button data-a="tl+">▲</button></div><div class="krow"><button data-a="t50">50%</button></div></div>
      <div class="kgrp"><h5>功能</h5><div class="krow"><button data-a="meas" id="kMeas">测量</button><button data-a="xy" id="kXy">XY</button><button data-a="fft" id="kFft">FFT</button></div><div class="krow"><button data-a="run" id="kRun" class="run">RUN</button><button data-a="single" id="kSgl">单次</button><button data-a="auto">AUTO</button></div></div>
      <div class="kgrp"><h5>光标</h5><div class="krow"><button data-a="cur" id="kCur">光标</button><button data-a="csel" id="kCsel">X1</button></div><div class="krow"><button data-a="c-">◀▼</button><button data-a="c+">▶▲</button><button data-a="csrc" id="kCsrc">CH2</button></div></div>
    </div></div>
    <div class="scope-front"><span class="bnc y">CH1</span><span class="bnc c">CH2</span><span class="bnc g">EXT</span><span class="pw">⏻</span></div>`;
  const cv = sc.querySelector("canvas"), g = cv.getContext("2d");
  const $s = (id) => sc.querySelector("#" + id);
  // ================================================================ function generator
  const gn = el("div", "inst gen");
  gn.innerHTML = `<div class="inst-brand"><b>WQ-FG20</b><span>函数 / 任意波形发生器 20 MHz</span></div>
    <div class="gen-body"><div class="gen-lcd"><div id="gWave"></div><div class="gen-f" id="gF"></div><div class="gen-a"><span id="gA"></span><span id="gO"></span></div><div class="gen-ov" id="gOv"></div></div>
      <div class="gen-keys"><div class="krow"><button data-g="sine">∿ 正弦</button><button data-g="square">⊓ 方波</button><button data-g="tri">⋀ 三角</button></div>
        <div class="krow"><label>频率 <input id="gFi" size="8"></label><select id="gFu"><option value="1">Hz</option><option value="1000" selected>kHz</option><option value="1000000">MHz</option></select><button data-g="setf">确定</button></div>
        <div class="krow"><button data-g="f-">◀</button><span class="dim">旋钮：×</span><select id="gStep"><option>0.001</option><option>0.01</option><option selected>0.1</option><option>1</option></select><span class="dim">kHz</span><button data-g="f+">▶</button></div>
        <div class="krow"><label>幅度 <input id="gAi" size="5"> Vpp</label><label>偏置 <input id="gOi" size="4"> V</label><button data-g="seta">确定</button></div>
        <div class="krow"><button data-g="out" id="gOut" class="outbtn">OUTPUT</button><span class="dim">输出阻抗 50 Ω · 幅度按高阻负载显示</span></div></div></div>
    <div class="gen-front"><span class="bnc r">OUT</span><span class="bnc g">SYNC</span></div>`;
  const $g = (id) => gn.querySelector("#" + id);
  // ================================================================ multimeter
  const mm = el("div", "inst dmm");
  mm.innerHTML = `<div class="inst-brand"><b>WQ-M45</b><span>4½ 位万用表</span></div><div class="dmm-lcd"><div id="mR"></div><div id="mV" class="dmm-v"></div><div id="mU"></div></div>
    <div class="dmm-keys"><button data-m="ACV">V~</button><button data-m="DCV">V⎓</button><button data-m="OHM">Ω</button></div>
    <div class="dmm-keys"><button data-m="DCA">A⎓</button><button data-m="ACA">A~</button><button data-m="auto">AUTO</button></div>
    <div class="dmm-keys"><button data-m="r-">▼</button><button data-m="r+">▲</button><button data-m="fuse" id="mFuse" title="拆后盖换保险丝">换保险丝</button></div>
    <div class="dmm-jacks"><button data-m="jackV" id="mJV" class="jk r">V Ω</button><button data-m="jackA" id="mJA" class="jk a">mA</button><span class="jk k">COM</span></div>`;
  const $m = (id) => mm.querySelector("#" + id);
  // ================================================================ dual DC supply + 12 V AC output (第 214 轮)
  const ps = el("div", "inst psu");
  ps.innerHTML = `<div class="inst-brand"><b>WQ-PS3005D</b><span>双路直流稳压电源 0–30 V / 0–3 A</span></div>
    <div class="psu-chs">${[1, 2].map((c) => `<div class="psu-ch"><div class="psu-lcd"><div class="psu-v" id="pV${c}">0.00</div><div class="psu-i" id="pI${c}">0.000</div>
      <div class="psu-led"><i id="pCV${c}">CV</i><i id="pCC${c}">CC</i></div></div>
      <div class="krow"><label>V <input id="pVs${c}" size="4"></label><label>I <input id="pIs${c}" size="4"></label><button data-p="set${c}">设定</button></div>
      <div class="krow"><button data-p="v${c}-">V▼</button><button data-p="v${c}+">V▲</button><button data-p="i${c}-">I▼</button><button data-p="i${c}+">I▲</button></div>
      <div class="psu-jacks"><span class="jk r">CH${c} +</span><span class="jk k">CH${c} −</span></div></div>`).join("")}</div>
    <div class="krow"><button data-p="out" id="pOut" class="outbtn">OUTPUT</button><span class="jk g">GND ⏚</span><span class="dim">两路浮地，GND 接大地</span></div>`;
  const $p = (id) => ps.querySelector("#" + id);
  const acb = el("div", "inst acbox");
  acb.innerHTML = `<div class="inst-brand"><b>WQ-T12</b><span>隔离变压器 220 V → 12 V~ 50 Hz</span></div>
    <div class="krow"><button data-x="ac" id="xOn" class="outbtn">电源</button><span class="jk p">A</span><span class="jk p">B</span></div>`;
  // the instruments stand side by side on the shelf; when they are wider than the bench the whole shelf is scaled down to fit
  // (zoom keeps clicks right), so the breadboard keeps its room
  if (INST.includes("scope")) shelf.appendChild(sc);
  if (INST.includes("gen")) shelf.appendChild(gn);
  if (INST.includes("ps")) shelf.appendChild(ps);
  if (INST.includes("ac")) shelf.appendChild(acb);
  if (INST.includes("dmm")) shelf.appendChild(mm);
  for (const P of root.WQBENCHPLUGINS || []) if (P.mount) P.mount({ B, S, ui, shelf, deskEl, act: (...a) => act(...a), INST });
  const fitShelf = () => { shelf.style.zoom = 1; const need = shelf.scrollWidth, have = left.clientWidth; shelf.style.zoom = need > have ? Math.max(0.6, have / need).toFixed(3) : 1; };
  window.addEventListener("resize", fitShelf); setTimeout(fitShelf, 0);

  // ================================================================ breadboard + parts box + leads
  const desk = el("div", "bb-wrap");
  desk.innerHTML = `<div class="bb-tools"><div class="bb-h">元件盒</div><div id="bbParts"></div><div class="bb-h">导线与夹子</div><div id="bbLeads"></div>
      <div class="bb-h">操作</div><div class="krow"><button id="bbDel">拔掉选中的</button><button id="bbCancel">取消</button></div><div class="krow" id="bbSel"></div><div class="bb-hint" id="bbHint">选一个元件或夹子，再点面包板上的孔</div></div>
    <div class="bb-board"><svg id="bbSvg" viewBox="0 0 980 330"></svg></div>`;
  if (S.board !== "panel") deskEl.appendChild(desk);          // 第 215 轮: an electrical panel (plug-in) replaces the breadboard
  const svg = desk.querySelector("#bbSvg"), NS = "http://www.w3.org/2000/svg";
  const sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  // hole positions
  const X0 = 70, DX = 29, pos = {};
  const rowY = { a: 108, b: 125, c: 142, d: 159, e: 176, f: 214, g: 231, h: 248, i: 265, j: 282 };
  const railY = { TN: 40, TP: 57, BP: 312, BN: 329 - 12 };
  railY.BP = 300; railY.BN = 317;
  for (let c = 1; c <= W.COLS; c++) {
    for (const r of W.ROWS) pos[r + c] = [X0 + (c - 1) * DX, rowY[r]];
    for (const r of ["TN", "TP", "BP", "BN"]) pos[r + c] = [X0 + (c - 1) * DX, railY[r]];
  }
  function drawBoard() {
    svg.innerHTML = "";
    svg.appendChild(sv("rect", { x: 20, y: 18, width: 940, height: 312, rx: 10, fill: "url(#bbg)", stroke: "#cfcabd" }));
    const defs = sv("defs", {}); defs.innerHTML = `<linearGradient id="bbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfaf6"/><stop offset="1" stop-color="#ece8dd"/></linearGradient>
      <radialGradient id="lead" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`; svg.appendChild(defs);
    svg.appendChild(sv("rect", { x: 20, y: 192, width: 940, height: 6, fill: "#d8d2c3" }));
    for (const [r, col] of [["TN", "#2a6fd0"], ["TP", "#d03a2a"], ["BP", "#d03a2a"], ["BN", "#2a6fd0"]]) {
      const y = railY[r];
      svg.appendChild(sv("line", { x1: 50, x2: 930, y1: y + (r[1] === "N" ? (r[0] === "T" ? -9 : 9) : (r[0] === "T" ? 9 : -9)), y2: y + (r[1] === "N" ? (r[0] === "T" ? -9 : 9) : (r[0] === "T" ? 9 : -9)), stroke: col, "stroke-width": 2 }));
      const t = sv("text", { x: 34, y: y + 4, fill: col, "font-size": 12, "font-weight": 700 }); t.textContent = r[1] === "N" ? "−" : "+"; svg.appendChild(t);
    }
    for (let c = 1; c <= W.COLS; c += 1) if (c % 5 === 0 || c === 1) { const t = sv("text", { x: X0 + (c - 1) * DX - 4, y: 96, fill: "#9a9486", "font-size": 9 }); t.textContent = c; svg.appendChild(t); }
    for (const r of W.ROWS) { const t = sv("text", { x: 46, y: rowY[r] + 3, fill: "#9a9486", "font-size": 9 }); t.textContent = r; svg.appendChild(t); }
    for (const [h, [x, y]] of Object.entries(pos)) {
      const used = B.used(h) || Object.values(B.clips).includes(h);
      const e = sv("rect", { x: x - 4, y: y - 4, width: 8, height: 8, rx: 1.5, fill: used ? "#5a5548" : "#3b3a36", class: "hole", "data-h": h });
      svg.appendChild(e);
    }
    // parts
    for (const p of B.parts) drawPart(p);
    for (const w of B.wires) {
      const [x1, y1] = pos[w.a], [x2, y2] = pos[w.b];
      svg.appendChild(sv("path", { d: `M${x1} ${y1} Q${(x1 + x2) / 2} ${Math.min(y1, y2) - 28} ${x2} ${y2}`, fill: "none", stroke: sel.item === w.id ? "#ff9f1a" : "#2f8f45", "stroke-width": 3.2, "stroke-linecap": "round", class: "wire", "data-id": w.id }));
    }
    // leads from the instruments (drawn from the top edge) to their clips
    for (const [t, h] of Object.entries(B.clips)) {
      const [x, y] = pos[h], sx = { genOut: 560, genGnd: 580, ch1: 90, ch1g: 110, ch2: 160, ch2g: 180, dmmV: 900, dmmCom: 930, ps1p: 620, ps1n: 640, ps2p: 680, ps2n: 700, psG: 720, acA: 780, acB: 800, ...(W.EXTRA_LEAD_X || {}) }[t];
      svg.appendChild(sv("path", { d: `M${sx} 0 C${sx} 60 ${x} ${y - 70} ${x} ${y - 9}`, fill: "none", stroke: LEADS[t], "stroke-width": 3.4, opacity: 0.92, "stroke-linecap": "round" }));
      const clip = sv("g", { class: "clip" + (sel.item === t ? " sel" : ""), "data-t": t });
      clip.appendChild(sv("rect", { x: x - 6, y: y - 16, width: 12, height: 14, rx: 3, fill: LEADS[t], stroke: "#000", "stroke-opacity": 0.4 }));
      clip.appendChild(sv("rect", { x: x - 6, y: y - 16, width: 12, height: 14, rx: 3, fill: "url(#lead)" }));
      const tt = sv("text", { x: x + 8, y: y - 9, "font-size": 8.5, fill: "#333" }); tt.textContent = W.TERMS[t].replace(/（.*）/, ""); clip.appendChild(tt);
      svg.appendChild(clip);
    }
  }
  function txt(parent, x, y, t, size, fill, anchor) { const e = sv("text", { x, y, "font-size": size, fill, "text-anchor": anchor || "middle" }); e.textContent = t; parent.appendChild(e); return e; }
  function drawPart(p) {
    const P = W.PARTS[p.type], pins = p.pins || [p.a, p.b], pts = pins.map((h) => pos[h]);
    const gp = sv("g", { class: "part" + (sel.item === p.id ? " sel" : "") + (p.dmg ? " dmg" : ""), "data-id": p.id });
    if (pins.length === 2) {
      const [[x1, y1], [x2, y2]] = pts, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      gp.appendChild(sv("line", { x1, y1, x2, y2, stroke: "#a9adb2", "stroke-width": 2 }));
      const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
      const body = sv("g", { transform: `translate(${mx},${my}) rotate(${ang})` });
      if (P.kind === "R") {
        const big = P.pmax && P.pmax > 1;
        body.appendChild(sv("rect", { x: big ? -20 : -16, y: big ? -8 : -6, width: big ? 40 : 32, height: big ? 16 : 12, rx: big ? 2 : 5, fill: p.dmg ? "#2b2520" : big ? "#e9e4da" : "#d9c29a", stroke: "#8f7a52" }));
        if (!big && !p.dmg) for (const [k, cl] of bands(B.real[p.type] && P.nom)) body.appendChild(sv("rect", { x: k, y: -6, width: 3, height: 12, fill: cl }));
        if (big) txt(body, 0, 3, P.label.split(" ")[0], 7, "#333");
      } else if (P.kind === "L") { body.appendChild(sv("rect", { x: -15, y: -10, width: 30, height: 20, rx: 9, fill: "#2f3e5c", stroke: "#18233a" })); txt(body, 0, 4, P.label.replace(" ", ""), 8, "#e6ecf5"); }
      else if (P.kind === "C" && P.polar) {
        const bul = p.dmg === "bulged";
        body.appendChild(sv("rect", { x: -13, y: -10, width: 26, height: 20, rx: 4, fill: "#1f4f9a", stroke: "#0d2a5a" }));
        body.appendChild(sv("rect", { x: 7, y: -10, width: 5, height: 20, fill: "#d6dde8" }));          // the − stripe on the b leg side
        txt(body, 9.5, 3, "−", 8, "#1f4f9a");
        txt(body, -2, 3, P.label.split("/")[0].replace(" ", ""), 6.5, "#e8eefa");
        if (bul) body.appendChild(sv("ellipse", { cx: 0, cy: -11, rx: 12, ry: 4, fill: "#9aa3b0", stroke: "#5a2a1a" }));
      } else if (P.kind === "C") { body.appendChild(sv("rect", { x: -9, y: -11, width: 18, height: 22, rx: 3, fill: "#e8b84a", stroke: "#a5801f" })); txt(body, 0, 3, P.label.replace(" ", ""), 7, "#4a3a10"); }
      else if (P.kind === "D" && P.led) {
        const lit = p.dmg ? 0 : Math.min(1, (ui.ledI && ui.ledI[p.id] || 0) / 0.012);
        body.appendChild(sv("circle", { r: 9, fill: p.dmg ? "#4a1a16" : `rgba(255,${60 + 80 * lit},${50 + 40 * lit},${0.45 + 0.55 * lit})`, stroke: "#8a1a10" }));
        if (lit > 0.05) body.appendChild(sv("circle", { r: 9 + 10 * lit, fill: "rgba(255,70,50,.25)" }));
        body.appendChild(sv("rect", { x: 6, y: -9, width: 2, height: 18, fill: "#6a0f08" }));        // flat side = cathode (b)
      } else if (P.kind === "D") {
        body.appendChild(sv("rect", { x: -12, y: -5, width: 24, height: 10, rx: 2, fill: P.vz ? "#d76d6d" : p.type === "D4148" ? "#d97a3a" : "#222", stroke: "#000" }));
        body.appendChild(sv("rect", { x: 7, y: -5, width: 3, height: 10, fill: "#d8d8d8" }));          // band = cathode
        if (p.dmg) txt(body, 0, -8, "✕", 9, "#c00");
      } else if (P.kind === "OSC") {                 // 第 217 轮: a small boxed oscillator, output on a, ground on b
        body.appendChild(sv("rect", { x: -18, y: -10, width: 36, height: 20, rx: 3, fill: "#2d4a3e", stroke: "#15261f" }));
        body.appendChild(sv("path", { d: "M-11 0 q3 -6 6 0 t6 0 t6 0", fill: "none", stroke: "#9fe3c0", "stroke-width": 1.4 }));
        txt(body, 12, 3, "?", 8, "#9fe3c0");
      } else if (P.kind === "SW") {
        body.appendChild(sv("rect", { x: -12, y: -7, width: 24, height: 14, rx: 2, fill: "#333" }));
        body.appendChild(sv("rect", { x: p.on ? 1 : -9, y: -5, width: 8, height: 10, rx: 1, fill: p.on ? "#7fe08a" : "#ccc", class: "sw-k" }));
      }
      gp.appendChild(body);
    } else {
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      if (P.kind === "U" || P.kind === "IC") {
        gp.appendChild(sv("rect", { x: Math.min(...xs) - 10, y: rowY.e - 2, width: Math.max(...xs) - Math.min(...xs) + 20, height: rowY.f - rowY.e + 4, rx: 3, fill: p.dmg ? "#3a1a14" : "#1d1f22", stroke: "#000" }));
        gp.appendChild(sv("path", { d: `M${Math.min(...xs) - 10} ${cy - 6} a6 6 0 0 1 0 12`, fill: "#555" }));
        gp.appendChild(sv("circle", { cx: Math.min(...xs) - 2, cy: rowY.f - 8, r: 2.2, fill: "#666" }));
        txt(gp, cx, cy + 3, P.kind === "U" ? "μA741" : P.label.split(" ")[0], 9, "#ddd");
        if (p.dmg) txt(gp, cx, cy - 8, "✕ 烧坏", 8, "#f55");
        pins.forEach((h, i) => txt(gp, pos[h][0], pos[h][1] + (i < pins.length / 2 ? 12 : -7), String(i + 1), 7, "#555"));
      } else {
        const lab = P.kind === "Q" ? P.pinout.split("") : P.kind === "REG" ? (P.pinout === "IGO" ? ["IN", "GND", "OUT"] : ["ADJ", "OUT", "IN"]) : P.kind === "LC" ? ["E+", "E−", "S+", "S−"] : ["1", "2", "3"];
        if (P.kind === "LC") {                  // aluminium bar with a tray; the four wires red / black / green / white
          gp.appendChild(sv("rect", { x: cx - 46, y: cy - 40, width: 92, height: 16, rx: 2, fill: "#c9ced4", stroke: "#7d858e" }));
          gp.appendChild(sv("circle", { cx: cx - 10, cy: cy - 32, r: 5, fill: "#9aa2ab" })); gp.appendChild(sv("circle", { cx: cx + 10, cy: cy - 32, r: 5, fill: "#9aa2ab" }));
          gp.appendChild(sv("rect", { x: cx - 40, y: cy - 50, width: 80, height: 6, rx: 1, fill: "#5a6470" }));
          if (p.kg) { const h = Math.min(26, 6 + 4 * Math.sqrt(p.kg)); gp.appendChild(sv("rect", { x: cx - 14, y: cy - 50 - h, width: 28, height: h, rx: 2, fill: "#8b7c55", stroke: "#4d4428" })); txt(gp, cx, cy - 52 - h / 2 + 3, p.kg + " kg", 7.5, "#fff"); }
          txt(gp, cx, cy - 28, P.label.split(" ")[0] + (p.bent ? " ⚠" : ""), 7.5, p.bent ? "#a00" : "#333");
          ["#d22", "#222", "#1a8a3a", "#eee"].forEach((cl, i) => gp.appendChild(sv("line", { x1: pos[pins[i]][0], y1: cy - 24, x2: pos[pins[i]][0], y2: pos[pins[i]][1], stroke: cl, "stroke-width": 2.4 })));
          pins.forEach((h, i) => txt(gp, pos[h][0], pos[h][1] + 13, lab[i], 7, "#444"));
          svg.appendChild(gp); return;
        }
        if (P.kind === "POT") {
          gp.appendChild(sv("rect", { x: cx - 32, y: cy - 34, width: 64, height: 26, rx: 3, fill: "#2a5fae", stroke: "#123" }));
          const ang = -135 + 270 * p.pos;
          const k = sv("g", { transform: `translate(${cx},${cy - 21}) rotate(${ang})` }); k.appendChild(sv("circle", { r: 10, fill: "#e9e9e9", stroke: "#777" })); k.appendChild(sv("line", { x1: 0, y1: 0, x2: 0, y2: -9, stroke: "#333", "stroke-width": 2 }));
          gp.appendChild(k); txt(gp, cx + 22, cy - 11, Math.round(p.pos * 100) + "%", 7, "#fff");
        } else if (P.kind === "REG" || P.power) {
          gp.appendChild(sv("rect", { x: cx - 30, y: cy - 46, width: 60, height: 14, rx: 2, fill: p.hs ? "#b9c2cc" : "#c9ccd0", stroke: "#666" }));
          if (p.hs) for (let i = -26; i <= 26; i += 6) gp.appendChild(sv("rect", { x: cx + i - 1, y: cy - 66, width: 3, height: 22, fill: "#8d99a6" }));
          gp.appendChild(sv("rect", { x: cx - 30, y: cy - 33, width: 60, height: 24, rx: 2, fill: p.dmg ? "#2b2420" : "#1f2124", stroke: "#000" }));
          txt(gp, cx, cy - 18, P.label.split(" ")[0], 8.5, "#eee");
          const it = B.inst && B.inst[p.id];
          if (it && it.temp > 60) txt(gp, cx, cy - 50 - (p.hs ? 20 : 0), `${it.temp.toFixed(0)} °C${it.off ? " 过热关断" : ""}`, 8.5, it.temp > 120 ? "#c0160b" : "#b06a00");
        } else {
          gp.appendChild(sv("path", { d: `M${cx - 30} ${cy - 10} L${cx - 30} ${cy - 28} A30 14 0 0 1 ${cx + 30} ${cy - 28} L${cx + 30} ${cy - 10} Z`, fill: p.dmg ? "#3a2420" : "#18191b", stroke: "#000" }));
          txt(gp, cx, cy - 16, P.label.split(" ")[0], 8.5, "#ddd");
        }
        pins.forEach((h, i) => { gp.appendChild(sv("line", { x1: pos[h][0], y1: cy - 10, x2: pos[h][0], y2: pos[h][1], stroke: "#a9adb2", "stroke-width": 2 })); txt(gp, pos[h][0], pos[h][1] + 13, lab[i], 7, "#444"); });
      }
    }
    svg.appendChild(gp);
  }
  // colour bands for a resistor value (4 bands, 1 % → brown tolerance band)
  function bands(v) {
    const C = ["#111", "#7a3b12", "#d0261b", "#f07b1a", "#f2d21b", "#2f9e3f", "#2a5fd0", "#7a3bd0", "#888", "#f5f5f5"];
    if (!v) return [];
    const e = Math.floor(Math.log10(v)) - 1, d = Math.round(v / 10 ** e), d1 = Math.floor(d / 10), d2 = d % 10;
    return [[-11, C[d1]], [-5, C[d2]], [1, C[Math.max(0, e)]], [10, "#7a3b12"]];
  }
  const sel = { kind: null, type: null, first: null, item: null };
  const hint = (t, bad) => { const e = desk.querySelector("#bbHint"); e.textContent = t; e.classList.toggle("bad", !!bad); };
  const partsBox = desk.querySelector("#bbParts");
  for (const k of S.parts || LEGACY_PARTS) { const p = W.PARTS[k]; if (!p) continue; const b = el("button", "pbtn", `${KIND_CN[p.kind] ? KIND_CN[p.kind] + " " : ""}${p.label}`); b.dataset.p = k; b.onclick = () => pick("part", k); partsBox.appendChild(b); }
  const wb = el("button", "pbtn", "跳线"); wb.onclick = () => pick("wire", null); partsBox.appendChild(wb);
  const leads = desk.querySelector("#bbLeads");
  for (const [t, label] of Object.entries(W.TERMS).filter(([t]) => INST.some((i) => (INST_TERMS[i] || []).includes(t)))) { const b = el("button", "lbtn", `<i style="background:${LEADS[t]}"></i>${label}`); b.dataset.t = t; b.onclick = () => pick("clip", t); leads.appendChild(b); }
  function pick(kind, type) {
    Object.assign(sel, { kind, type, first: null, item: null });
    desk.querySelectorAll(".pbtn,.lbtn").forEach((b) => b.classList.toggle("on", (kind === "part" && b.dataset.p === type) || (kind === "clip" && b.dataset.t === type) || (kind === "wire" && b === wb)));
    const multi = kind === "part" && type && (W.PARTS[type].pins || ["Q", "REG"].includes(W.PARTS[type].kind));
    hint(kind === "clip" ? `点面包板上的孔，把“${W.TERMS[type]}”夹上去` : kind === "wire" ? "点跳线的第一头，再点第二头"
      : !type ? "选一个元件或夹子，再点面包板上的孔" : multi ? (["U", "IC"].includes(W.PARTS[type].kind) ? "点 f 行的孔放 1 脚（芯片骑在中间槽上，缺口朝左）" : `点最左边那只脚的孔（${W.PARTS[type].kind === "LC" ? "E+ E− S+ S−" : W.PARTS[type].pinout || "1 2 3"} 依次往右）`) : `点 ${W.PARTS[type].label} 的第一只脚要插的孔`);
    drawBoard();
  }
  svg.addEventListener("click", (e) => {
    const hole = e.target.closest(".hole"), part = e.target.closest(".part"), wire = e.target.closest(".wire"), clip = e.target.closest(".clip");
    if (hole && sel.kind) {
      const h = hole.dataset.h;
      try {
        if (sel.kind === "clip") { B.clip(sel.type, h); act("clip", sel.type, h); sel.kind = null; hint(`${W.TERMS[sel.type]} 夹在 ${h}`); }
        else if (sel.kind === "part" && W.pinHoles(sel.type, h)) { const pp = B.place(sel.type, h); act("place", sel.type, h); hint(`${W.PARTS[sel.type].label} 插在 ${pp.pins.join(" ")}`); }
        else if (!sel.first) { sel.first = h; hint(`第一头在 ${h}，再点第二头`); }
        else {
          if (sel.kind === "part") { B.place(sel.type, sel.first, h); act("place", sel.type, h); hint(`${W.PARTS[sel.type].label} 插在 ${sel.first}–${h}`); }
          else { B.wire(sel.first, h); act("wire", null, h); hint(`跳线 ${sel.first}–${h}`); }
          sel.first = null;
        }
      } catch (err) { hint(String(err.message), true); sel.first = null; }
      desk.querySelectorAll(".pbtn,.lbtn").forEach((b) => b.classList.toggle("on", false)); if (!sel.first) sel.kind = sel.kind === "clip" ? null : sel.kind;
      drawBoard(); return;
    }
    const it = (part && part.dataset.id) || (wire && wire.dataset.id) || (clip && clip.dataset.t);
    if (it) {
      Object.assign(sel, { kind: null, first: null, item: it });
      const pp = B.parts.find((q) => q.id === it), P = pp && W.PARTS[pp.type];
      if (P && P.kind === "SW") { pp.on = !pp.on; act("switch", pp.id, pp.on); hint(`开关 ${pp.on ? "合上" : "断开"}（再点一下切换）`); }
      else hint(P && P.kind === "LC" ? "选中称重传感器：用下面的按钮放砝码" : P && P.kind === "POT" ? "选中电位器：用下面的 ◀ ▶ 转旋钮" : P && (P.kind === "REG" || P.power) ? "选中：可以装 / 拆散热片" : "选中了：按“拔掉选中的”取下来");
      drawBoard(); drawSelTools();
    }
  });
  desk.querySelector("#bbDel").onclick = () => { if (!sel.item) return hint("先点选一个元件、跳线或夹子", true); if (W.TERMS[sel.item]) B.clip(sel.item, null); else B.remove(sel.item); sel.item = null; drawBoard(); };
  desk.querySelector("#bbCancel").onclick = () => pick(null, null);
  function drawSelTools() {
    const box = desk.querySelector("#bbSel"); box.innerHTML = "";
    const pp = B.parts.find((q) => q.id === sel.item); if (!pp) return;
    const P = W.PARTS[pp.type];
    const btn = (t, f) => { const b = el("button", "", t); b.onclick = () => { f(); drawBoard(); drawSelTools(); }; box.appendChild(b); };
    if (P.kind === "POT") { btn("◀◀", () => { pp.pos = Math.max(0, pp.pos - 0.1); act("pot", pp.id, pp.pos); }); btn("◀", () => { pp.pos = Math.max(0, +(pp.pos - 0.01).toFixed(3)); act("pot", pp.id, pp.pos); }); btn("▶", () => { pp.pos = Math.min(1, +(pp.pos + 0.01).toFixed(3)); act("pot", pp.id, pp.pos); }); btn("▶▶", () => { pp.pos = Math.min(1, pp.pos + 0.1); act("pot", pp.id, pp.pos); });
      btn("微调 −", () => { pp.pos = Math.max(0, +(pp.pos - 0.001).toFixed(4)); act("pot", pp.id, pp.pos); }); btn("微调 +", () => { pp.pos = Math.min(1, +(pp.pos + 0.001).toFixed(4)); act("pot", pp.id, pp.pos); });
      box.appendChild(el("span", "dim", `旋钮 ${(pp.pos * 100).toFixed(1)}%`)); }
    if (P.kind === "REG" || P.power) btn(pp.hs ? "拆散热片" : "装散热片", () => { pp.hs = !pp.hs; act("heatsink", pp.id, pp.hs); });
    if (P.kind === "LC") { box.appendChild(el("span", "dim", "砝码：")); for (const kg of WEIGHTS) btn((kg === pp.kg ? "● " : "") + (kg ? kg + " kg" : "空盘") + (kg > P.cap ? "（超载）" : ""), () => { B.load(pp.id, kg); act("load", pp.id, kg); }); }
    if (pp.dmg) box.appendChild(el("span", "bad", { open: "已损坏（断路）", bulged: "已鼓包", dead: "已烧坏" }[pp.dmg] + "：拔掉换新的"));
  }
  drawBoard();

  // ================================================================ instrument controls
  const step = (arr, v, d) => { let i = arr.findIndex((x) => Math.abs(x - v) < v * 1e-6); if (i < 0) i = arr.findIndex((x) => x > v); return arr[Math.max(0, Math.min(arr.length - 1, i + d))]; };
  sc.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => {
    const a = b.dataset.a, s = B.scope;
    if (/^v[12][+-]$/.test(a)) { const c = +a[1]; s.ch[c].vdiv = step(W.VDIVS, s.ch[c].vdiv, a[2] === "+" ? -1 : 1); }
    else if (/^o[12][+-]$/.test(a)) { const c = +a[1]; s.ch[c].off += (a[2] === "+" ? 0.5 : -0.5) * s.ch[c].vdiv; }
    else if (/^cp[12]$/.test(a)) { const c = +a[2]; s.ch[c].coup = s.ch[c].coup === "DC" ? "AC" : "DC"; }
    else if (/^px[12]$/.test(a)) { const c = +a[2]; s.ch[c].set = s.ch[c].set === 10 ? 1 : 10; }
    else if (a === "t+" || a === "t-") s.tdiv = step(W.TDIVS, s.tdiv, a === "t+" ? -1 : 1);
    else if (a === "ts") s.trig.src = s.trig.src === 1 ? 2 : 1;
    else if (a === "tsl") s.trig.slope = s.trig.slope === "rise" ? "fall" : "rise";
    else if (a === "tl+" || a === "tl-") s.trig.level += (a === "tl+" ? 0.2 : -0.2) * s.ch[s.trig.src].vdiv;
    else if (a === "t50") { const m = s.measure(s.trig.src); s.trig.level = m.mean; }
    else if (a === "meas") ui.meas = !ui.meas;
    else if (a === "xy") s.xy = !s.xy;
    else if (a === "run") { s.run = !s.run; s.single = null; }
    else if (a === "single") { s.single = "armed"; s.run = true; }
    else if (a === "fft") ui.fft = !ui.fft;
    else if (a === "cur") ui.cur = ui.cur ? null : { x1: -2, x2: 2, y1: 1, y2: -1, k: "x1", src: 2 };
    else if (a === "csrc" && ui.cur) ui.cur.src = ui.cur.src === 1 ? 2 : 1;
    else if (a === "csel" && ui.cur) ui.cur.k = { x1: "x2", x2: "y1", y1: "y2", y2: "x1" }[ui.cur.k];
    else if ((a === "c+" || a === "c-") && ui.cur) { const lim = ui.cur.k[0] === "x" ? 5 : 4; ui.cur[ui.cur.k] = Math.max(-lim, Math.min(lim, +(ui.cur[ui.cur.k] + (a === "c+" ? 0.1 : -0.1)).toFixed(2))); }
    else if (a === "auto") autoset();
    act("scope", a);
  }));
  function autoset() {              // like a scope's AUTO: pick V/div for 4–6 divisions, a few periods across, trigger CH1 at 50 %
    const s = B.scope; s.tdiv = W.TDIVS.find((t) => t * 10 >= 2.5 / Math.max(1, B.gen.freq)) || W.TDIVS[W.TDIVS.length - 1];
    for (const c of [1, 2]) {
      s.ch[c].off = 0; s.ch[c].vdiv = 10;
      for (let k = 0; k < 4; k++) { s.acquire(); const m = s.measure(c); const v = W.VDIVS.find((x) => x * 5 >= m.vpp) || 10; if (v === s.ch[c].vdiv) break; s.ch[c].vdiv = v; }
    }
    s.trig.src = 1; s.trig.level = 0;
  }
  gn.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => {
    const a = b.dataset.g, G = B.gen;
    if (["sine", "square", "tri"].includes(a)) G.wave = a;
    else if (a === "setf") { const v = parseFloat($g("gFi").value) * +$g("gFu").value; if (v > 0 && v <= W.GEN.maxF) G.freq = v; else genMsg("频率 1 mHz – 20 MHz"); }
    else if (a === "f+" || a === "f-") G.freq = Math.max(0.001, G.freq + (a === "f+" ? 1 : -1) * +$g("gStep").value * 1000);
    else if (a === "seta") { const v = parseFloat($g("gAi").value), o = parseFloat($g("gOi").value) || 0; if (v > 0 && v <= W.GEN.maxVpp) G.vpp = v; G.offset = o; }
    else if (a === "out") G.on = !G.on;
    act("gen", a); syncGen();
  }));
  function genMsg(t) { $g("gOv").textContent = t; }
  function syncGen() { $g("gFi").value = +(B.gen.freq / +$g("gFu").value).toPrecision(7); $g("gAi").value = B.gen.vpp; $g("gOi").value = B.gen.offset; }
  syncGen();
  mm.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => {
    const a = b.dataset.m, M = B.dmm, rs = M.mode === "OHM" ? W.DMM.ranges_ohm : M.mode === "DCA" || M.mode === "ACA" ? W.DMMI.ranges_a : W.DMM.ranges_v;
    if (["ACV", "DCV", "OHM", "DCA", "ACA"].includes(a)) { M.mode = a; M.range = "AUTO"; }
    else if (a === "jackV" || a === "jackA") M.jack = a === "jackA" ? "mA" : "V";
    else if (a === "fuse") { if (M.fuse) return msg("保险丝是好的"); B.replaceFuse(); msg("换上了新保险丝（记进实验记录）"); }
    else if (a === "auto") M.range = "AUTO";
    else { const cur = M.range === "AUTO" ? (M.read().range || rs[0]) : M.range; const i = rs.indexOf(cur); M.range = rs[Math.max(0, Math.min(rs.length - 1, i + (a === "r+" ? 1 : -1)))]; }
    act("dmm", a);
  }));

  ps.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => {
    const a = b.dataset.p, P = B.ps;
    const m = /^([vi])([12])([+-])$/.exec(a);
    if (m) { const c = P.ch[+m[2]], k = m[1], d = (m[3] === "+" ? 1 : -1) * (k === "v" ? 0.1 : 0.01); c[k] = Math.max(0, Math.min(k === "v" ? W.SUPPLY.vmax : W.SUPPLY.imax, +(c[k] + d).toFixed(3))); }
    else if (/^set[12]$/.test(a)) { const c = +a[3], v = parseFloat($p("pVs" + c).value), i = parseFloat($p("pIs" + c).value); if (v >= 0 && v <= 30) P.ch[c].v = v; if (i > 0 && i <= 3) P.ch[c].i = i; }
    else if (a === "out") P.on = !P.on;
    act("ps", a, JSON.stringify(P.ch)); syncPs();
  }));
  function syncPs() { for (const c of [1, 2]) { $p("pVs" + c).value = B.ps.ch[c].v; $p("pIs" + c).value = B.ps.ch[c].i; } }
  syncPs();
  acb.querySelector("#xOn").onclick = () => { B.ac.on = !B.ac.on; act("ac", B.ac.on); };

  // ================================================================ right: tasks, data table, curve
  const taskBox = el("div", "lab-tasks bn-tasks"), dataBox = el("div", "bn-data"), msgBox = el("div", "bn-msg");
  right.append(taskBox, dataBox, msgBox);
  if (S.schSvg) { const sb = el("details", "bn-sch", `<summary>原理图</summary>${S.schSvg}`); sb.open = true; right.insertBefore(sb, taskBox); }
  dataBox.innerHTML = `<h4>数据表 · 扫频（CH2 = 电阻两端电压 ∝ 电流）</h4>
    <div class="krow"><button id="dRec">记录这一点</button><span class="dim">记录时自动填频率和 CH2 伏/格，峰峰值自己从屏上读、自己填</span></div>
    <table class="dt"><thead><tr><th>#</th><th>f</th><th>伏/格</th><th>CH2 Vpp（读数）</th><th></th></tr></thead><tbody id="dRows"></tbody></table>
    <canvas id="dPlot" width="520" height="210"></canvas>
    <h4>结果</h4><div class="krow"><label>f0 <input id="rF0" size="7"> Hz</label><label>f<sub>L</sub> <input id="rFl" size="7"></label><label>f<sub>H</sub> <input id="rFh" size="7"></label><label>Q <input id="rQ" size="4"></label></div>
    <div class="krow"><button id="rChk">核对结果</button><button id="rRep">生成并保存实验报告</button></div><div id="rOut" class="dim"></div>`;
  const $d = (id) => dataBox.querySelector("#" + id);
  const rows = [];
  $d("dRec").onclick = () => {
    if (!B.gen.on) return msg("信号源没打开", true);
    const r = { f: B.gen.freq, vdiv: B.scope.ch[2].vdiv, set: B.scope.ch[2].set, probe: B.scope.probe(2), vpp: null, ok: null };
    rows.push(r); drawRows(); const inp = dataBox.querySelector(`#dRows tr:last-child input`); if (inp) inp.focus();
  };
  function truthVpp(r) {             // what the screen should show for CH2 at this point (real × channel setting ÷ probe)
    return B.gen.vpp * W.cabs(B.solve(r.f).V(B.clips.ch2) || W.C(0)) * r.set / r.probe;
  }
  function drawRows() {
    const tb = $d("dRows"); tb.innerHTML = "";
    rows.forEach((r, i) => {
      const tr = el("tr", r.ok === false ? "bad" : r.ok ? "ok" : "", `<td>${i + 1}</td><td>${fmtF(r.f)}</td><td>${fmtDiv(r.vdiv)}</td><td><input size="7" value="${r.vpp ?? ""}"> V</td><td>${r.ok == null ? "" : r.ok ? "✓" : "✗ " + r.why}</td>`);
      tr.querySelector("input").onchange = (e) => {
        const v = parseFloat(e.target.value); r.vpp = Number.isFinite(v) ? v : null;
        if (r.vpp != null && B.clips.ch2) {
          const want = truthVpp(r), tol = B.scope.tolerance(2, want), divs = want / r.vdiv;
          r.ok = Math.abs(r.vpp - want) <= tol && divs <= 8 && divs >= 2;
          r.why = divs > 8 ? "那时波形超出屏幕（削顶），换大一档伏/格再读" : divs < 2 ? "那时波形不到 2 格，读数分辨力太差，换小一档伏/格" : `和屏上不符（容差 ±${(tol * 1000).toFixed(0)} mV）`;
        }
        act("row", i); drawRows();
      };
      tb.appendChild(tr);
    });
    plot();
  }
  function plot() {
    const c = $d("dPlot"), q = c.getContext("2d"); q.clearRect(0, 0, c.width, c.height);
    const pts = rows.filter((r) => r.vpp != null).sort((a, b) => a.f - b.f);
    q.fillStyle = "#fff"; q.fillRect(0, 0, c.width, c.height); q.strokeStyle = "#e3e7eb"; q.lineWidth = 1;
    for (let i = 0; i <= 10; i++) { q.beginPath(); q.moveTo(40 + i * 46, 10); q.lineTo(40 + i * 46, 180); q.stroke(); }
    for (let i = 0; i <= 5; i++) { q.beginPath(); q.moveTo(40, 10 + i * 34); q.lineTo(500, 10 + i * 34); q.stroke(); }
    q.fillStyle = "#56636e"; q.font = "11px sans-serif"; q.fillText("Vpp", 4, 14); q.fillText("f", 505, 184);
    if (pts.length < 2) { q.fillText("记录并填好两点以上，这里画幅频曲线", 120, 100); return; }
    const f0 = pts[0].f, f1 = pts[pts.length - 1].f, vm = Math.max(...pts.map((p) => p.vpp)) * 1.1;
    const X = (f) => 40 + 460 * Math.log(f / f0) / Math.log(f1 / f0 || 2), Y = (v) => 180 - 170 * v / vm;
    q.strokeStyle = "#21b5d6"; q.lineWidth = 2; q.beginPath(); pts.forEach((p, i) => (i ? q.lineTo(X(p.f), Y(p.vpp)) : q.moveTo(X(p.f), Y(p.vpp)))); q.stroke();
    q.fillStyle = "#127d97"; for (const p of pts) { q.beginPath(); q.arc(X(p.f), Y(p.vpp), 3.2, 0, 7); q.fill(); }
    const pk = Math.max(...pts.map((p) => p.vpp)); q.strokeStyle = "#d0352b"; q.setLineDash([4, 4]); q.beginPath(); q.moveTo(40, Y(pk / Math.SQRT2)); q.lineTo(500, Y(pk / Math.SQRT2)); q.stroke(); q.setLineDash([]);
    q.fillStyle = "#d0352b"; q.fillText("峰值 × 0.707（−3 dB）", 330, Y(pk / Math.SQRT2) - 4);
    q.fillStyle = "#56636e"; q.fillText(fmtF(f0), 34, 198); q.fillText(fmtF(f1), 440, 198);
  }
  // theory with the real parts in the circuit: f0 = 1/(2π√LC); Q = (1/R_total)√(L/C), R_total = R + R_L + 50 Ω
  function circuitTruth() {
    const ps = Object.fromEntries(["R", "L", "C"].map((k) => [k, B.parts.find((p) => W.PARTS[p.type].kind === k)]));
    if (!ps.R || !ps.L || !ps.C) return null;
    const L = B.real[ps.L.type], Cc = B.real[ps.C.type], R = B.real[ps.R.type], rl = B.dcr[ps.L.type], Rt = R + rl + W.GEN.rs;
    const f0 = 1 / (2 * Math.PI * Math.sqrt(L * Cc)), Q = Math.sqrt(L / Cc) / Rt;
    return { f0, Q, bw: f0 / Q, fl: f0 * (Math.sqrt(1 + 1 / (4 * Q * Q)) - 1 / (2 * Q)), fh: f0 * (Math.sqrt(1 + 1 / (4 * Q * Q)) + 1 / (2 * Q)), Rt, R, L, C: Cc, rl };
  }
  const res = { checked: null, report: null };
  $d("rChk").onclick = () => {
    const t = circuitTruth(); if (!t) return msg("电路里要有 R、L、C 各一个", true);
    const f0 = +$d("rF0").value, fl = +$d("rFl").value, fh = +$d("rFh").value, Q = +$d("rQ").value;
    const okF0 = Math.abs(f0 - t.f0) / t.f0 <= 0.01, okFl = Math.abs(fl - t.fl) / t.fl <= 0.02, okFh = Math.abs(fh - t.fh) / t.fh <= 0.02, okQ = Math.abs(Q - t.Q) / t.Q <= 0.06;
    const okQ2 = Math.abs(Q - f0 / Math.max(1e-9, fh - fl)) / Math.max(Q, 1e-9) <= 0.03;
    res.checked = { okF0, okFl, okFh, okQ: okQ && okQ2, t };
    $d("rOut").innerHTML = `f0 ${okF0 ? "✓" : "✗（差 " + ((f0 / t.f0 - 1) * 100).toFixed(1) + "%）"} · f<sub>L</sub> ${okFl ? "✓" : "✗"} · f<sub>H</sub> ${okFh ? "✓" : "✗"} · Q ${okQ && okQ2 ? "✓" : "✗（Q = f0 / (f<sub>H</sub> − f<sub>L</sub>)）"}` +
      (okF0 && okQ ? `<br>理论（用你盒里元件的实际值，示例值）：f0 = ${t.f0.toFixed(0)} Hz，Q = ${t.Q.toFixed(2)}；总电阻 = R ${t.R.toFixed(1)} + 电感直流电阻 ${t.rl.toFixed(1)} + 信号源内阻 50 Ω` : "");
    act("check");
  };
  $d("rRep").onclick = () => {
    if (!res.checked) return msg("先核对结果", true);
    const c = res.checked, okRows = rows.filter((r) => r.ok).length;
    res.report = { "实验": S.title, "电路": B.parts.map((p) => W.PARTS[p.type].label).join(" + "), "记录点数": rows.length, "读数核对通过": okRows,
      "f0 / Hz": +$d("rF0").value, "fL / Hz": +$d("rFl").value, "fH / Hz": +$d("rFh").value, "Q": +$d("rQ").value,
      "判定": c.okF0 && c.okFl && c.okFh && c.okQ && okRows >= 10 ? "合格" : "不合格", "日期": new Date().toISOString().slice(0, 10) };
    root.WQLABREC.save(S.item, { scene: S.id, task: "report", text: "实验报告", values: { ...res.report, rows: rows.map((r) => ({ f: r.f, vdiv: r.vdiv, vpp: r.vpp, ok: r.ok })) }, complete: res.report["判定"] === "合格" }).catch(() => {});
    msg(`实验报告已保存：${res.report["判定"]}`, res.report["判定"] !== "合格");
  };
  const msg = (t, bad) => { msgBox.textContent = t; msgBox.classList.toggle("bad", !!bad); };

  // ================================================================ tasks
  const st = { done: {} };
  const trans = (f) => { const ch2 = B.clips.ch2; if (!ch2) return null; return W.cabs(B.solve(f).V(ch2) || W.C(0)); };
  function seriesRLC() {          // CH2 must measure the resistor's current: compare the transfer with the series formula
    const t = circuitTruth(); if (!t || !B.clips.genOut) return false;
    for (const k of [0.5, 1, 2]) {
      const f = t.f0 * k, w = 2 * Math.PI * f, want = t.R / Math.hypot(t.Rt, w * t.L - 1 / (w * t.C)), got = trans(f);
      if (got == null || Math.abs(got - want) > 0.01 * want + 1e-4) return false;
    }
    return true;
  }
  const atRail = (h) => h && /^(TN|BN)/.test(h);
  const CH = {
    parts: () => ["R", "L", "C"].every((k) => B.parts.some((p) => W.PARTS[p.type].kind === k && p.type === S.circuit[k])),
    gen: () => !!B.clips.genOut && atRail(B.clips.genGnd),
    ch1: () => !!B.clips.ch1 && B.nets()(B.clips.ch1) === B.nets()(B.clips.genOut) && atRail(B.clips.ch1g),
    ch2: () => seriesRLC() && atRail(B.clips.ch2g),
    genset: () => B.gen.on && B.gen.wave === "sine" && Math.abs(B.gen.vpp - 2) < 1e-9 && !B.genStatus().overload,
    scope: () => { const a = B.scope.last; if (!a || !a.trig || B.scope.xy) return false; const m1 = B.scope.measure(1), m2 = B.scope.measure(2); return !m1.clip && !m2.clip && m2.divs >= 2; },
    sweep: () => { const t = circuitTruth(); if (!t) return false; const ok = rows.filter((r) => r.ok); return ok.length >= 10 && ok.some((r) => r.f <= t.f0 * 0.6) && ok.some((r) => r.f >= t.f0 * 1.6) && ok.some((r) => Math.abs(r.f / t.f0 - 1) <= 0.03); },
    xy: () => B.scope.xy && ui.xyPhaseOk,
    result: () => res.checked && res.checked.okF0 && res.checked.okFl && res.checked.okFh && res.checked.okQ,
    report: () => res.report && res.report["判定"] === "合格",
  };
  let GEN = null;
  if (S.record && root.WQBENCHGEN) { GEN = root.WQBENCHGEN.mount({ B, S, ui, act: (...x) => act(...x), msg: (...x) => msg(...x) }); dataBox.innerHTML = ""; dataBox.appendChild(GEN.el); }
  const check = (name) => (GEN && GEN.CH[name]) || CH[name];
  function drawTasks() {
    const cur = S.tasks.findIndex((t) => !st.done[t.id]), n = S.tasks.filter((t) => st.done[t.id]).length;
    taskBox.innerHTML = `<h3>${S.title}<span>${n} / ${S.tasks.length}</span></h3><ol>` + S.tasks.map((t, i) => `<li class="${st.done[t.id] ? "done" : i === cur ? "cur" : ""}"><b>${t.text}</b>${i === cur ? `<small>${t.hint || ""}</small>` : ""}</li>`).join("") + "</ol>";
  }
  function evalTasks() {
    let ch = false;
    for (const t of S.tasks) if (!st.done[t.id] && check(t.check) && check(t.check)()) { st.done[t.id] = true; ch = true; root.WQLABREC.save(S.item, { scene: S.id, task: t.id, text: t.text, complete: S.tasks.every((x) => st.done[x.id]) }).catch(() => {}); }
    if (ch) drawTasks();
  }
  drawTasks();
  const acts = [];
  function act(kind, a, b) { acts.push({ t: Date.now(), kind, a, b }); }

  // ================================================================ teacher faults, docs, bar
  bar.innerHTML = `<b>${S.title}</b><span class="dim">元件实际值${S.record ? "、器件参数" : "、电感直流电阻"}、仪器噪声为示例值</span>`;
  const bt = el("button", "vb", "老师：注入故障"), bd = el("button", "vb", "实验资料"); bar.append(bt, bd);
  if (S.record) bt.style.display = "none";            // the RLC faults below belong to E1-4
  const dlg = el("dialog", "lab-docs", `<form method="dialog"><button class="x">关闭</button></form><h2>老师：注入故障</h2>
    <p><button data-f="open">电容内部断路</button>（换上的电容是坏的：谐振峰没了）</p>
    <p><button data-f="loose">电感一只脚接触不良</button>（面包板孔松：波形时有时无）</p>
    <p><button data-f="probe">CH2 探头开关拨到 ×1</button>（示波器通道还是 ×10：读数大十倍）</p><p><button data-f="clear">全部恢复</button></p>`);
  document.body.appendChild(dlg); bt.onclick = () => dlg.showModal();
  dlg.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => {
    const f = b.dataset.f, find = (k) => B.parts.find((p) => W.PARTS[p.type].kind === k);
    if (f === "open" && find("C")) B.faults.openPart = find("C").id;
    if (f === "loose" && find("L")) B.faults.looseLeg = find("L").id;
    if (f === "probe") B.faults.probe2 = 1;
    if (f === "clear") B.faults = { openPart: null, loose: null, probe2: null, looseLeg: null };
    dlg.close();
  }));
  const docs = el("dialog", "lab-docs", `<form method="dialog"><button class="x">关闭</button></form>${S.docs || ""}`); document.body.appendChild(docs); bd.onclick = () => docs.showModal();

  // ================================================================ draw loop
  let tick = 0, last = 0;
  function frame(now) {
    if (now - last > 90) {
      last = now; tick++;
      if (B.faults.looseLeg) B.faults.openPart = (Math.sin(now / 370) + Math.sin(now / 910)) > 0.6 ? B.faults.looseLeg : null;   // the leg makes and breaks contact
      const rdt = Math.min(0.5, (now - (ui.lastT || now)) / 1000 || 0.09); ui.lastT = now;
      if (B.scope.run) B.scope.acquire(); else if (B.tranNeeded()) B.advance(Math.max(1e-3, B.scope.tdiv * 2), Math.max(1e-6, B.scope.tdiv / 50), []);
      ledCurrents();
      B.slow(rdt); for (const P of root.WQBENCHPLUGINS || []) if (P.frame) P.frame(rdt);
      ui.evN = ui.evN || 0;
      while (ui.evN < B.events.length) event(B.events[ui.evN++]);
      if (tick % 3 === 0) drawBoard();
      drawScope(); drawPanels(); evalTasks();
    }
    requestAnimationFrame(frame);
  }
  function ledCurrents() {
    const sim = B._sim, w = B._win; ui.ledI = {};
    if (!sim || !w) return;
    sim.stress.forEach((st, i) => { if (st.kind === "D" && W.PARTS[st.p.type].led) ui.ledI[st.p.id] = Math.abs(w.acc[i].a); });
  }
  const evBox = el("div", "bn-events"); left.appendChild(evBox);
  function event(e) {
    const d = el("div", "ev " + e.kind, `⚠ ${e.text}`); evBox.prepend(d); setTimeout(() => d.classList.add("old"), 6000);
    while (evBox.children.length > 4) evBox.lastChild.remove();
    act("event", e.kind, e.text);
    root.WQLABREC.save(S.item, { scene: S.id, task: "event", text: e.text, values: { kind: e.kind, part: e.part || "" }, complete: false }).catch(() => {});
    drawBoard(); drawSelTools();
  }
  function drawScope() {
    const s = B.scope, a = s.last, Wc = cv.width, Hc = cv.height;
    g.fillStyle = "#050a0e"; g.fillRect(0, 0, Wc, Hc);
    g.strokeStyle = "rgba(120,150,170,.28)"; g.lineWidth = 1;
    for (let i = 0; i <= 10; i++) { g.beginPath(); g.moveTo(i * Wc / 10 + .5, 0); g.lineTo(i * Wc / 10 + .5, Hc); g.stroke(); }
    for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, i * Hc / 8 + .5); g.lineTo(Wc, i * Hc / 8 + .5); g.stroke(); }
    g.strokeStyle = "rgba(160,190,210,.45)";
    for (let i = 0; i <= 50; i++) { const x = i * Wc / 50; g.beginPath(); g.moveTo(x, Hc / 2 - 4); g.lineTo(x, Hc / 2 + 4); g.stroke(); }
    for (let i = 0; i <= 40; i++) { const y = i * Hc / 40; g.beginPath(); g.moveTo(Wc / 2 - 4, y); g.lineTo(Wc / 2 + 4, y); g.stroke(); }
    if (!a) return;
    const col = { 1: "#f2d22e", 2: "#29c6ea" };
    g.lineWidth = 1.6; g.shadowBlur = 6;
    if (s.xy) {
      const v1 = a.ch[1].v, v2 = a.ch[2].v; g.strokeStyle = "#7ef07a"; g.shadowColor = "#7ef07a"; g.beginPath();
      for (let i = 0; i < v1.length; i++) { const x = Wc / 2 + (v1[i] + s.ch[1].off) / s.ch[1].vdiv * Wc / 10, y = Hc / 2 - (v2[i] + s.ch[2].off) / s.ch[2].vdiv * Hc / 8; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    } else {
      for (const c of [1, 2]) {
        if (!s.ch[c].on || !a.ch[c].connected) continue;
        const v = a.ch[c].v; g.strokeStyle = col[c]; g.shadowColor = col[c]; g.beginPath();
        for (let i = 0; i < v.length; i++) { const x = i / (v.length - 1) * Wc, y = Hc / 2 - (v[i] + s.ch[c].off) / s.ch[c].vdiv * Hc / 8; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      g.shadowBlur = 0;
      const ty = Hc / 2 - (s.trig.level + s.ch[s.trig.src].off) / s.ch[s.trig.src].vdiv * Hc / 8;
      g.fillStyle = "#ff8a3d"; g.beginPath(); g.moveTo(Wc, ty); g.lineTo(Wc - 9, ty - 5); g.lineTo(Wc - 9, ty + 5); g.fill();
      for (const c of [1, 2]) { const y = Hc / 2 - s.ch[c].off / s.ch[c].vdiv * Hc / 8; g.fillStyle = col[c]; g.fillRect(0, y - 5, 10, 10); g.fillStyle = "#000"; g.font = "bold 9px sans-serif"; g.fillText(c, 2, y + 4); }
    }
    g.shadowBlur = 0;
    if (ui.fft && !s.xy) {                     // spectrum of CH1 (or CH2 if CH1 is not connected), 10 dB/div, top = +20 dBV
      const c = a.ch[1].connected ? 1 : 2, F = s.fft(c), fmax = F.df * F.mag.length;
      g.strokeStyle = "#ff6ad5"; g.lineWidth = 1.2; g.beginPath();
      for (let k = 1; k < F.mag.length; k++) { const x = k / F.mag.length * Wc, db = 20 * Math.log10(F.mag[k] + 1e-9), y = (20 - db) / 10 * Hc / 8; k > 1 ? g.lineTo(x, Math.min(Hc, y)) : g.moveTo(x, Math.min(Hc, y)); }
      g.stroke(); g.fillStyle = "#ff6ad5"; g.font = "11px monospace"; g.fillText(`FFT CH${c}  0 – ${fmtF(fmax)}  10 dB/div（顶 +20 dBV）`, 8, 34);
      const th = B.gen.on ? s.thd(c) : null; if (th) g.fillText(`THD ${(th.thd * 100).toFixed(2)} %`, 8, 48);
    }
    if (ui.cur && !s.xy) {
      const X = (d) => Wc / 2 + d * Wc / 10, Y = (d) => Hc / 2 - d * Hc / 8;
      g.setLineDash([5, 4]); g.lineWidth = 1;
      for (const k of ["x1", "x2"]) { g.strokeStyle = ui.cur.k === k ? "#fff" : "#aaa"; g.beginPath(); g.moveTo(X(ui.cur[k]), 0); g.lineTo(X(ui.cur[k]), Hc); g.stroke(); }
      for (const k of ["y1", "y2"]) { g.strokeStyle = ui.cur.k === k ? "#fff" : "#aaa"; g.beginPath(); g.moveTo(0, Y(ui.cur[k])); g.lineTo(Wc, Y(ui.cur[k])); g.stroke(); }
      g.setLineDash([]);
      const c = ui.cur.src || 2, r = s.cursors(c, ui.cur.x1, ui.cur.x2, ui.cur.y1, ui.cur.y2);
      g.fillStyle = "#fff"; g.font = "11px monospace"; g.fillText(`ΔT ${fmtT(r.dt)}  1/ΔT ${r.f ? fmtF(r.f) : "—"}  ΔV(CH${c}) ${fmtV(r.dv)}`, 8, Hc - 26);
      ui.curRead = r;
    }
  }
  function drawPanels() {
    const s = B.scope, a = s.last;
    $s("sTrig").textContent = s.single === "armed" ? "单次：等待触发" : s.single === "done" ? "单次：已捕获（STOP）" : !a ? "" : a.trig ? "T'D 已触发" : "AUTO 未触发"; $s("sTrig").className = a && a.trig ? "ok" : "bad";
    $s("kSgl").classList.toggle("on", !!s.single); $s("kFft").classList.toggle("on", ui.fft); $s("kCur").classList.toggle("on", !!ui.cur); $s("kCsel").textContent = ui.cur ? ui.cur.k.toUpperCase() : "X1"; $s("kCsrc").textContent = "CH" + (ui.cur ? ui.cur.src || 2 : 2);
    $s("sTb").textContent = `${fmtT(s.tdiv)}/div`;
    $s("sC1").textContent = `CH1 ${fmtDiv(s.ch[1].vdiv)}/div ${s.ch[1].coup} ×${s.ch[1].set}`; $s("sC2").textContent = `CH2 ${fmtDiv(s.ch[2].vdiv)}/div ${s.ch[2].coup} ×${s.ch[2].set}`;
    $s("sTl").textContent = `触发 CH${s.trig.src} ${s.trig.slope === "rise" ? "↑" : "↓"} ${fmtV(s.trig.level)}`;
    $s("kV1").textContent = fmtDiv(s.ch[1].vdiv); $s("kV2").textContent = fmtDiv(s.ch[2].vdiv); $s("kT").textContent = fmtT(s.tdiv);
    $s("kCp1").textContent = s.ch[1].coup; $s("kCp2").textContent = s.ch[2].coup; $s("kPx1").textContent = "探头 ×" + s.ch[1].set; $s("kPx2").textContent = "探头 ×" + s.ch[2].set;
    $s("kTs").textContent = "源 CH" + s.trig.src; $s("kTsl").textContent = s.trig.slope === "rise" ? "上升沿" : "下降沿"; $s("kTl").textContent = fmtV(s.trig.level);
    $s("kMeas").classList.toggle("on", ui.meas); $s("kXy").classList.toggle("on", s.xy); $s("kRun").textContent = s.run ? "RUN" : "STOP"; $s("kRun").classList.toggle("stop", !s.run);
    if (a && ui.meas) {
      const m = [1, 2].map((c) => (a.ch[c].connected ? s.measure(c) : null)), ph = s.phase();
      ui.xyPhaseOk = ph != null && Math.abs(ph) < 3 && a.trig;
      const v = (mm, c) => (!mm ? "—" : mm.clip ? `<b class="bad">&gt;${fmtV(8 * s.ch[c].vdiv)}</b>` : fmtV(mm.vpp));
      $s("sMeas").innerHTML = `<span class="c1">Vpp ${v(m[0], 1)}</span><span class="c1">f ${m[0] && m[0].freq && a.trig ? fmtF(m[0].freq) : "—"}</span><span class="c2">Vpp ${v(m[1], 2)}</span><span>相位 CH2−CH1 ${ph == null || !a.trig ? "—" : ph.toFixed(1) + "°"}</span>`;
    } else $s("sMeas").innerHTML = "";
    const G = B.gen, gs = B.genStatus();
    $g("gWave").textContent = { sine: "∿ SINE", square: "⊓ SQUARE", tri: "⋀ RAMP" }[G.wave] + (G.on ? "　● OUTPUT" : "　○ 输出关");
    $g("gF").textContent = fmtF(G.freq); $g("gA").textContent = `AMPL ${G.vpp.toFixed(3)} Vpp`; $g("gO").textContent = `OFST ${G.offset.toFixed(3)} V`;
    $g("gOv").textContent = gs.overload ? "⚠ 输出过载：输出端被短路到地" : ""; $g("gOut").classList.toggle("on", G.on);
    const r = B.dmm.read();
    $m("mV").textContent = r.text; $m("mV").classList.toggle("ol", !!r.over);
    $m("mR").textContent = B.dmm.range === "AUTO" ? "AUTO" : "MANU";
    const isA = B.dmm.mode === "DCA" || B.dmm.mode === "ACA";
    $m("mU").textContent = { ACV: "V AC", DCV: "V DC", OHM: "Ω", DCA: "mA DC", ACA: "mA AC" }[B.dmm.mode] + (r.range ? ` · 量程 ${B.dmm.mode === "OHM" ? r.range + " Ω" : isA ? r.range * 1000 + " mA" : r.range + " V"}` : "") + (r.warn ? " · " + r.warn : "") + (B.dmm.fuse ? "" : " · 保险丝断");
    $m("mJV").classList.toggle("on", B.dmm.jack === "V"); $m("mJA").classList.toggle("on", B.dmm.jack === "mA");
    ui.dmmRead = r;
    if (INST.includes("ps")) {
      for (const c of [1, 2]) {
        const rd = B.ps.read[c], on = B.ps.on && (B.clips["ps" + c + "p"] || B.clips["ps" + c + "n"]);
        $p("pV" + c).textContent = (B.ps.on ? (on ? rd.v : B.ps.ch[c].v) : 0).toFixed(2); $p("pI" + c).textContent = (B.ps.on && on ? Math.abs(rd.i) : 0).toFixed(3);
        $p("pCV" + c).classList.toggle("on", B.ps.on && !(on && rd.cc)); $p("pCC" + c).classList.toggle("on", B.ps.on && on && rd.cc);
      }
      $p("pOut").classList.toggle("on", B.ps.on);
    }
    if (INST.includes("ac")) acb.querySelector("#xOn").classList.toggle("on", B.ac.on);
  }
  requestAnimationFrame(frame);
  root.WQLAB = { B, rows, res, st, CH, GEN, check, autoset, circuitTruth, truthVpp, ui, drawBoard, S, LAB, event };
  return root.WQLAB;
}

root.WQBENCHUI = { boot };
})(typeof window !== "undefined" ? window : globalThis);
