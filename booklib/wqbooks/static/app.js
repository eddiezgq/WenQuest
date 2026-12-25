"use strict";
const T = {
  zh: {nav_journals:"期刊", ph_journal:"刊名、出版者、主题", all_lang:"所有语言", all_src:"全部来源", jr_note:"期刊信息来自 DOAJ（CC BY-SA 4.0）和 PubMed Central。",
    jr_count:n=>`共 ${n} 种期刊`, back_jr:"← 全部期刊", jr_sub:"订阅这本刊", jr_subbed:"已订阅", jr_held:"馆里已收", jr_live:"最新文章（OpenAlex 实时）", jr_site:"期刊网站",
    publisher:"出版者", country:"国家", license:"许可", apc:"作者付费", issn:"ISSN", jr_notharv:"这本刊还没收割：订阅后下次收割就收。", in_journal:"刊名",
    mode_next_zh:"中", mode_next_en:"EN", mode_next_bi:"中英",nav_subjects:"学科", nav_shelves:"书架与笔记", today_new:"今日新到", path_title:"阅读路线", path_note:"说一个目标，AI 只从馆藏里挑书，由浅入深排好，并说明为什么选。",
    ph_path:"例如：三个月入门多体动力学", go:"生成", review_title:"文献综述起步", review_note:"给一个题目，AI 把馆里相关文献分组、写各组要点，全部带出处。只做起步材料，不代写。",
    ph_review:"例如：谐波减速器柔轮疲劳", subs_title:"订阅主题（新书新论文通报）", ph_sub:"例如：柔性机械臂", subscribe:"订阅", ph_shelf:"新书架名称", add:"新建",
    export_notes:"导出全部笔记（Markdown）", pick_shelf:"选一个书架。", sec_textbook:"核心教材", sec_book:"图书与专著", sec_paper:"近三年论文", sec_mine:"我的文档",
    no_arrivals:"订阅主题后，每天收割的新书新论文里和主题相关的会显示在这里。", none_today:"今天没有新到。", back_subj:"← 全部学科", weeks:"周",
    cite_as:"引文格式", download:"下载", rename:"改名", del_shelf:"删除书架", to_shelf:"加入书架…", added:"已加入", gaps:"没覆盖到的",
    save_shelf:"存成书架", no_path:"馆藏里没找到合适的书。", works_n:n=>`${n} 种`, remove:"移出", read_aloud:"朗读",nav_ask:"AI 馆员", ai_toggle:"AI 理解我的提问（中英文都搜）", ask_intro:"只根据馆里有的书回答；每句话标出处，点编号看原文；引用的原话由程序逐字核对，核不上的句子不显示。查不到就说查不到。",
    ph_ask:"例如：谐波减速器柔轮为什么容易疲劳？", mode_ask:"在全馆里查", mode_book:"只在选定的书里查", mode_compare:"比较选定的几本书",
    btn_ask:"提问", history:"问答记录", drafts:"AI 编目，等你确认", drafts_note:"书名、作者、年份、ISBN 只取文件里印着的；分类号是 AI 的建议。改好后点“确认”才入目录。",
    ai_admin:"AI 用量与设置", plan_is:"AI 理解为：", plan_terms:"检索词（可改，用 | 分开）", research:"按这些词重搜", ai_off:"AI 没用上：",
    thinking:"正在查馆藏、核对出处…", evidence:"出处", removed:n=>`已删去 ${n} 句：没有出处或引文核对不上`, notfound:"馆里没有能回答这个问题的资料。", checked_none:"查过的资料（都不相关，点开看）",
    try_else:"可以去这些地方找：", open_src:"打开原文", ask_book:"问这本书", add_cmp:"加入选定", picked_none:"（在书的详情里点“加入选定”）",
    confirm:"确认", reject:"不要", draft_all:"给还没编目的文件起草", key_ok:"已设置密钥", key_no:"没有设置密钥：在 Windows 环境变量里加 ANTHROPIC_API_KEY 后重启",
    month:"本月已用", cap:"每月上限（美元）", m_daily:"日常模型", m_deep:"比较、综述用的模型", save:"保存", book_label:"书", summary:"小结",
    f_title:"书名", f_authors:"作者（; 分开）", f_year:"年份", f_isbn:"ISBN", f_abstract:"摘要", f_keywords:"关键词（; 分开）", f_clc:"中图分类号", f_lcc:"美国国会图书馆分类", brand:"问渠图书馆", nav_search:"检索", nav_mine:"我的文库", nav_admin:"书库与管理",
    hero_title:"一个搜索框，搜遍合法免费书库", motto:"问渠那得清如许，为有源头活水来",
    ph_search:"书名、作者、主题，中英文都可以…", btn_search:"检索", recent:"最近在读", holdings:"馆藏", try:"试试",
    mine_intro:"把自己的 PDF、EPUB、Word、Markdown 拖进来：全文入库，只存在这台电脑上。", drop:"拖文件到这里，或点这里选择",
    ph_folder:"或输入一个文件夹路径，导入里面所有文件", btn_scan:"导入文件夹", mine_list:"已导入",
    th_source:"书库", th_tier:"档", th_records:"条数", th_last:"上次收割", th_status:"状态",
    tier_note:"甲：全文可存本机、可在问渠里读；乙：只收书目，全文到原站看；丙：只给入口。",
    works:"作品", vectors:"按意思检索已就绪", chunks:"全文段落", disk:"占用", model:"检索模型",
    harvest:"立即收割", running:"收割中…", never:"未收割", ok:"正常", failed:"出错", nores:"没有找到。换个说法，或看下面的其他书库。",
    results:(n,ms)=>`共 ${n} 条 · ${ms} 毫秒`, kind:"类型", lang:"语言", source:"来源", tier:"许可档",
    readable:"只看能在这里读的", k_book:"图书", k_textbook:"教材", k_paper:"论文", k_mine:"我的文档", k_classic:"原典",
    t_A:"甲·全文", t_B:"乙·书目", t_C:"丙·入口", why_keyword:"关键词", why_meaning:"意思相近", why_fulltext:"全文命中",
    live:"实时查询的书库", entries:"到国内公益平台搜同一个词（需在原站登录）", prev:"上一页", next:"下一页",
    authors:"作者", year:"年份", subjects:"主题", copies:"各来源与许可", read:"阅读", get:"取到本机", open:"原站",
    abstract:"简介", contents:"目录", fetching:"正在取全文…", fetched:"已取到本机", blocked:"原站拦住了自动下载（防机器人验证或服务器出错），请点“原站”在浏览器里打开下载", noabs:"（暂无简介）",
    imported:"已导入", dup:"已有，跳过", hi:"你好", livefail:"连不上", unknown:"未知"},
  en: {nav_journals:"Journals", ph_journal:"Title, publisher or subject", all_lang:"All languages", all_src:"All sources", jr_note:"Journal data from DOAJ (CC BY-SA 4.0) and PubMed Central.",
    jr_count:n=>`${n} journals`, back_jr:"← All journals", jr_sub:"Subscribe", jr_subbed:"Subscribed", jr_held:"In the library", jr_live:"Latest articles (OpenAlex, live)", jr_site:"Journal site",
    publisher:"Publisher", country:"Country", license:"Licence", apc:"APC", issn:"ISSN", jr_notharv:"Not harvested yet: subscribe and the next harvest will collect it.", in_journal:"Journal",
    mode_next_zh:"中", mode_next_en:"EN", mode_next_bi:"中英",nav_subjects:"Subjects", nav_shelves:"Shelves & notes", today_new:"New today", path_title:"Reading path", path_note:"Name a goal; AI picks only from the holdings, orders them from easy to advanced, and says why.",
    ph_path:"e.g. Learn multibody dynamics in three months", go:"Generate", review_title:"Literature review starter", review_note:"Give a topic; AI groups related works in the library and summarises each group, every sentence cited. A starting point, not a ghost-written review.",
    ph_review:"e.g. flexspline fatigue in harmonic drives", subs_title:"Subscribed topics (new-arrival alerts)", ph_sub:"e.g. flexible manipulators", subscribe:"Subscribe", ph_shelf:"New shelf name", add:"Create",
    export_notes:"Export all notes (Markdown)", pick_shelf:"Pick a shelf.", sec_textbook:"Core textbooks", sec_book:"Books and monographs", sec_paper:"Papers, last three years", sec_mine:"My files",
    no_arrivals:"Subscribe to topics; new books and papers that match will show here after each daily harvest.", none_today:"Nothing new today.", back_subj:"← All subjects", weeks:"wk",
    cite_as:"Citation style", download:"Download", rename:"Rename", del_shelf:"Delete shelf", to_shelf:"Add to shelf…", added:"Added", gaps:"Not covered",
    save_shelf:"Save as shelf", no_path:"No suitable books in the holdings.", works_n:n=>`${n} works`, remove:"Remove", read_aloud:"Read aloud",nav_ask:"AI librarian", ai_toggle:"Let AI read my request (search both languages)", ask_intro:"Answers only from what the library holds. Every sentence cites a source you can open; quotes are checked word for word by code, and sentences that fail are not shown. If nothing is found, it says so.",
    ph_ask:"e.g. Why does a harmonic-drive flexspline fail by fatigue?", mode_ask:"Search the whole library", mode_book:"Only the selected books", mode_compare:"Compare the selected books",
    btn_ask:"Ask", history:"History", drafts:"AI catalogue drafts to confirm", drafts_note:"Title, authors, year and ISBN are taken only from what is printed in the file; class numbers are AI proposals. Nothing enters the catalogue until you confirm.",
    ai_admin:"AI usage and settings", plan_is:"AI read this as: ", plan_terms:"Search terms (edit, separate with |)", research:"Search with these terms", ai_off:"AI not used: ",
    thinking:"Searching the holdings and checking sources…", evidence:"Sources", removed:n=>`${n} sentence(s) removed: no source or quote did not match`, notfound:"Nothing in the library answers this question.", checked_none:"What was checked (not relevant; click to see)",
    try_else:"Places to try:", open_src:"Open text", ask_book:"Ask this book", add_cmp:"Select", picked_none:"(use “Select” in a book's details)",
    confirm:"Confirm", reject:"Discard", draft_all:"Draft records for uncatalogued files", key_ok:"API key set", key_no:"No API key: add ANTHROPIC_API_KEY to Windows environment variables and restart",
    month:"Spent this month", cap:"Monthly cap (USD)", m_daily:"Everyday model", m_deep:"Model for comparisons", save:"Save", book_label:"Book", summary:"Summary",
    f_title:"Title", f_authors:"Authors (; separated)", f_year:"Year", f_isbn:"ISBN", f_abstract:"Abstract", f_keywords:"Keywords (; separated)", f_clc:"CLC", f_lcc:"LCC", brand:"WenQuest Library", nav_search:"Search", nav_mine:"My files", nav_admin:"Sources & admin",
    hero_title:"One search box across legal free libraries", motto:"Every answer has a source",
    ph_search:"Title, author, topic — Chinese or English…", btn_search:"Search", recent:"Reading", holdings:"Holdings", try:"Try",
    mine_intro:"Drop your own PDF, EPUB, Word or Markdown files here. Full text is indexed and stays on this computer.",
    drop:"Drop files here, or click to choose", ph_folder:"Or type a folder path to import everything in it",
    btn_scan:"Import folder", mine_list:"Imported", th_source:"Source", th_tier:"Tier", th_records:"Records",
    th_last:"Last harvest", th_status:"Status",
    tier_note:"A: full text kept here and readable in WenQuest; B: catalogue only, read at the source; C: link only.",
    works:"Works", vectors:"Meaning search ready", chunks:"Full-text passages", disk:"Disk", model:"Search model",
    harvest:"Harvest now", running:"Harvesting…", never:"Not yet", ok:"OK", failed:"Error", nores:"Nothing found. Try other words, or the sources below.",
    results:(n,ms)=>`${n} results · ${ms} ms`, kind:"Type", lang:"Language", source:"Source", tier:"Licence tier",
    readable:"Readable here only", k_book:"Book", k_textbook:"Textbook", k_paper:"Paper", k_mine:"My file", k_classic:"Classic",
    t_A:"A · full text", t_B:"B · catalogue", t_C:"C · link", why_keyword:"keyword", why_meaning:"similar meaning", why_fulltext:"in full text",
    live:"Searched live", entries:"Same words on Chinese public platforms (sign-in there)", prev:"Previous", next:"Next",
    authors:"Authors", year:"Year", subjects:"Subjects", copies:"Copies and licences", read:"Read", get:"Get a copy", open:"At source",
    abstract:"About", contents:"Contents", fetching:"Fetching full text…", fetched:"Saved on this computer", blocked:"The source site blocked the automatic download (anti-bot check or server error); click \u201cAt source\u201d to open and download it in your browser", noabs:"(no description yet)",
    imported:"Imported", dup:"Already there", hi:"Hello", livefail:"unreachable", unknown:"unknown"}
};
let L = localStorage.getItem("wq-lang") || "bi";     // zh | en | bi (Chinese and English side by side, default)
function t(k) {
  const z = T.zh[k] ?? k, e = T.en[k] ?? k;
  if (L === "zh") return z;
  if (L === "en") return e;
  if (typeof z === "function") return (...a) => { const A = z(...a), B = e(...a); return A === B ? A : `${A} · ${B}`; };
  return z === e ? z : `${z} · ${String(e).replace(/^← /, "")}`;
}
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const api = async (u, o) => { const r = await fetch(u, o); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.detail || j.error || r.status); return j; };
const toast = m => { const e = $("#toast"); e.textContent = m; e.classList.remove("hidden"); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.add("hidden"), 2600); };
const kindName = k => t("k_" + k);
const LANGS = {en:"English", zh:"中文", de:"Deutsch", fr:"Français", es:"Español"};

function applyLang() {
  document.documentElement.lang = L === "en" ? "en" : "zh";
  document.querySelectorAll("[data-t]").forEach(el => {
    const k = el.dataset.t, z = T.zh[k] ?? k, e = T.en[k] ?? k;
    if (L === "bi" && typeof z === "string" && z !== e) {
      if (el.tagName === "OPTION") el.textContent = `${z} / ${e}`;
      else el.innerHTML = `${esc(z)}<span class="en">${esc(e)}</span>`;
    } else el.textContent = t(k);
  });
  document.querySelectorAll("[data-tp]").forEach(el => { const z = T.zh[el.dataset.tp], e = T.en[el.dataset.tp];
    el.placeholder = L === "bi" ? `${z} / ${e}` : t(el.dataset.tp); });
  $("#brandname").textContent = L === "en" ? "WenQuest Library" : "问渠图书馆";
  const next = {zh: "en", en: "bi", bi: "zh"}[L];
  $("#lang").textContent = T.zh["mode_next_" + next];
  $("#lang").title = "中文 / English / 中英对照";
}
$("#lang").onclick = () => { L = {zh: "en", en: "bi", bi: "zh"}[L]; localStorage.setItem("wq-lang", L); applyLang(); route(); };

/* ---------- routing ---------- */
const state = {q: "", f: {}, page: 1};
function route() {
  const h = location.hash.slice(1) || "/";
  const [path, qs] = h.split("?");
  const view = path.startsWith("/mine") ? "mine" : path.startsWith("/admin") ? "admin" : path.startsWith("/ask") ? "ask"
    : path.startsWith("/subjects") ? "subjects" : path.startsWith("/shelves") ? "shelves" : path.startsWith("/journals") ? "journals" : "search";
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("hidden", v.id !== "v-" + view));
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.dataset.nav === view));
  if (view === "search") {
    const p = new URLSearchParams(qs || "");
    state.q = p.get("q") || ""; state.page = +(p.get("page") || 1);
    state.f = {}; for (const k of ["kind","lang","source","tier","readable"]) if (p.get(k)) state.f[k] = p.get(k);
    state.terms = p.get("terms") || "";
    $("#q").value = state.q;
    if (state.q) doSearch(); else home();
    if (p.get("work")) openWork(+p.get("work"));
  } else if (view === "mine") loadMine(); else if (view === "ask") loadAsk(new URLSearchParams(qs || ""));
  else if (view === "journals") loadJournals(decodeURIComponent(path.split("/").slice(2).join("/")), new URLSearchParams(qs || ""));
  else if (view === "subjects") loadSubjects(path.split("/")[2]); else if (view === "shelves") loadShelves(+(path.split("/")[2] || 0));
  else loadAdmin();
}
window.addEventListener("hashchange", route);
function go(q, f = state.f, page = 1, terms = "") {
  const p = new URLSearchParams({q}); for (const [k, v] of Object.entries(f)) if (v) p.set(k, v); if (page > 1) p.set("page", page);
  if (terms) p.set("terms", terms);
  location.hash = "/?" + p.toString();
}
$("#sform").onsubmit = e => { e.preventDefault(); const q = $("#q").value.trim(); if (q) go(q, {}); };
$("#aion").checked = localStorage.getItem("wq-ai") !== "0";
$("#aion").onchange = () => { localStorage.setItem("wq-ai", $("#aion").checked ? "1" : "0"); if (state.q) doSearch(); };

/* ---------- home ---------- */
async function home() {
  document.body.classList.remove("searching");
  $("#results-wrap").classList.add("hidden"); $("#home-extra").classList.remove("hidden");
  const tries = L === "zh" ? ["有限元","谐波减速器","四元数","PID control","reinforcement learning","论语","linear algebra"]
                           : ["finite element","harmonic drive","quaternion","PID control","reinforcement learning","论语","linear algebra"];
  $("#tries").innerHTML = tries.map(x => `<span class="chip">${esc(x)}</span>`).join("");
  $("#tries").onclick = e => { if (e.target.classList.contains("chip")) go(e.target.textContent, {}); };
  api("/api/arrivals?days=1").then(arr => {
    $("#arrivals").innerHTML = !arr.length ? `<span class="muted small">${t("no_arrivals")}</span>` :
      arr.map(a => `<div class="arr"><h4>${esc(a.topic)}</h4>${a.items.length ? a.items.map(i => `<div><a href="#/?work=${i.id}">${esc(i.title)}</a>${i.why ? `<span class="why">— ${esc(i.why)}</span>` : ""}</div>`).join("") : `<div class="muted small">${t("none_today")}</div>`}</div>`).join("");
  }).catch(() => {});
  try {
    const rec = await api("/api/recent");
    $("#recent").innerHTML = rec.length ? rec.map(r => `<li><a href="#/?work=${r.id}">${esc(r.title)}</a></li>`).join("") : `<li class="muted">—</li>`;
    const a = await api("/api/admin");
    $("#holdings").innerHTML = `<div class="stat"><span>${t("works")}</span><b>${a.works.toLocaleString()}</b></div>` +
      a.sources.filter(s => s.records).map(s => `<div class="stat"><span>${esc(s.name)}</span><b>${s.records.toLocaleString()}</b></div>`).join("");
  } catch (e) { $("#holdings").textContent = e.message; }
}

/* ---------- search ---------- */
async function doSearch() {
  document.body.classList.add("searching");
  $("#home-extra").classList.add("hidden"); $("#results-wrap").classList.remove("hidden");
  $("#results").innerHTML = ""; $("#rmeta").textContent = "…"; $("#live").innerHTML = ""; $("#entries").innerHTML = "";
  const p = new URLSearchParams({q: state.q, page: state.page}); for (const [k, v] of Object.entries(state.f)) p.set(k, v);
  if (state.terms) p.set("terms", state.terms); else if ($("#aion").checked) p.set("ai", "1");
  $("#plan").classList.add("hidden");
  let r;
  try { r = await api("/api/search?" + p); } catch (e) { $("#rmeta").textContent = e.message; return; }
  $("#rmeta").textContent = t("results")(r.total, r.ms);
  showPlan(r);
  $("#results").innerHTML = r.results.length ? r.results.map(item).join("") : `<div class="empty">${t("nores")}</div>`;
  $("#results").onclick = e => { const li = e.target.closest("li[data-id]"); if (li) openWork(+li.dataset.id); };
  facets(r.facets || {});
  const pages = Math.ceil(r.total / r.size);
  $("#pager").innerHTML = pages > 1 ? `<button ${state.page <= 1 ? "disabled" : ""} id="pp">${t("prev")}</button>
     <span class="muted">${state.page} / ${pages}</span><button ${state.page >= pages ? "disabled" : ""} id="np">${t("next")}</button>` : "";
  if (pages > 1) { $("#pp").onclick = () => go(state.q, state.f, state.page - 1); $("#np").onclick = () => go(state.q, state.f, state.page + 1); }
  if (r.entries?.length) $("#entries").innerHTML = `<h4>${t("entries")}</h4>` + r.entries.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)} ↗</a>`).join("");
  if (state.page === 1) liveSearch(state.q);
}
function item(r) {
  const by = [r.authors.join(", "), r.year].filter(Boolean).join(" · ");
  const tiers = [...new Set(r.sources.map(s => s.tier))].sort();
  const srcs = [...new Set(r.sources.map(s => s.source))];
  return `<li data-id="${r.id}"><div class="rtitle">${esc(r.title)}</div>
    ${by ? `<div class="rby">${esc(by)}</div>` : ""}
    ${r.abstract ? `<div class="rabs">${esc(r.abstract)}</div>` : ""}
    ${r.passage ? `<div class="passage"><b>${esc(r.passage.loc || "")}</b> ${esc(r.passage.text)}</div>` : ""}
    <div class="tags">${tiers.map(x => `<span class="tier ${x}">${t("t_" + x)}</span>`).join("")}
      <span class="tag">${esc(kindName(r.kind))}</span>${r.container ? `<span class="tag">${esc(r.container)}</span>` : ""}${r.lang ? `<span class="tag">${esc(LANGS[r.lang] || r.lang)}</span>` : ""}
      ${srcs.map(s => `<span class="tag">${esc(s)}</span>`).join("")}
      <span class="why">${r.why.map(w => t("why_" + w)).join(" + ")}</span></div></li>`;
}
function facets(fc) {
  const block = (key, label, name = x => x) => {
    const vals = Object.entries(fc[key] || {}).sort((a, b) => b[1] - a[1]);
    if (!vals.length && !state.f[key]) return "";
    return `<h4>${label}</h4>` + vals.map(([v, n]) => `<label data-k="${key}" data-v="${esc(v)}" class="${state.f[key] === v ? "on" : ""}">
      <span>${esc(name(v))}</span><i>${n}</i></label>`).join("");
  };
  $("#facets").innerHTML =
    `<label data-k="readable" data-v="1" class="${state.f.readable ? "on" : ""}"><span>${t("readable")}</span></label>` +
    block("kind", t("kind"), kindName) + block("tier", t("tier"), x => t("t_" + x)) +
    block("lang", t("lang"), x => LANGS[x] || x) + block("source", t("source"));
  $("#facets").onclick = e => {
    const l = e.target.closest("label[data-k]"); if (!l) return;
    const f = {...state.f}; f[l.dataset.k] = f[l.dataset.k] === l.dataset.v ? "" : l.dataset.v; go(state.q, f);
  };
}
function showPlan(r) {
  const el = $("#plan");
  if (!r.plan && !r.ai_error) { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  el.innerHTML = (r.ai_error ? `<div class="err">${t("ai_off")}${esc(r.ai_error)}</div>` : "") +
    (r.plan ? `${r.plan.intent ? `<div><b>${t("plan_is")}</b>${esc(r.plan.intent)}</div>` : ""}
     <form class="row" id="planf"><input id="planterms" title="${t("plan_terms")}" value="${esc(r.plan.terms.join(" | "))}">
     <button class="ghost">${t("research")}</button></form>` : "");
  const f = $("#planf"); if (f) f.onsubmit = e => { e.preventDefault(); go(state.q, state.f, 1, $("#planterms").value); };
}
async function liveSearch(q) {
  try {
    const r = await api("/api/live?q=" + encodeURIComponent(q));
    if (q !== state.q) return;
    const rows = [];
    for (const [k, v] of Object.entries(r)) {
      if (!v.ok) { rows.push(`<div class="src">${esc(k)}: ${t("livefail")}</div>`); continue; }
      for (const x of v.items.slice(0, 4)) rows.push(`<div><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>
        <span class="src">· ${esc(k)}${x.year ? " · " + x.year : ""}</span></div>`);
    }
    $("#live").innerHTML = rows.length ? `<h4>${t("live")}</h4>` + rows.join("") : "";
  } catch { /* live sources are a bonus */ }
}

/* ---------- detail ---------- */
async function openWork(id) {
  const d = $("#dbody"); d.innerHTML = "…"; $("#drawer").classList.remove("hidden");
  let w; try { w = await api("/api/work/" + id); } catch (e) { d.textContent = e.message; return; }
  const recs = w.records.map(r => {
    const canGet = r.can_get;
    const canRead = r.tier === "A" && r.local;
    return `<div class="rec"><span class="tier ${r.tier}">${t("t_" + r.tier)}</span><b>${esc(r.source_name)}</b>
      <span class="lic">${esc(r.license || t("unknown"))}</span>
      ${canRead ? `<a class="btn" href="/reader?rec=${r.id}&work=${w.id}"><button class="primary">${t("read")}</button></a>` : ""}
      ${canGet ? `<button data-get="${r.id}">${t("get")}</button>` : ""}
      ${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${t("open")} ↗</a>` : ""}</div>`;
  }).join("");
  d.innerHTML = `<div class="tags"><span class="tag">${esc(kindName(w.kind))}</span></div>
    <h2>${esc(w.title)}</h2>
    <dl class="kv">${w.authors.length ? `<dt>${t("authors")}</dt><dd>${esc(w.authors.join("; "))}</dd>` : ""}
      ${w.year ? `<dt>${t("year")}</dt><dd>${w.year}</dd>` : ""}
      ${w.lang ? `<dt>${t("lang")}</dt><dd>${esc(LANGS[w.lang] || w.lang)}</dd>` : ""}
      ${w.subjects.length ? `<dt>${t("subjects")}</dt><dd>${esc(w.subjects.join("; "))}</dd>` : ""}
      ${w.isbn.length ? `<dt>ISBN</dt><dd>${esc(w.isbn.join(", "))}</dd>` : ""}
      ${w.doi ? `<dt>DOI</dt><dd>${esc(w.doi)}</dd>` : ""}
      ${w.journal ? `<dt>${t("in_journal")}</dt><dd><a href="#/journals/${encodeURIComponent(w.journal)}">${esc(w.journal_title || w.container || w.journal)}</a></dd>` : ""}</dl>
    <h4>${t("copies")}</h4><div class="recs">${recs}</div>
    <h4>${t("abstract")}</h4><p>${esc(w.abstract) || `<span class="muted">${t("noabs")}</span>`}</p>
    ${w.toc.length ? `<h4>${t("contents")}</h4><div class="toc">${w.toc.map(x => esc(x.loc)).join("<br>")}</div>` : ""}
    <div class="row" style="margin-top:14px"><select id="toshelf"><option value="">${t("to_shelf")}</option></select></div>
    ${w.has_fulltext ? `<div class="row" style="margin-top:10px"><button class="primary" id="askbook">${t("ask_book")}</button>
      <button id="addcmp">${t("add_cmp")}</button></div>` : ""}`;
  api("/api/shelves").then(sh => { const sel = d.querySelector("#toshelf"); if (!sel) return;
    sel.innerHTML += sh.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("");
    sel.onchange = async () => { if (!sel.value) return; await api(`/api/shelves/${sel.value}/items`, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({work_id: w.id})});
      toast(t("added") + " · " + sel.options[sel.selectedIndex].text); sel.value = ""; }; }).catch(() => {});
  const ab = d.querySelector("#askbook"); if (ab) ab.onclick = () => { setPicked([{id: w.id, title: w.title}]); location.hash = "/ask?mode=book"; $("#drawer").classList.add("hidden"); };
  const ac = d.querySelector("#addcmp"); if (ac) ac.onclick = () => { const p = getPicked(); if (!p.some(x => x.id === w.id)) p.push({id: w.id, title: w.title}); setPicked(p); toast("✓ " + w.title); };
  d.querySelectorAll("[data-get]").forEach(b => b.onclick = async () => {
    b.disabled = true; b.textContent = t("fetching");
    try { await api("/api/fetch/" + b.dataset.get, {method: "POST"}); toast(t("fetched")); openWork(id); }
    catch (e) { b.textContent = e.message === "source_blocked" ? t("blocked") : e.message; }
  });
}
$("#dclose").onclick = () => $("#drawer").classList.add("hidden");
$("#drawer").onclick = e => { if (e.target.id === "drawer") $("#drawer").classList.add("hidden"); };
document.addEventListener("keydown", e => { if (e.key === "Escape") $("#drawer").classList.add("hidden"); });

/* ---------- my files ---------- */
async function loadMine() {
  loadDrafts();
  const all = await api("/api/mine").catch(() => []);
  $("#mine-list").innerHTML = all.map(item).join("") || `<div class="empty">—</div>`;
  $("#mine-list").onclick = e => { const li = e.target.closest("li[data-id]"); if (li) openWork(+li.dataset.id); };
}
async function upload(files) {
  if (!files.length) return;
  const fd = new FormData(); for (const f of files) fd.append("files", f);
  $("#import-log").innerHTML = `<div>…</div>`;
  try {
    const res = await api("/api/import", {method: "POST", body: fd});
    $("#import-log").innerHTML = res.map(x => x.error ? `<div class="bad">✗ ${esc(x.file)}: ${esc(x.error)}</div>`
      : `<div>✓ ${esc(x.title || x.file || "")} — ${x.duplicate ? t("dup") : t("imported") + `（${x.chunks}）`}</div>`).join("");
    loadMine();
  } catch (e) { $("#import-log").innerHTML = `<div class="bad">${esc(e.message)}</div>`; }
}
$("#files").onchange = e => upload(e.target.files);
const drop = $("#drop");
drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); upload(e.dataTransfer.files); };
$("#scanf").onsubmit = async e => {
  e.preventDefault();
  try { const r = await api("/api/scan", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({folder: $("#folder").value})});
    $("#import-log").innerHTML = r.map(x => x.error ? `<div class="bad">✗ ${esc(x.file)}: ${esc(x.error)}</div>` : `<div>✓ ${esc(x.title || "")} ${x.duplicate ? t("dup") : ""}</div>`).join("");
    loadMine(); } catch (er) { $("#import-log").innerHTML = `<div class="bad">${esc(er.message)}</div>`; }
};

/* ---------- AI catalogue drafts ---------- */
const DF = ["title","authors","year","isbn","abstract","keywords","clc","lcc"];
async function loadDrafts() {
  const ds = await api("/api/ai/catalog").catch(() => []);
  $("#drafts-wrap").classList.toggle("hidden", !ds.length);
  $("#drafts").innerHTML = ds.map(d => `<form class="draft" data-w="${d.work_id}"><div class="muted small">${esc(d.current_title)}</div>
    ${d.problems.length ? `<div class="probs">${d.problems.map(esc).join("<br>")}</div>` : ""}
    <div class="grid">${DF.map(k => { const v = Array.isArray(d.draft[k]) ? d.draft[k].join("; ") : (d.draft[k] || "");
      return `<label>${t("f_" + k)}</label>` + (k === "abstract" ? `<textarea name="${k}" rows="3">${esc(v)}</textarea>` : `<input name="${k}" value="${esc(v || "")}">`); }).join("")}</div>
    <div class="row" style="margin-top:8px"><button class="primary">${t("confirm")}</button><button type="button" data-rej="1">${t("reject")}</button></div></form>`).join("");
  $("#drafts").querySelectorAll("form").forEach(f => {
    f.onsubmit = async e => { e.preventDefault(); const o = {};
      for (const k of DF) { const v = f.elements[k].value.trim(); o[k] = ["authors","keywords"].includes(k) ? v.split(/[;；]/).map(x => x.trim()).filter(Boolean) : k === "year" ? (+v || 0) : v; }
      try { await api(`/api/ai/catalog/${f.dataset.w}/confirm`, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(o)}); loadMine(); }
      catch (er) { toast(er.message); } };
    f.querySelector("[data-rej]").onclick = async () => { await api(`/api/ai/catalog/${f.dataset.w}/reject`, {method: "POST"}); loadDrafts(); };
  });
}

/* ---------- AI librarian ---------- */
const getPicked = () => { try { return JSON.parse(localStorage.getItem("wq-picked") || "[]"); } catch { return []; } };
const setPicked = p => { localStorage.setItem("wq-picked", JSON.stringify(p)); renderPicked(); };
function renderPicked() {
  const p = getPicked();
  $("#picked").innerHTML = p.length ? p.map(x => `<span class="chip on" data-x="${x.id}" title="×">${esc(x.title.slice(0, 30))} ×</span>`).join("") : `<span class="muted small">${t("picked_none")}</span>`;
  $("#picked").onclick = e => { const c = e.target.closest("[data-x]"); if (c) setPicked(getPicked().filter(x => x.id !== +c.dataset.x)); };
}
async function loadAsk(p) {
  if (p.get("mode")) $("#askmode").value = p.get("mode");
  renderPicked();
  const h = await api("/api/ai/history").catch(() => []);
  $("#history").innerHTML = h.map(x => `<li><a data-qa="${x.id}">${esc(x.question.slice(0, 40))}</a></li>`).join("") || "<li class=muted>—</li>";
  $("#history").onclick = async e => { const a = e.target.closest("[data-qa]"); if (a) renderAnswer(await api("/api/ai/history/" + a.dataset.qa)); };
}
$("#askf").onsubmit = async e => {
  e.preventDefault(); const q = $("#askq").value.trim(); if (!q) return;
  const mode = $("#askmode").value; const ids = getPicked().map(x => x.id);
  $("#answer").innerHTML = `<div class="ans muted">${t("thinking")}</div>`;
  try {
    const r = await api("/api/ai/ask", {method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({question: q, mode, work_ids: mode === "ask" ? [] : ids})});
    renderAnswer(r); loadAsk(new URLSearchParams());
  } catch (er) { $("#answer").innerHTML = `<div class="notfound">${esc(er.message)}</div>`; }
};
const sent = s => `${esc(s.text)}${s.cites.map(c => `<sup><a data-n="${c}">${c}</a></sup>`).join("")}`;
function evLink(e) {
  if (e.kind !== "fulltext" || !e.record_id) return "";
  const m = /^p\.(\d+)$/.exec(e.loc || ""); const at = m ? `&page=${m[1]}` : e.seq != null ? `&seq=${e.seq}` : "";
  return ` · <a href="/reader?work=${e.work_id}&rec=${e.record_id}${at}" target="_blank">${t("open_src")}</a>`;
}
function renderAnswer(r) {
  let body = "";
  if (r.mode === "compare") {
    const titles = Object.fromEntries((r.evidence || []).map(e => [e.work_id, e.title]));
    body = (r.books || []).map(b => `<h4>${esc(titles[b.work_id] || t("book_label") + " " + b.work_id)}</h4><p>${b.sentences.map(sent).join(" ") || "—"}</p>`).join("") +
      (r.summary?.length ? `<h4>${t("summary")}</h4><p>${r.summary.map(sent).join(" ")}</p>` : "");
  } else body = `<p>${(r.sentences || []).map(sent).join(" ")}</p>`;
  const found = r.mode === "compare" ? r.found : r.found && r.sentences?.length;
  const ev = (r.evidence || []).map(e => `<div class="ev" id="ev${e.n}"><b>[${e.n}]</b> 《${esc(e.title)}》 ${esc(e.loc || "")}${evLink(e)}
      <div class="t">${esc(e.text.slice(0, 400))}${e.text.length > 400 ? "…" : ""}</div></div>`).join("");
  const removed = r.removed?.length ? `<details class="removed"><summary>${t("removed")(r.removed.length)}</summary>${r.removed.map(x => `<div>· ${esc(x.text)} <i>(${esc(x.reason)})</i></div>`).join("")}</details>` : "";
  $("#answer").innerHTML = found
    ? `<div class="ans"><div class="muted small">${esc(r.question)}</div>${body}${removed}<div class="evlist"><h4>${t("evidence")}</h4>${ev}</div></div>`
    : `<div class="notfound"><b>${t("notfound")}</b>${r.suggest ? `<p>${esc(r.suggest)}</p>` : ""}
       ${r.entries?.length ? `<p>${t("try_else")} ${r.entries.map(x => `<a href="${esc(x.url)}" target="_blank">${esc(x.name)} ↗</a>`).join(" · ")}</p>` : ""}${removed}
       ${ev ? `<details class="evlist"><summary>${t("checked_none")}</summary>${ev}</details>` : ""}</div>`;
  $("#answer").onclick = e => { const a = e.target.closest("[data-n]"); if (!a) return;
    document.querySelectorAll(".ev.hit").forEach(x => x.classList.remove("hit")); const ev = $("#ev" + a.dataset.n);
    if (ev) { ev.classList.add("hit"); ev.scrollIntoView({behavior: "smooth", block: "center"}); } };
}

/* ---------- subjects ---------- */
const J = (u, b, m = "POST") => api(u, {method: m, headers: {"Content-Type": "application/json"}, body: JSON.stringify(b)});
const miniList = items => `<div class="mini">${items.map(i => `<div data-w="${i.id}"><span class="tier ${i.best_tier}">${i.best_tier}</span> ${esc(i.title)}<br><small>${esc([i.authors.join(", "), i.year].filter(Boolean).join(" · "))}</small></div>`).join("")}</div>`;
async function loadSubjects(sid) {
  $("#subj-home").classList.toggle("hidden", !!sid); $("#subj-page").classList.toggle("hidden", !sid);
  if (sid) {
    const g = await api("/api/subjects/" + sid);
    $("#subj-page").innerHTML = `<p><a href="#/subjects">${t("back_subj")}</a></p><h2>${esc(L === "zh" ? g.zh : g.en)}</h2>
      <div class="tags">${g.terms.map(x => `<span class="tag">${esc(x)}</span>`).join("")}</div>` +
      Object.entries(g.sections).filter(([, v]) => v.length).map(([k, v]) => `<div class="sec"><h3>${t("sec_" + k)}</h3>${miniList(v)}</div>`).join("");
    $("#subj-page").onclick = e => { const x = e.target.closest("[data-w]"); if (x) openWork(+x.dataset.w); };
    return;
  }
  const ov = await api("/api/subjects");
  $("#subj-cards").innerHTML = ov.map(x => `<a class="card" href="#/subjects/${x.id}" style="text-decoration:none;color:inherit"><b>${esc(L === "zh" ? x.zh : x.en)}</b><span>${t("works_n")(x.count)}</span></a>`).join("");
  loadSubs();
}
async function loadSubs() {
  const ss = await api("/api/subs");
  $("#sublist").innerHTML = ss.map(x => `<span class="chip on" data-s="${x.id}" title="${esc(x.terms.join(" | "))}">${esc(x.topic)} ×</span>`).join("");
  $("#sublist").onclick = async e => { const c = e.target.closest("[data-s]"); if (c) { await api("/api/subs/" + c.dataset.s, {method: "DELETE"}); loadSubs(); } };
}
$("#subf").onsubmit = async e => { e.preventDefault(); const q = $("#subq").value.trim(); if (!q) return;
  try { await J("/api/subs", {topic: q}); $("#subq").value = ""; loadSubs(); } catch (er) { toast(er.message); } };
$("#pathf").onsubmit = async e => {
  e.preventDefault(); const q = $("#pathq").value.trim(); if (!q) return; $("#pathout").innerHTML = `<p class="muted">${t("thinking")}</p>`;
  try { const r = await J("/api/ai/path", {goal: q});
    if (!r.steps.length) { $("#pathout").innerHTML = `<p class="muted">${t("no_path")}</p>`; return; }
    $("#pathout").innerHTML = `<ol class="steps">${r.steps.map(s => `<li><a data-w="${s.work_id}">${esc(s.title)}</a> <span class="tier ${s.best_tier}">${s.best_tier}</span>
      ${s.weeks ? `<span class="muted small">${s.weeks} ${t("weeks")}</span>` : ""}<div>${esc(s.why)}</div>${s.focus ? `<div class="muted small">${esc(s.focus)}</div>` : ""}</li>`).join("")}</ol>
      ${r.note ? `<p class="muted small">${esc(r.note)}</p>` : ""}<button id="pathsave">${t("save_shelf")}</button>`;
    $("#pathout").onclick = e2 => { const x = e2.target.closest("[data-w]"); if (x) openWork(+x.dataset.w); };
    $("#pathsave").onclick = async () => { const sh = await J("/api/shelves", {name: q.slice(0, 60)}); await J(`/api/shelves/${sh.id}/items`, {work_ids: r.steps.map(s => s.work_id)}); toast(t("added") + " · " + sh.name); };
  } catch (er) { $("#pathout").innerHTML = `<p class="bad">${esc(er.message)}</p>`; }
};
$("#revf").onsubmit = async e => {
  e.preventDefault(); const q = $("#revq").value.trim(); if (!q) return; $("#revout").innerHTML = `<p class="muted">${t("thinking")}</p>`;
  try { const r = await J("/api/ai/review", {topic: q});
    const ev = r.evidence.map(x => `<div class="ev" id="rv${x.n}"><b>[${x.n}]</b> <a data-w="${x.work_id}">${esc(x.title)}</a> <span class="muted small">${esc(x.loc)}</span></div>`).join("");
    $("#revout").innerHTML = r.groups.length ? r.groups.map(g => `<h4>${esc(g.theme)}</h4><p>${g.sentences.map(sent).join(" ")}</p>`).join("") +
      (r.gaps ? `<p class="muted small"><b>${t("gaps")}：</b>${esc(r.gaps)}</p>` : "") +
      (r.removed.length ? `<details class="removed"><summary>${t("removed")(r.removed.length)}</summary>${r.removed.map(x => `<div>· ${esc(x.text)}</div>`).join("")}</details>` : "") +
      `<div class="evlist"><h4>${t("evidence")}</h4>${ev}</div>` : `<p class="muted">${t("notfound")}</p>`;
    $("#revout").onclick = e2 => { const x = e2.target.closest("[data-w]"); if (x) openWork(+x.dataset.w);
      const n = e2.target.closest("[data-n]"); if (n) $("#rv" + n.dataset.n)?.scrollIntoView({behavior: "smooth", block: "center"}); };
  } catch (er) { $("#revout").innerHTML = `<p class="bad">${esc(er.message)}</p>`; }
};

/* ---------- journals ---------- */
const jstate = {q: "", subject: "", lang: "", source: "", page: 1};
async function loadJournals(key, p) {
  $("#jr-home").classList.toggle("hidden", !!key); $("#jr-page").classList.toggle("hidden", !key);
  if (key) return journalPage(key);
  if (!$("#jrsubj").dataset.done) {
    const ov = await api("/api/subjects").catch(() => []);
    $("#jrsubj").innerHTML = ov.map(x => `<span class="chip" data-s="${x.id}">${esc(L === "en" ? x.en : L === "zh" ? x.zh : x.zh + " " + x.en)}</span>`).join("");
    $("#jrsubj").dataset.done = "1";
    $("#jrsubj").onclick = e => { const c = e.target.closest("[data-s]"); if (!c) return;
      jstate.subject = jstate.subject === c.dataset.s ? "" : c.dataset.s; jstate.page = 1; listJournals(); };
  }
  listJournals();
}
async function listJournals() {
  document.querySelectorAll("#jrsubj .chip").forEach(c => c.classList.toggle("on", c.dataset.s === jstate.subject));
  const r = await api("/api/journals?" + new URLSearchParams(jstate)).catch(e => ({items: [], total: 0, err: e.message}));
  $("#jrmeta").textContent = r.err || t("jr_count")(r.total);
  $("#jrlist").innerHTML = r.items.map(j => `<li data-k="${esc(j.key)}"><div class="rtitle">${esc(j.title)}</div>
    ${j.alt_title ? `<div class="rby">${esc(j.alt_title)}</div>` : ""}
    <div class="jmeta">${j.publisher ? `<span>${esc(j.publisher)}</span>` : ""}${j.country ? `<span>${esc(j.country)}</span>` : ""}
      ${j.languages.length ? `<span>${esc(j.languages.join(", "))}</span>` : ""}${j.apc ? `<span>${t("apc")}: ${esc(j.apc)}</span>` : ""}</div>
    <div class="tags"><span class="tag">${j.source === "pmc" ? "PubMed Central" : "DOAJ"}</span>${j.held ? `<span class="tier A">${t("jr_held")} ${j.held}</span>` : ""}
      ${j.subjects.slice(0, 4).map(x => `<span class="tag">${esc(x)}</span>`).join("")}</div></li>`).join("");
  $("#jrlist").onclick = e => { const li = e.target.closest("[data-k]"); if (li) location.hash = "/journals/" + encodeURIComponent(li.dataset.k); };
  const pages = Math.ceil(r.total / (r.size || 30));
  $("#jrpager").innerHTML = pages > 1 ? `<button id="jpp" ${jstate.page <= 1 ? "disabled" : ""}>${t("prev")}</button><span class="muted">${jstate.page} / ${pages}</span><button id="jnp" ${jstate.page >= pages ? "disabled" : ""}>${t("next")}</button>` : "";
  if (pages > 1) { $("#jpp").onclick = () => { jstate.page--; listJournals(); }; $("#jnp").onclick = () => { jstate.page++; listJournals(); }; }
}
$("#jrf").onsubmit = e => { e.preventDefault(); Object.assign(jstate, {q: $("#jrq").value.trim(), lang: $("#jrlang").value, source: $("#jrsrc").value, page: 1}); listJournals(); };
async function journalPage(key) {
  $("#jr-page").innerHTML = "…";
  let j; try { j = await api("/api/journals/" + encodeURIComponent(key)); } catch (e) { $("#jr-page").textContent = e.message; return; }
  const kv = [[t("publisher"), j.publisher], [t("country"), j.country], [t("lang"), j.languages.join(", ")], [t("license"), j.license],
    [t("apc"), j.apc], [t("issn"), [j.issn, j.eissn].filter(Boolean).join(" / ")]].filter(x => x[1]);
  $("#jr-page").innerHTML = `<p><a href="#/journals">${t("back_jr")}</a></p><h2>${esc(j.title)}</h2>${j.alt_title ? `<div class="muted">${esc(j.alt_title)}</div>` : ""}
    <dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    ${j.subjects.length ? `<div class="tags">${j.subjects.map(x => `<span class="tag">${esc(x)}</span>`).join("")}</div>` : ""}
    <div class="row" style="margin:14px 0"><button id="jsub" class="${j.subscribed ? "" : "primary"}" ${j.subscribed ? "disabled" : ""}>${j.subscribed ? t("jr_subbed") : t("jr_sub")}</button>
      ${j.url ? `<a href="${esc(j.url)}" target="_blank" rel="noopener"><button>${t("jr_site")} ↗</button></a>` : ""}</div>
    ${!j.harvested ? `<p class="muted small">${t("jr_notharv")}</p>` : ""}
    <div class="two"><div class="card"><h3>${t("jr_held")}（${j.held}）</h3>${j.latest.length ? `<ul class="plain">${j.latest.map(a => `<li><a data-w="${a.id}">${esc(a.title)}</a> <span class="muted small">${a.year || ""}</span></li>`).join("")}</ul>` : "—"}</div>
      <div class="card jlive"><h3>${t("jr_live")}</h3>${j.live.length ? j.live.map(a => `<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.title)}<small>${esc(a.date || "")}</small></a>`).join("") : `<span class="muted small">${j.live_error ? t("livefail") : "—"}</span>`}</div></div>
    <p class="muted small" style="margin-top:12px">${esc(j.attribution)}</p>`;
  $("#jr-page").onclick = e => { const a = e.target.closest("[data-w]"); if (a) openWork(+a.dataset.w); };
  const b = $("#jsub"); if (b && !j.subscribed) b.onclick = async () => { await J("/api/subs", {kind: "journal", target: j.key, topic: j.title}); toast(t("jr_subbed")); journalPage(key); };
}

/* ---------- shelves ---------- */
async function loadShelves(id) {
  const sh = await api("/api/shelves");
  $("#shelflist").innerHTML = sh.map(x => `<li data-s="${x.id}" class="${x.id === id ? "on" : ""}"><span>${esc(x.name)}</span><i>${x.n}</i></li>`).join("");
  $("#shelflist").onclick = e => { const li = e.target.closest("[data-s]"); if (li) location.hash = "/shelves/" + li.dataset.s; };
  if (!id) return;
  const s = await api("/api/shelves/" + id);
  $("#shelfbody").classList.remove("muted");
  $("#shelfbody").innerHTML = `<div class="row" style="align-items:center"><h3 style="flex:1;margin:0">${esc(s.name)}</h3>
      <button id="shren">${t("rename")}</button><button id="shdel">${t("del_shelf")}</button></div>
    <ol class="rlist" style="margin-top:12px">${s.items.map(i => item(i).replace("</li>", `<div style="text-align:right"><button class="ghost small" data-rm="${i.id}">${t("remove")}</button></div></li>`)).join("")}</ol>
    <div class="row" style="align-items:center;margin-top:10px"><label>${t("cite_as")} <select id="cstyle">
      <option value="gbt7714">GB/T 7714</option><option value="apa">APA</option><option value="ieee">IEEE</option><option value="bibtex">BibTeX</option><option value="ris">RIS</option></select></label>
      <a id="cdl" target="_blank">${t("download")}</a></div><textarea class="citebox" id="cbox" readonly></textarea>`;
  const showCite = async () => { const st = $("#cstyle").value; const u = `/api/cite?style=${st}&shelf=${id}`; $("#cdl").href = u;
    $("#cbox").value = await (await fetch(u)).text(); };
  $("#cstyle").onchange = showCite; showCite();
  $("#shelfbody").querySelector(".rlist").onclick = async e => {
    const rm = e.target.closest("[data-rm]"); if (rm) { e.stopPropagation(); await api(`/api/shelves/${id}/items/${rm.dataset.rm}`, {method: "DELETE"}); loadShelves(id); return; }
    const li = e.target.closest("li[data-id]"); if (li) openWork(+li.dataset.id); };
  $("#shren").onclick = async () => { const n = prompt(t("rename"), s.name); if (n) { await J("/api/shelves/" + id, {name: n}, "PUT"); loadShelves(id); } };
  $("#shdel").onclick = async () => { if (confirm(t("del_shelf") + "？")) { await api("/api/shelves/" + id, {method: "DELETE"}); location.hash = "/shelves"; } };
}
$("#shelff").onsubmit = async e => { e.preventDefault(); const n = $("#shelfname").value.trim(); if (!n) return;
  const sh = await J("/api/shelves", {name: n}); $("#shelfname").value = ""; location.hash = "/shelves/" + sh.id; };

/* ---------- admin ---------- */
const fmtTime = s => s ? new Date(s * 1000).toLocaleString(L === "zh" ? "zh-CN" : "en-US") : t("never");
async function loadAdmin() {
  const a = await api("/api/admin");
  $("#admin-sum").innerHTML = [[t("works"), a.works.toLocaleString()], [t("vectors"), a.vectors.toLocaleString()],
    [t("chunks"), a.chunks.toLocaleString()], [t("disk"), (a.disk_bytes / 1e6).toFixed(1) + " MB"], [t("model"), a.embedder]]
    .map(([k, v]) => `<div class="card"><span class="muted small">${k}</span><b>${esc(v)}</b></div>`).join("");
  $("#admin-rows").innerHTML = a.sources.map(s => {
    const st = s.state, job = s.job;
    const status = job?.running ? t("running") : st?.last_error ? `<span class="err">${t("failed")}: ${esc(st.last_error)}</span>` : st?.last_ok ? t("ok") : "—";
    return `<tr><td><b>${esc(s.name)}</b><div class="muted small"${s.probe ? ` title="${esc(s.probe)}"` : ""}>${esc(s.id)}</div></td>
      <td><span class="tier ${s.tier}">${t("t_" + s.tier)}</span></td><td>${s.records.toLocaleString()}</td>
      <td>${st ? fmtTime(st.last_ok) : "—"}</td><td>${status}${job?.log?.length ? `<div class="muted small">${esc(job.log.at(-1))}</div>` : ""}</td>
      <td>${s.harvestable ? `<button data-h="${s.id}" ${job?.running ? "disabled" : ""}>${t("harvest")}</button>` : ""}</td></tr>`;
  }).join("");
  $("#admin-rows").onclick = async e => {
    const b = e.target.closest("[data-h]"); if (!b) return;
    b.disabled = true; await api("/api/harvest/" + b.dataset.h, {method: "POST"}).catch(er => toast(er.message));
    pollAdmin();
  };
  if (a.sources.some(s => s.job?.running)) pollAdmin();
  const ai = await api("/api/ai/status").catch(() => null);
  if (ai) {
    const opt = sel => ai.models.map(m => `<option ${m === sel ? "selected" : ""}>${m}</option>`).join("");
    $("#ai-admin").innerHTML = `<div class="aiform"><span>${ai.key ? "✓ " + t("key_ok") : "✗ " + t("key_no")}</span>
      <span>${t("month")}: <b>$${ai.month_cost.toFixed(2)}</b> / $${ai.cap}</span></div>
      <form class="aiform" id="aiset" style="margin-top:10px"><label>${t("cap")} <input name="monthly_cap_usd" type="number" min="0" step="1" value="${ai.cap}" style="width:80px"></label>
      <label>${t("m_daily")} <select name="model_daily">${opt(ai.model_daily)}</select></label>
      <label>${t("m_deep")} <select name="model_deep">${opt(ai.model_deep)}</select></label><button>${t("save")}</button></form>
      ${Object.keys(ai.by_feature).length ? `<div class="muted small" style="margin-top:8px">${Object.entries(ai.by_feature).map(([k, v]) => `${k} $${v.toFixed(3)}`).join(" · ")}</div>` : ""}`;
    $("#aiset").onsubmit = async e => { e.preventDefault(); const f = e.target; const body = {monthly_cap_usd: f.monthly_cap_usd.value, model_daily: f.model_daily.value, model_deep: f.model_deep.value};
      try { await api("/api/ai/settings", {method: "PUT", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)}); toast("✓"); loadAdmin(); } catch (er) { toast(er.message); } };
  }
}
function pollAdmin() { clearTimeout(pollAdmin.h); pollAdmin.h = setTimeout(() => { if (location.hash.startsWith("#/admin")) loadAdmin(); }, 2500); }

applyLang(); route();
