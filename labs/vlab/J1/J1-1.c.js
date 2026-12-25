// J1-1 第三部分 电子天平：去皮称量与有效数字（第 207 轮新写）。
// 电子天平分度值 0.01 g，最大允许误差 ±0.02 g（B 类 u = 0.02/√3）。放稳后读数不跳。
// 机器人问题：给夹爪指块配重，往托盘里加铅粒，要求加到 3.50 g；生活例子：药粉 12.37 g 放在 25.40 g 的烧杯里称。
const CUP_J1C = { lead: 18.62, powder: 25.40 }, ADD_J1C = { lead: 0.29, powder: 12.37 };   // 每次“加料”加的质量（g）
const st_J1C = { lead: { pan: 0, tare: 0, adds: 0 }, powder: { pan: 0, tare: 0, adds: 0 } };
const shown_J1C = (sc) => Math.round((st_J1C[sc].pan - st_J1C[sc].tare) * 100) / 100;

WQ.lab({
  title: ["J1-1 第三部分 电子天平：去皮与有效数字", "J1-1 Part 3 Electronic balance: tare and significant figures"],
  goal: ["会用电子天平的去皮功能称净质量，按分度值和最大允许误差写出测量结果。",
         "Use an electronic balance's tare to weigh a net mass and report the result according to its resolution and maximum permissible error."],
  scenes: [
    { id: "lead", robot: true, name: ["给指块配重", "Balancing a finger"], hide: ["net"],
      problem: { title: ["机器人问题：配重要加多少铅粒", "Robot problem: how much lead shot to add"],
                 text: ["夹爪的两个指块要一样重，轻的那个要在配重槽里加 3.50 g 铅粒（±0.05 g）。把托盘放上电子天平、去皮，再一次次加铅粒，加够为止。",
                        "The two gripper fingers must weigh the same; the lighter one needs 3.50 g of lead shot (±0.05 g) in its pocket. Put the tray on the balance, tare it, then add shot until there is enough."] } },
    { id: "powder", name: ["称药粉", "Weighing powder"], hide: [],
      problem: { title: ["生活中的例子：称一份药粉", "Everyday example: weighing a dose of powder"],
                 text: ["药粉要放在小烧杯里称。先放烧杯、按“去皮”清零，再倒入药粉，读出净质量。", "The powder goes in a small beaker. Put the beaker on, press “Tare” to zero it, pour in the powder and read the net mass."] } },
  ],
  params: [
    { id: "net", name: ["你读出的净质量", "Your net mass"], min: 0, max: 40, step: 0.01, value: 0, unit: "g", digits: 2 },
  ],
  buttons: [{ id: "put", name: ["放容器", "Put container"] }, { id: "tare", name: ["去皮", "Tare"] }, { id: "add", name: ["加料", "Add"], primary: true },
            { id: "empty", name: ["清空秤盘", "Empty the pan"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "lead", robot: true, text: ["配重：放托盘、去皮，一次次加铅粒，加到 3.50 ± 0.05 g 就停，提交。", "Balancing: tray, tare, add shot little by little, stop at 3.50 ± 0.05 g and submit."],
      demo: { scene: "lead", press: ["empty", "put", "tare", "add", "add", "add", "add", "add", "add", "add", "add", "add", "add", "add", "add", "submit"], wait: 1 } },
    { id: "powder", text: ["药粉：放烧杯、去皮、倒入药粉，读出净质量，调到“你读出的净质量”后提交。", "Powder: beaker, tare, powder; read the net mass, set it and submit."],
      demo: { scene: "powder", set: { net: 12.37 }, press: ["empty", "put", "tare", "add", "submit"], wait: 1 } },
  ],
  think: ["这台天平的读数 12.37 g，测量结果该怎样写（带不确定度）？如果不去皮，用两次读数相减，不确定度会变大吗？",
          "The balance reads 12.37 g: how should the result be written, with its uncertainty? Without tare, subtracting two readings, does the uncertainty grow?"],

  reset(api, s) { s.msg = s.msg || ""; },
  action(id, api, s) {
    const sc = api.scene, b = st_J1C[sc];
    if (id === "empty") { b.pan = 0; b.tare = 0; b.adds = 0; s.msg = ""; }
    if (id === "put") { if (!b.pan) b.pan = CUP_J1C[sc]; }
    if (id === "tare") b.tare = b.pan;
    if (id === "add") {
      if (!b.pan) { s.msg = api.T("先放容器。", "Put the container on first."); return; }
      if (sc === "powder" && b.adds) { s.msg = api.T("药粉已经倒完了。", "All the powder is in."); return; }
      b.pan += ADD_J1C[sc]; b.adds++;
    }
    if (id === "submit") {
      const net = shown_J1C(sc), tared = b.tare === CUP_J1C[sc];
      if (sc === "lead") {
        if (tared && Math.abs(net - 3.50) <= 0.05) { api.done("lead"); s.msg = api.T(`对了：加了 ${b.adds} 次，${api.fmt(net, 2)} g。`, `Correct: ${b.adds} additions, ${api.fmt(net, 2)} g.`); }
        else s.msg = api.T(tared ? (net < 3.45 ? "还不够。" : "加多了：清空重来。") : "先放托盘再去皮。", tared ? (net < 3.45 ? "Not enough yet." : "Too much: empty and start again.") : "Put the tray on and tare first.");
      } else if (tared && b.adds && Math.abs(api.p.net - net) < 0.005) { api.done("powder"); s.msg = api.T("对了。", "Correct."); }
      else s.msg = api.T("先放烧杯、去皮，再倒药粉，按显示读数。", "Beaker, tare, then powder; read the display.");
    }
  },
  readouts(api, s) {
    const b = st_J1C[api.scene];
    const rows = [[["天平显示", "Display"], api.fmt(shown_J1C(api.scene), 2) + " g"], [["去皮值", "Tare"], api.fmt(b.tare, 2) + " g"]];
    if (api.scene === "lead") rows.push([["已加次数", "Additions"], String(b.adds)]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, b = st_J1C[api.scene];
    const bx = w * 0.28, by = h * 0.55, bw = w * 0.44;
    api.rect(bx, by, bw, h * 0.24, css("--panel"), css("--ink"), 12);
    api.rect(bx + bw * 0.12, by - 12, bw * 0.76, 12, "#cfd8dc", css("--ink"), 4);
    api.rect(bx + bw * 0.22, by + 28, bw * 0.56, 56, "#14202a", css("--ink"), 6);
    api.label(`${api.fmt(shown_J1C(api.scene), 2)} g`, bx + bw / 2, by + 68, "#7CFC9A", 30, "center");
    if (b.pan) {
      const cw = bw * 0.3, cx = bx + bw / 2 - cw / 2;
      if (api.scene === "lead") {
        api.rect(cx, by - 34, cw, 22, "#b0bec5", css("--ink"), 4);
        for (let k = 0; k < Math.min(b.adds * 2, 60); k++) api.circle(cx + 8 + (k % 15) * (cw - 16) / 14, by - 22 - Math.floor(k / 15) * 5, 2.4, "#546e7a");
      } else {
        api.rect(cx, by - 86, cw, 74, "#e3f2fd", css("--ink"), 6);
        if (b.adds) api.rect(cx + 3, by - 40, cw - 6, 26, "#f3e5ab");
      }
    }
    api.label(api.T("分度值 0.01 g，最大允许误差 ±0.02 g", "resolution 0.01 g, max. permissible error ±0.02 g"), bx + bw / 2, by + h * 0.24 + 22, css("--muted"), 12, "center");
  },
});
