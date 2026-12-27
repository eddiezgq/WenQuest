// WenQuest machine-lab records (第 213 轮): what a machine lab page (CNC, robot, bench) saves to this computer's lab server,
// in the record shape the server and the report templates take ("wq-lab-record": lab, time, scene, params, readings,
// values). Records made by the machine pages before this had their own shape and the server refused them (400).
//
//   WQLABREC.save(item, { scene, task, text, values, complete })   → Promise
(function (root) {
"use strict";
const ASCII = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
function shape(item, r) {
  const vals = r.values || {}, lines = [], values = {};
  for (const [k, v] of Object.entries(vals)) {
    const text = v != null && typeof v === "object" ? JSON.stringify(v) : String(v);
    lines.push(`${k}：${text}`);
    if (ASCII.test(k) && (typeof v === "number" || typeof v === "string") && typeof v !== "boolean") values[k] = typeof v === "string" ? v.slice(0, 200) : v;
  }
  if (r.task) values.task = String(r.task).slice(0, 40);
  values.complete = r.complete ? 1 : 0;
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return { type: "wq-lab-record", lab: String(item).replace("-", ".").slice(0, 20), time: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`,
    scene: [r.scene, r.text].filter(Boolean).join(" · ").slice(0, 200), params: r.params ? String(r.params) : "", readings: lines.join("\n").slice(0, 4000), values };
}
function save(item, r, api = "") {
  return fetch(`${api}/api/records/${item}`, { method: "POST", headers: { "content-type": "application/json", "x-wqlab": "1" }, body: JSON.stringify(shape(item, r)) })
    .then((x) => { if (!x.ok) throw new Error(`HTTP ${x.status}`); return x.json(); });
}
const API = { save, shape };
if (typeof module !== "undefined" && module.exports) module.exports = API;
root.WQLABREC = API;
})(typeof window !== "undefined" ? window : globalThis);
