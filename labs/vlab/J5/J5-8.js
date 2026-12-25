// J5-8 组合逻辑与计数器（第 207 轮新写）。
// 组合逻辑：三人表决器，A、B、C 三个开关，灯 Y。可选四种接法：Y = ABC、Y = A + B + C、Y = AB + BC + CA、Y = A ⊕ B ⊕ C，逐行测出真值表。
// 计数器：74LS161 四位二进制计数器，用“异步清零”接成 N 进制：Q 状态等于检测值 M 时与非门输出低电平立刻清零，所以计数 0 … M−1，是 M 进制。
const IMPL_J58 = [["Y = ABC", (a, b, c) => a & b & c], ["Y = A + B + C", (a, b, c) => a | b | c], ["Y = AB + BC + CA", (a, b, c) => (a & b) | (b & c) | (c & a)], ["Y = A ⊕ B ⊕ C", (a, b, c) => a ^ b ^ c]];
const rows_J58 = {};          // impl → {"abc": y}
const cnt_J58 = { q: 0, seen: new Set(), wraps: 0, maxSeen: 0, clk: 0 };

WQ.lab({
  title: ["J5-8 组合逻辑与计数器", "J5-8 Combinational logic and counters"],
  goal: ["由逻辑要求列真值表、写表达式，测试表决器电路；用 74LS161 和异步清零接出任意进制计数器。", "Turn a logic requirement into a truth table and expression and test a voting circuit; build any-modulus counters from a 74LS161 with asynchronous clear."],
  scenes: [
    { id: "vote", name: ["三人表决器", "Three-person voter"], hide: ["clr"],
      problem: { title: ["生活中的例子：三个评委按按钮", "Everyday example: three judges press buttons"],
                 text: ["三个评委各有一个按钮，两人或三人按下才算通过（灯亮）。先列真值表，再选哪一种接法对。", "Three judges each have a button; the act passes (lamp lights) when two or three press. Write the truth table, then pick the correct circuit."] } },
    { id: "dice", name: ["电子骰子", "Electronic die"], hide: ["A", "B", "C", "impl"], params: { clr: { value: 10 } },
      problem: { title: ["生活中的例子：电子骰子", "Everyday example: an electronic die"],
                 text: ["电子骰子要在 6 个数之间循环。用 74LS161 异步清零，检测值该接几？", "An electronic die cycles through six numbers. With a 74LS161 and asynchronous clear, what state should be detected?"] } },
    { id: "pack", robot: true, name: ["装箱计数器", "Packing counter"], hide: ["A", "B", "C", "impl"], params: { clr: { value: 10 } },
      problem: { title: ["机器人问题：每满一打装一箱", "Robot problem: one box per dozen"],
                 text: ["码垛机器人每放一个零件发一个脉冲，满 12 个就要换箱。用计数器接成十二进制，满 12 个回零并发出换箱信号。", "A palletising robot sends a pulse per part; after 12 it must change boxes. Build a modulo-12 counter that returns to zero and signals a box change."] } },
  ],
  params: [
    { id: "A", name: ["开关 A", "Switch A"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "B", name: ["开关 B", "Switch B"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "C", name: ["开关 C", "Switch C"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "impl", name: ["接法：0 ABC / 1 A+B+C / 2 AB+BC+CA / 3 A⊕B⊕C", "Circuit: 0 ABC / 1 A+B+C / 2 AB+BC+CA / 3 A⊕B⊕C"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "clr", name: ["异步清零检测值 M（Q 等于 M 时清零）", "Asynchronous clear at M (clears when Q = M)"], min: 2, max: 15, step: 1, value: 10, unit: "", digits: 0 },
  ],
  buttons: [{ id: "rec", name: ["记录这一行", "Record this row"], primary: true }, { id: "table", name: ["八种组合各测一次", "All eight rows"] }, { id: "start", name: ["加时钟", "Clock on"] }, { id: "reset", name: ["清零", "Clear"] }],
  tasks: [
    { id: "vote", text: ["表决器：先自己列真值表；选一种接法，八种开关组合各测一次，找出和真值表完全一致的那种接法（八行都记录）。", "Voter: write the truth table yourself; choose a circuit, test all eight switch combinations, and find the circuit that matches the table exactly (record all eight rows)."],
      demo: { scene: "vote", set: { impl: 2 }, press: ["table"], wait: 1 } },
    { id: "dice", text: ["电子骰子：接成六进制（0–5 循环），加时钟看它循环一整圈。", "Die: make a modulo-6 counter (0–5), clock it and watch a full cycle."],
      demo: { scene: "dice", set: { clr: 6 }, press: ["start"], wait: 8 } },
    { id: "pack", robot: true, text: ["装箱计数器：接成十二进制，加时钟，计到 11 后回零时发出换箱信号，循环一整圈。", "Packing counter: make it modulo 12, clock it, and see the box-change signal as it returns to zero after 11, through a full cycle."],
      demo: { scene: "pack", set: { clr: 12 }, press: ["start"], wait: 14 } },
  ],
  think: ["异步清零为什么会出现一个很短的“M 状态”毛刺？换成同步置数怎样接？要做六十进制（秒）要几片 74LS161？", "Why does asynchronous clear produce a brief glitch at state M? How would synchronous loading be wired? How many 74LS161s for a modulo-60 (seconds) counter?"],

  reset() { Object.assign(cnt_J58, { q: 0, seen: new Set(), wraps: 0, maxSeen: 0, clk: 0 }); },
  change(api) { if (api.scene !== "vote") Object.assign(cnt_J58, { seen: new Set(), wraps: 0, maxSeen: 0 }); },
  update(dt, api) {
    const S = cnt_J58; S.clk += dt;
    if (S.clk < 0.5) return;
    S.clk = 0;
    let q = (S.q + 1) % 16;
    if (q === api.p.clr) { q = 0; S.wraps++; }        // 异步清零：到 M 立刻回 0
    else if (q === 0) S.wraps++;
    S.q = q; S.seen.add(q); S.maxSeen = Math.max(S.maxSeen, q);
    const full = S.seen.size === api.p.clr && S.wraps >= 1 && S.maxSeen === api.p.clr - 1;
    if (full && api.scene === "dice" && api.p.clr === 6) api.done("dice");
    if (full && api.scene === "pack" && api.p.clr === 12) api.done("pack");
  },
  action(id, api) {
    if (api.scene !== "vote") return;
    const p = api.p, r = (rows_J58[p.impl] = rows_J58[p.impl] || {});
    const put = (a, b, c) => { r[`${a}${b}${c}`] = IMPL_J58[p.impl][1](a, b, c); };
    if (id === "rec") put(p.A, p.B, p.C);
    if (id === "table") for (let k = 0; k < 8; k++) put(k >> 2 & 1, k >> 1 & 1, k & 1);
    if (p.impl === 2 && Object.keys(r).length === 8) api.done("vote");
  },
  results(api) {
    if (api.scene === "vote") { const r = rows_J58[api.p.impl] || {}, o = { impl: IMPL_J58[api.p.impl][0] }; Object.entries(r).forEach(([k, y]) => { o[`y${k}`] = String(y); }); return o; }
    return { M: api.p.clr, seq: [...cnt_J58.seen].sort((a, b) => a - b).join(" ") };
  },
  readouts(api) {
    const p = api.p, T = api.T;
    if (api.scene === "vote") {
      const y = IMPL_J58[p.impl][1](p.A, p.B, p.C), r = rows_J58[p.impl] || {};
      const rows = [[["接法", "Circuit"], IMPL_J58[p.impl][0]], [["灯 Y", "Lamp Y"], y ? T("亮（1）", "on (1)") : T("灭（0）", "off (0)")]];
      if (Object.keys(r).length) rows.push([["已测（ABC→Y）", "Tested (ABC→Y)"], Object.keys(r).sort().map((k) => `${k}→${r[k]}`).join("  ")]);
      return rows;
    }
    const S = cnt_J58;
    return [[["Q3Q2Q1Q0", "Q3Q2Q1Q0"], S.q.toString(2).padStart(4, "0") + `（${S.q}）`], [["清零检测值 M", "Clear at M"], String(p.clr)], [["出现过的状态", "States seen"], [...S.seen].sort((a, b) => a - b).join(" ") || "—"]];
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p;
    if (api.scene === "vote") {
      const y = IMPL_J58[p.impl][1](p.A, p.B, p.C);
      ["A", "B", "C"].forEach((n, i) => { const x = w * (0.15 + i * 0.15), on = p[n]; api.rect(x - 22, h * 0.6, 44, 60, on ? "#ffcc80" : css("--panel"), css("--ink"), 8); api.label(`${n} = ${on}`, x, h * 0.6 + 80, css("--ink"), 13, "center"); });
      api.rect(w * 0.12, h * 0.25, w * 0.4, h * 0.2, css("--panel"), css("--ink"), 6); api.label(IMPL_J58[p.impl][0], w * 0.32, h * 0.36, css("--ink"), 15, "center");
      api.circle(w * 0.75, h * 0.35, 40, y ? "#ffeb3b" : "#eceff1", css("--ink")); api.label(api.T("通过", "pass"), w * 0.75, h * 0.35 + 64, css("--ink"), 13, "center");
      api.label(api.T("自己先列真值表，再对照测出来的", "write the truth table first, then compare"), w * 0.06, h * 0.12, css("--muted"), 12);
      return;
    }
    const S = cnt_J58, seg = (x, y0, d) => {
      const on = [[1, 1, 1, 1, 1, 1, 0], [0, 1, 1, 0, 0, 0, 0], [1, 1, 0, 1, 1, 0, 1], [1, 1, 1, 1, 0, 0, 1], [0, 1, 1, 0, 0, 1, 1], [1, 0, 1, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1, 1], [1, 1, 1, 0, 0, 0, 0], [1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 0, 1, 1]][d];
      const W = 60, H = 100, segs = [[0, 0, W, 0], [W, 0, W, H / 2], [W, H / 2, W, H], [0, H, W, H], [0, H / 2, 0, H], [0, 0, 0, H / 2], [0, H / 2, W, H / 2]];
      segs.forEach((sg, i) => api.line(x + sg[0], y0 + sg[1], x + sg[2], y0 + sg[3], on[i] ? css("--red") : "rgba(0,0,0,0.08)", 8));
    };
    const d = api.scene === "dice" ? (S.q % 6) + 1 : S.q;
    api.rect(w * 0.08, h * 0.15, w * 0.34, h * 0.5, "#212121", "#212121", 10);
    if (d >= 10) { seg(w * 0.12, h * 0.22, 1); seg(w * 0.25, h * 0.22, d - 10); } else seg(w * 0.2, h * 0.22, d);
    api.label(api.scene === "dice" ? api.T("骰子点数 = Q + 1", "die = Q + 1") : api.T("已放零件数", "parts placed"), w * 0.25, h * 0.72, css("--ink"), 12, "center");
    [3, 2, 1, 0].forEach((b, i) => { const on = (S.q >> b) & 1; api.circle(w * (0.55 + i * 0.09), h * 0.3, 14, on ? "#ff5252" : css("--panel"), css("--ink")); api.label(`Q${b}`, w * (0.55 + i * 0.09), h * 0.3 + 30, css("--ink"), 12, "center"); });
    api.label(`Q = ${p.clr} (${p.clr.toString(2).padStart(4, "0")}) → NAND → CLR`, w * 0.5, h * 0.55, css("--ink"), 13);
    if (api.scene === "pack" && S.q === 0 && S.wraps > 0) api.label(api.T("换箱信号", "box-change signal"), w * 0.5, h * 0.7, css("--accent"), 16);
  },
});
