// WenQuest WQ-TP teach pendant (第 212 轮): the operator's pendant for the WQ-CR5, driving a WQROBOT.Robot (robot.js).
//
//   const tp = WQTPUI.mount(element, robot, { onEvent })
//
// Hardware around the screen: emergency stop, mode key switch (T1 / T2 / AUTO), 3-position enable switch (hold the bar
// on the left, or hold the space bar), jog keys ±1…±6, speed ±, servo on, reset, start, hold, step. Touch screen tabs:
// jog, program, points, I/O, alarms, settings. Our own design.
(function (root) {
"use strict";
const N = root.WQROBOT;
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const f2 = v => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);

function mount(host, r, opts = {}) {
  host.classList.add("wqtp"); host.innerHTML = "";
  const body = el("div", "tp-body"); host.appendChild(body);
  // top strip: brand, mode key, e-stop
  const top = el("div", "tp-top"); body.appendChild(top);
  top.appendChild(el("div", "tp-brand", "<b>WQ-TP</b><span>问渠示教器</span>"));
  const modeSw = el("div", "tp-key"); top.appendChild(modeSw);
  const MODES = [["T1", "手动低速"], ["T2", "手动高速"], ["AUTO", "自动"]];
  modeSw.innerHTML = `<div class="tp-key-dial"><i></i></div><div class="tp-key-labels">${MODES.map(([k, l]) => `<span data-m="${k}">${k}<small>${l}</small></span>`).join("")}</div>`;
  modeSw.querySelectorAll("span").forEach(s => s.onclick = () => r.setMode(s.dataset.m));
  const es = el("button", "tp-estop", "<span>急停</span>"); top.appendChild(es);
  es.onclick = () => r.setEstop(!r.estop);

  const mid = el("div", "tp-mid"); body.appendChild(mid);
  // enable bar (left)
  const en = el("div", "tp-enable", "<span>使<br>能</span><small>按住</small>"); mid.appendChild(en);
  const enOn = v => { r.setEnable(v); en.classList.toggle("on", v); };
  en.onpointerdown = e => { e.preventDefault(); en.setPointerCapture(e.pointerId); enOn(true); };
  en.onpointerup = en.onpointercancel = () => enOn(false);
  // screen
  const scr = el("div", "tp-screen"); mid.appendChild(scr);
  const head = el("div", "tp-head"); scr.appendChild(head);
  const tabs = el("div", "tp-tabs"); scr.appendChild(tabs);
  const pane = el("div", "tp-pane"); scr.appendChild(pane);
  const msg = el("div", "tp-msg"); scr.appendChild(msg);
  const TABS = [["jog", "点动"], ["prog", "程序"], ["pts", "点位"], ["io", "I/O"], ["alm", "报警"], ["set", "设置"]];
  let tab = "jog";
  TABS.forEach(([k, l]) => { const b = el("button", "tp-tab", l); b.dataset.t = k; b.onclick = () => { tab = k; build(); }; tabs.appendChild(b); });
  // jog keys (right)
  const jog = el("div", "tp-jog"); mid.appendChild(jog);
  const jogKeys = [];
  for (let i = 0; i < 6; i++) {
    const row = el("div", "tp-jrow");
    const m = el("button", "tp-jk", "−"), lab = el("span", "tp-jl", ""), p = el("button", "tp-jk", "+");
    const bind = (b, dir) => { b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); r.jogKey(i, dir, true); }; b.onpointerup = b.onpointercancel = () => r.jogKey(i, dir, false); };
    bind(m, -1); bind(p, 1);
    row.append(m, lab, p); jog.appendChild(row); jogKeys.push(lab);
  }
  const spd = el("div", "tp-jrow spd");
  const sm = el("button", "tp-jk sm", "V−"), sl = el("span", "tp-jl", ""), sp = el("button", "tp-jk sm", "V+");
  const STEPS = [1, 3, 5, 10, 25, 50, 75, 100];
  sm.onclick = () => { const k = STEPS.findIndex(v => v >= r.speed); r.speed = STEPS[Math.max(0, k - 1)]; r.emit(); };
  sp.onclick = () => { const k = STEPS.findIndex(v => v >= r.speed); r.speed = STEPS[Math.min(STEPS.length - 1, (r.speed >= STEPS[k] ? k + 1 : k))]; r.emit(); };
  spd.append(sm, sl, sp); jog.appendChild(spd);
  // bottom keys
  const bot = el("div", "tp-bot"); body.appendChild(bot);
  const key = (label, cls, fn) => { const b = el("button", "tp-bk " + cls, label); b.onclick = fn; bot.appendChild(b); return b; };
  const kServo = key("伺服上电", "servo", () => r.servoOn());
  key("复位", "reset", () => r.reset());
  key("单步", "step", () => r.start(true));
  key("暂停", "hold", () => r.hold());
  const kStart = key("开始", "start", () => r.start(false));

  // physical keyboard: space = enable
  const kd = e => { if (e.code === "Space" && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); if (!r.enable) enOn(true); } };
  const ku = e => { if (e.code === "Space") enOn(false); };
  if (opts.keyboard !== false) { addEventListener("keydown", kd); addEventListener("keyup", ku); }

  // ---------------- screen panes
  let editing = false;
  function build() {
    [...tabs.children].forEach(b => b.classList.toggle("on", b.dataset.t === tab));
    pane.innerHTML = "";
    if (tab === "jog") {
      pane.innerHTML = `<div class="tp-row"><span>坐标</span>${["JOINT", "BASE", "TOOL"].map(f => `<button class="tp-chip" data-f="${f}">${{ JOINT: "关节", BASE: "基座", TOOL: "工具" }[f]}</button>`).join("")}
        <span style="margin-left:14px">点动</span>${[0, 1, 0.1].map(s => `<button class="tp-chip" data-s="${s}">${s ? (s + (r.frame === "JOINT" ? "°" : " mm")) : "连续"}</button>`).join("")}</div>
        <div class="tp-grid"><div><h4>关节角 / °</h4><table class="tp-t" id="tpJ"></table></div><div><h4>工具点（基座坐标）</h4><table class="tp-t" id="tpC"></table></div></div>`;
      pane.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { r.frame = b.dataset.f; r.jog = null; build(); });
      pane.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { r.step = +b.dataset.s; build(); });
    } else if (tab === "prog") {
      const names = Object.keys(r.programs);
      pane.innerHTML = `<div class="tp-row"><span>程序</span><select id="tpPn">${names.map(n => `<option ${n === r.prog ? "selected" : ""}>${n}</option>`).join("")}</select>
        <button class="tp-chip" id="tpNew">新建</button><span class="tp-dim" id="tpRun"></span></div>
        <div class="tp-ed"><div class="tp-ln" id="tpLn"></div><textarea id="tpTx" spellcheck="false"></textarea></div>
        <div class="tp-dim small">指令：MOVJ P1 V50 · MOVL P2 V200 +X0 Y0 Z50 · WAIT DI1=ON T5 · SET DO1=ON · DELAY 0.5 · LABEL L1 · GOTO L1 · IF DI1=ON GOTO L1 · CALL 名字 · END</div>`;
      const tx = pane.querySelector("#tpTx");
      tx.value = r.programs[r.prog];
      tx.onfocus = () => { editing = true; }; tx.onblur = () => { editing = false; };
      tx.oninput = () => { if (r.run) { tx.value = r.programs[r.prog]; return; } r.programs[r.prog] = tx.value; lines(); };
      tx.onscroll = () => { pane.querySelector("#tpLn").scrollTop = tx.scrollTop; };
      pane.querySelector("#tpPn").onchange = e => { if (!r.run) { r.prog = e.target.value; r.pc = 0; build(); } };
      pane.querySelector("#tpNew").onclick = () => { const n = (prompt("程序名（字母、数字）") || "").toUpperCase().replace(/[^A-Z0-9_]/g, ""); if (n && !r.programs[n]) { r.programs[n] = ""; r.prog = n; build(); } };
      lines();
    } else if (tab === "pts") {
      pane.innerHTML = `<div class="tp-row"><span>点位名</span><input id="tpPt" class="tp-in" value="${nextName()}" size="5"><input id="tpNote" class="tp-in" placeholder="备注" size="14">
        <button class="tp-chip on" id="tpTeach">记录当前位置</button></div><div class="tp-scroll"><table class="tp-t pts" id="tpPts"></table></div>
        <div class="tp-dim small">“移到此点”要按住：手动方式同时按住使能。</div>`;
      pane.querySelector("#tpTeach").onclick = () => { const n = pane.querySelector("#tpPt").value.toUpperCase().replace(/^P/, "").replace(/[^A-Z0-9_]/g, ""); if (n) { r.teach(n, pane.querySelector("#tpNote").value); build(); } };
    } else if (tab === "io") {
      pane.innerHTML = `<div class="tp-grid"><div><h4>输入 DI</h4><div class="tp-io" id="tpDI"></div></div><div><h4>输出 DO（手动方式可点）</h4><div class="tp-io" id="tpDO"></div></div></div>`;
    } else if (tab === "alm") {
      pane.innerHTML = `<h4>当前报警</h4><div id="tpAl"></div><h4>履历</h4><div class="tp-scroll" id="tpHi"></div>`;
    } else if (tab === "set") {
      pane.innerHTML = `<h4>工具坐标（法兰坐标系，mm）</h4><div class="tp-row">${["X", "Y", "Z"].map((a, i) => `<label>${a} <input class="tp-in" data-k="${i}" value="${r.tool[i]}" size="6"></label>`).join("")}</div>
        <div class="tp-dim small">工具点决定直线运动和工具坐标点动绕哪个点转。标定工位用靶球：X 50、Y 0、Z 100。</div>
        <h4>负载（装在法兰上的东西）</h4><div class="tp-row"><label>质量 kg <input class="tp-in" data-p="kg" value="${r.payload.kg}" size="5"></label>${["X", "Y", "Z"].map((a, i) => `<label>重心 ${a} <input class="tp-in" data-c="${i}" value="${r.payload.com[i]}" size="5"></label>`).join("")}</div>
        <div class="tp-dim small">力矩监视按这里的负载算每个关节该用多大力矩；填错了，跑起来实测和模型对不上就报 E042 停机。</div>
        <h4>机器人</h4><div class="tp-dim">出厂编号 ${r.cfg.serial} · 运动学模型：${r.model ? "已写入标定补偿" : "名义参数"}</div>`;
      pane.querySelectorAll("[data-k]").forEach(i => i.onchange = () => { const v = +i.value; if (Number.isFinite(v)) { r.tool[+i.dataset.k] = v; r.emit(); } });
      pane.querySelectorAll("[data-p]").forEach(i => i.onchange = () => { const v = +i.value; if (Number.isFinite(v) && v >= 0) { r.payload.kg = v; r.emit(); } });
      pane.querySelectorAll("[data-c]").forEach(i => i.onchange = () => { const v = +i.value; if (Number.isFinite(v)) { r.payload.com[+i.dataset.c] = v; r.emit(); } });
    }
    refresh();
  }
  function nextName() { let k = 1; while (r.points[String(k)]) k++; return "P" + k; }
  function lines() {
    const ln = pane.querySelector("#tpLn"); if (!ln) return;
    const n = (r.programs[r.prog] || "").split("\n").length;
    const cur = r.run && r.run.name === r.prog ? r.pc : -1;
    ln.innerHTML = Array.from({ length: n }, (_, i) => `<div class="${i === cur ? "cur" : ""}">${i + 1}</div>`).join("");
  }
  function refresh() {
    const c = r.tcp();
    head.innerHTML = `<span class="m ${r.mode}">${r.mode}</span><span>速度 ${r.speed}%</span><span>${{ JOINT: "关节", BASE: "基座", TOOL: "工具" }[r.frame]}</span>
      <span class="${r.servo ? "ok" : "off"}">${r.servo ? "伺服 ON" : "伺服 OFF"}</span><span class="${r.enable ? "ok" : "off"}">${r.mode === "AUTO" ? "" : r.enable ? "使能" : "未使能"}</span>
      ${r.run ? `<span class="run">${r.run.name} · ${r.run.status}</span>` : ""}${r.estop ? `<span class="bad">急停</span>` : r.alarm ? `<span class="bad">报警 ${r.alarms[0].code}</span>` : ""}`;
    const labs = r.frame === "JOINT" ? ["J1", "J2", "J3", "J4", "J5", "J6"] : ["X", "Y", "Z", "Rx", "Ry", "Rz"];
    jogKeys.forEach((l, i) => l.textContent = labs[i]);
    sl.textContent = r.speed + "%";
    modeSw.querySelector(".tp-key-dial i").style.transform = `rotate(${{ T1: -40, T2: 0, AUTO: 40 }[r.mode]}deg)`;
    modeSw.querySelectorAll("span").forEach(s => s.classList.toggle("on", s.dataset.m === r.mode));
    es.classList.toggle("down", r.estop);
    kServo.classList.toggle("on", r.servo); kStart.classList.toggle("on", !!(r.run && !r.run.held));
    msg.textContent = r.alarm ? `${r.alarms[0].code} ${r.alarms[0].text}` : (r.msg || "");
    msg.classList.toggle("bad", r.alarm);
    if (tab === "jog") {
      pane.querySelector("#tpJ").innerHTML = r.q.map((v, i) => `<tr><th>J${i + 1}</th><td>${f2(v)}</td></tr>`).join("");
      pane.querySelector("#tpC").innerHTML = [["X", c.x], ["Y", c.y], ["Z", c.z], ["Rx", c.rx], ["Ry", c.ry], ["Rz", c.rz]].map(([k, v]) => `<tr><th>${k}</th><td>${f2(v)}</td></tr>`).join("");
      pane.querySelectorAll("[data-f]").forEach(b => b.classList.toggle("on", b.dataset.f === r.frame));
      pane.querySelectorAll("[data-s]").forEach(b => b.classList.toggle("on", +b.dataset.s === r.step));
    } else if (tab === "prog") {
      lines();
      const rr = pane.querySelector("#tpRun");
      const lr = r.run || r.lastRun;
      if (rr) rr.textContent = lr && lr.cycles && lr.cycles.length ? `上一循环 ${lr.cycles[lr.cycles.length - 1].toFixed(2)} s` : "";
      const tx = pane.querySelector("#tpTx"); if (tx && !editing && tx.value !== r.programs[r.prog]) tx.value = r.programs[r.prog];
    } else if (tab === "pts") {
      const t = pane.querySelector("#tpPts");
      const names = Object.keys(r.points).sort((a, b) => (+a || 1e9) - (+b || 1e9) || a.localeCompare(b));
      if (t.dataset.sig !== names.join(",") + JSON.stringify(r.points)) {
        t.dataset.sig = names.join(",") + JSON.stringify(r.points);
        t.innerHTML = `<tr><th>点</th><th>J1…J6 / °</th><th>备注</th><th></th></tr>` + names.map(n => `<tr><td>P${n}</td><td class="mono">${r.points[n].q.map(v => v.toFixed(1)).join(" ")}</td><td>${r.points[n].note || ""}</td>
          <td><button class="tp-chip" data-go="${n}">按住移到此点</button><button class="tp-chip" data-del="${n}">删</button></td></tr>`).join("");
        t.querySelectorAll("[data-go]").forEach(b => { b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); const why = r.canMove(); if (why) { r.msg = N.ALARMS[why]; r.emit(); return; } r.moveTo(r.points[b.dataset.go].q, "J", 30); };
          b.onpointerup = b.onpointercancel = () => { if (r.motion && !r.run) { r.motion = null; r.emit(); } }; });
        t.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { delete r.points[b.dataset.del]; build(); });
      }
    } else if (tab === "io") {
      const lamp = (kind, i) => `<button class="tp-lamp ${(kind === "DI" ? r.di : r.do)[i] ? "on" : ""}" data-io="${kind}${i}"><i></i>${kind}${i}<small>${(kind === "DI" ? r.inputNames : r.outputNames)[i] || ""}</small></button>`;
      pane.querySelector("#tpDI").innerHTML = Array.from({ length: 16 }, (_, k) => lamp("DI", k + 1)).join("");
      pane.querySelector("#tpDO").innerHTML = Array.from({ length: 16 }, (_, k) => lamp("DO", k + 1)).join("");
      pane.querySelectorAll("[data-io^=DO]").forEach(b => b.onclick = () => { if (r.mode !== "AUTO" && !r.run) { const i = +b.dataset.io.slice(2); r.setDO(i, !r.do[i]); } });
    } else if (tab === "alm") {
      pane.querySelector("#tpAl").innerHTML = r.alarms.length ? r.alarms.map(a => `<div class="tp-al"><b>${a.code}</b> ${a.text}</div>`).join("") + `<div class="tp-dim small">排除原因后按“复位”；急停要先旋开。</div>` : `<div class="tp-dim">没有报警</div>`;
      pane.querySelector("#tpHi").innerHTML = r.history.map(a => `<div class="tp-al old"><b>${a.code}</b> ${a.text}<span>${a.t.toFixed(1)} s</span></div>`).join("");
    }
  }
  let dirty = true, raf;
  r.on(ev => { dirty = true; if (ev === "teach" && tab === "pts") build(); if (opts.onEvent) opts.onEvent(ev, r); });
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (opts.tick !== false) r.tick(dt);
    if (dirty || r.jog || r.motion || r.run) { refresh(); dirty = false; }
    raf = requestAnimationFrame(frame);
  }
  build(); raf = requestAnimationFrame(frame);
  return { destroy() { cancelAnimationFrame(raf); removeEventListener("keydown", kd); removeEventListener("keyup", ku); }, refresh, build };
}

root.WQTPUI = { mount };
})(typeof window !== "undefined" ? window : globalThis);
