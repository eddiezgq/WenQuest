// J5-5 三相异步电机正反转控制（综合性；第 207 轮新写）。
// 继电接触器控制：SB1 正转、SB2 反转、SB3 停止；KM1、KM2 两个接触器（KM2 调换两根相线使电机反转）。
// “自锁”：KM 的辅助常开触点并在启动按钮两端，松手后保持吸合；不接自锁就是点动。
// “互锁”：KM1、KM2 各把一个辅助常闭触点串在对方线圈回路里，一个吸合时另一个吸不上；不接互锁时两个同时吸合会相间短路、熔断器烧断。
// 输送线自动往返：两端行程开关 SQ1、SQ2 到位时断开当前方向、接通另一方向（必须有互锁）。
const st_J55 = { km1: false, km2: false, fault: false, jog: 0, speed: 0, pos: 0.5, flips: 0, ranFwd: false, ranFwdT: 0, lastDir: 0 };
const reset_J55 = () => Object.assign(st_J55, { km1: false, km2: false, fault: false, jog: 0, speed: 0, pos: 0.5, flips: 0, ranFwd: false, ranFwdT: 0, lastDir: 0 });

WQ.lab({
  title: ["J5-5 三相异步电机正反转控制", "J5-5 Forward–reverse control of an induction motor"],
  goal: ["接点动、自锁、互锁控制电路，看懂它们为什么这样接；用行程开关做输送线自动往返。",
         "Wire jog, self-holding and interlocked control, understand why each is needed, and use limit switches for an automatic back-and-forth conveyor."],
  scenes: [
    { id: "life", name: ["电动卷帘门", "Roller shutter"], hide: ["auto"],
      problem: { title: ["生活中的例子：卷帘门的上升、下降", "Everyday example: a roller shutter going up and down"],
                 text: ["车库卷帘门的电机正转上升、反转下降。如果“上升”“下降”两个接触器同时吸合，三相电就短路了。", "A garage shutter's motor runs forward to rise and in reverse to fall. If the up and down contactors closed together, the three-phase supply would short."] } },
    { id: "robot", robot: true, name: ["机器人上料输送线", "Robot feed conveyor"],
      problem: { title: ["机器人问题：上料输送线自动往返", "Robot problem: an automatic back-and-forth feed conveyor"],
                 text: ["机器人工作站的上料小车由三相电机驱动，在两个工位之间来回送料：到一头碰到行程开关就自动反向。", "A robot cell's feed cart, driven by a three-phase motor, shuttles between two stations, reversing automatically when it hits a limit switch at either end."] } },
  ],
  params: [
    { id: "hold", name: ["自锁：0 不接（点动）/ 1 接", "Self-holding: 0 off (jog) / 1 on"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "lock", name: ["互锁：0 不接 / 1 接", "Interlock: 0 off / 1 on"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "auto", name: ["行程开关自动往返：0 不用 / 1 用", "Limit-switch reversing: 0 off / 1 on"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
  ],
  buttons: [{ id: "sb1", name: ["SB1 正转", "SB1 forward"], primary: true }, { id: "sb2", name: ["SB2 反转", "SB2 reverse"] }, { id: "sb3", name: ["SB3 停止", "SB3 stop"] }, { id: "reset", name: ["换熔断器、复位", "New fuse, reset"] }],
  tasks: [
    { id: "hold", text: ["卷帘门：先不接自锁按一下 SB1，看电机只转一下（点动）；再接上自锁按 SB1，松手后电机一直正转。", "Shutter: without self-holding press SB1 and see the motor only jog; with self-holding press SB1 and the motor keeps running after release."],
      demo: { scene: "life", set: { hold: 1, lock: 1 }, press: ["sb1"], wait: 3 } },
    { id: "lock", text: ["卷帘门：接上互锁，正转 → 停止 → 反转，换向时不出事故。（可以先不接互锁试一次，看会怎样。）", "Shutter: with the interlock, run forward → stop → reverse without a fault. (Try once without the interlock to see what happens.)"],
      demo: { scene: "life", set: { hold: 1, lock: 1 }, press: ["sb1", "sb3", "sb2"], wait: 2 } },
    { id: "auto", robot: true, text: ["输送线：接自锁、互锁和行程开关，按 SB1 启动，让小车自动往返两次以上。", "Conveyor: with self-holding, interlock and limit switches, start with SB1 and let the cart reverse automatically at least twice."],
      demo: { scene: "robot", set: { hold: 1, lock: 1, auto: 1 }, press: ["sb1"], wait: 12 } },
  ],
  think: ["自锁和互锁各用接触器的什么触点？为什么还要加热继电器 FR？按钮互锁（复合按钮）和接触器互锁有什么不同？", "Which contacts provide self-holding and interlocking? Why is a thermal relay FR added? How does button interlocking differ from contactor interlocking?"],

  reset() { reset_J55(); },
  action(id, api) {
    const S = st_J55, p = api.p;
    if (S.fault) return;
    api.running = true;
    if (id === "sb3") { S.km1 = S.km2 = false; return; }
    const want = id === "sb1" ? "km1" : id === "sb2" ? "km2" : null, other = want === "km1" ? "km2" : "km1";
    if (!want) return;
    if (p.lock && S[other]) return;                     // 对方吸合时，本线圈回路里对方的常闭触点断开
    S[want] = true;
    if (S[other]) { S.fault = true; S.km1 = S.km2 = false; return; }     // 两个同时吸合：相间短路
    if (!p.hold) S.jog = 0.3;                           // 点动：松手（0.3 s 后）就释放
    if (want === "km1") S.lastDir = 1;
    if (want === "km2" && S.lastDir === 1 && p.lock && api.scene === "life") api.done("lock");
  },
  update(dt, api) {
    const S = st_J55, p = api.p;
    if (S.jog > 0) { S.jog -= dt; if (S.jog <= 0) S.km1 = S.km2 = false; }
    if (api.scene === "robot" && p.auto && p.lock && p.hold) {
      if (S.km1 && S.pos >= 0.98) { S.km1 = false; S.km2 = true; S.flips++; }
      else if (S.km2 && S.pos <= 0.02) { S.km2 = false; S.km1 = true; S.flips++; }
    } else if (api.scene === "robot") { if ((S.km1 && S.pos >= 1) || (S.km2 && S.pos <= 0)) { S.km1 = S.km2 = false; } }
    const target = S.km1 ? 1 : S.km2 ? -1 : 0;
    S.speed += (target - S.speed) * Math.min(1, dt * 4);
    S.pos = Math.max(0, Math.min(1, S.pos + S.speed * dt * 0.25));
    if (S.km1 && p.hold && S.jog <= 0) { S.ranFwdT += dt; if (S.ranFwdT > 1) { if (api.scene === "life") api.done("hold"); S.ranFwd = true; } }
    if (S.km1) S.lastDir = 1;
    if (api.scene === "life" && S.km2 && S.lastDir === 1 && p.lock && !S.fault) api.done("lock");
    if (S.km2 && p.lock) S.lastDir = -1;
    if (api.scene === "robot" && S.flips >= 2) api.done("auto");
  },
  results(api) { const S = st_J55, p = api.p; return { hold: p.hold ? "接" : "不接", lock: p.lock ? "接" : "不接", auto: p.auto ? "用" : "不用", flips: S.flips, fault: S.fault ? "短路" : "无" }; },
  readouts(api) {
    const S = st_J55, T = api.T;
    const rows = [[["KM1 / KM2", "KM1 / KM2"], `${S.km1 ? T("吸合", "closed") : T("释放", "open")} / ${S.km2 ? T("吸合", "closed") : T("释放", "open")}`],
                  [["电机", "Motor"], S.fault ? T("停（熔断器烧断）", "stopped (fuse blown)") : Math.abs(S.speed) < 0.05 ? T("停", "stopped") : S.speed > 0 ? T("正转", "forward") : T("反转", "reverse")]];
    if (S.fault) rows.push([["事故", "Fault"], T("KM1、KM2 同时吸合，相间短路！点“换熔断器、复位”，接上互锁再试。", "KM1 and KM2 closed together: phase-to-phase short! Reset and use the interlock.")]);
    if (api.scene === "robot") rows.push([["自动换向次数", "Automatic reversals"], String(S.flips)]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, S = st_J55, p = api.p, t = api.t;
    // 控制电路梯形图
    const x0 = w * 0.04, y0 = h * 0.12, rw = w * 0.5, on = (b) => (b ? css("--red") : css("--ink"));
    const rung = (y, label, coil, energised, extra) => {
      api.line(x0, y, x0 + rw, y, on(energised), energised ? 3 : 1.5);
      api.label(label, x0 + 6, y - 6, css("--ink"), 11);
      if (extra) api.label(extra, x0 + rw * 0.55, y - 6, css("--muted"), 11);
      api.circle(x0 + rw - 18, y, 12, energised ? "#ffcdd2" : css("--panel"), on(energised)); api.label(coil, x0 + rw - 18, y + 4, css("--ink"), 10, "center");
    };
    api.label(api.T("控制电路", "control circuit"), x0, y0 - 2, css("--muted"), 12);
    rung(y0 + 30, "FR — SB3 — SB1" + (p.hold ? " ∥ KM1" : ""), "KM1", S.km1, p.lock ? api.T("— KM2 常闭", "— KM2 NC") : "");
    rung(y0 + 80, "FR — SB3 — SB2" + (p.hold ? " ∥ KM2" : ""), "KM2", S.km2, p.lock ? api.T("— KM1 常闭", "— KM1 NC") : "");
    api.label(api.T(`自锁：${p.hold ? "接" : "不接"}　互锁：${p.lock ? "接" : "不接"}`, `self-holding: ${p.hold ? "on" : "off"}   interlock: ${p.lock ? "on" : "off"}`), x0, y0 + 120, css("--ink"), 12);
    if (S.fault) { api.label(api.T("⚡ 相间短路，熔断器烧断", "⚡ phase short, fuse blown"), x0, y0 + 145, css("--red"), 14); }
    // 电机
    const mx = w * 0.78, my = h * 0.3, R = Math.min(w, h) * 0.12, ang = (S.pos * 40 + t * 0) * 2 * Math.PI;
    api.circle(mx, my, R, "#cfd8dc", css("--ink"));
    for (let k = 0; k < 3; k++) { const a = ang * 3 + k * 2 * Math.PI / 3; api.line(mx, my, mx + Math.cos(a) * R * 0.8, my + Math.sin(a) * R * 0.8, css("--ink"), 3); }
    api.label("M 3~", mx, my + R + 16, css("--ink"), 12, "center");
    // 输送线 / 卷帘门
    if (api.scene === "robot") {
      const ly = h * 0.78, lx0 = w * 0.08, lx1 = w * 0.92;
      api.line(lx0, ly + 16, lx1, ly + 16, css("--ink"), 3);
      const cx = lx0 + 30 + S.pos * (lx1 - lx0 - 60); api.rect(cx - 30, ly - 18, 60, 32, "#ffb74d", css("--ink"), 4);
      [lx0 + 4, lx1 - 4].forEach((x, i) => { api.rect(x - 4, ly - 30, 8, 40, css("--accent"), css("--ink"), 2); api.label(i ? "SQ2" : "SQ1", x, ly - 36, css("--ink"), 11, "center"); });
    } else {
      const gx = w * 0.6, gy = h * 0.55, gw = w * 0.34, gh = h * 0.4, open = S.pos;
      api.rect(gx, gy, gw, gh, "#eceff1", css("--ink"), 2);
      api.rect(gx + 4, gy + 4, gw - 8, (gh - 8) * (1 - open), "#90a4ae", css("--ink"), 1);
      api.label(api.T(`卷帘门 开 ${Math.round(open * 100)}%`, `shutter ${Math.round(open * 100)}% open`), gx + gw / 2, gy - 8, css("--ink"), 12, "center");
    }
  },
});
