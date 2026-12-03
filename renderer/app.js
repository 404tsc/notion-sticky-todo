"use strict";
{
const api = window.sticky;
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const md = s => s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : "";

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

let settings = null;          // from the main process; never contains the token
let STATUS = { todo: "未开始", done: "完成" };
const data = { today: null, upcoming: null, follow: null };
const SECS = ["today", "upcoming", "follow"];
const pending = {};           // id -> status we just wrote, until Notion confirms
// sections saved before "upcoming" existed still open it by default
const open = { today: true, upcoming: true, follow: true, ...store.get("sections", {}) };
let collapsed = false;
$("when").value = store.get("when", "today");

function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 2600); }
const rank = p => ({ "高": 0, "high": 0, "中": 1, "medium": 1, "低": 2, "low": 2 }[String(p).toLowerCase()] ?? 3);
const isHigh = p => rank(p) === 0;
const ICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const IGO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';
// "明天", otherwise "周三 12/9"
const dayLabel = s => s === plus(1) ? "明天" : `周${"日一二三四五六"[new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).getDay()]} ${md(s)}`;
const isDone = it => (pending[it.id] ?? it.status) === STATUS.done;

function setDate() { const n = new Date(); $("date").textContent = `${n.getMonth() + 1}月${n.getDate()}日 · 周${"日一二三四五六"[n.getDay()]}`; }

// ---------- rendering ----------
function tag(p, t, c) { const s = document.createElement("span"); s.className = "tag " + (c || ""); s.textContent = t; p.append(s); }
function row(it, kind) {
  const t = today();
  const li = document.createElement("li"); const done = isDone(it); if (done) li.className = "done";
  const ck = document.createElement("button"); ck.className = "ck"; ck.innerHTML = ICK;
  ck.setAttribute("aria-label", (done ? "标记为未完成：" : "标记为完成：") + it.title);
  ck.onclick = () => toggle(it, ck);
  const tx = document.createElement("div"); tx.className = "tx";
  const b = document.createElement("b"); b.textContent = it.title; tx.append(b);
  const tags = document.createElement("div"); tags.className = "tags";
  if (kind === "upcoming" && it.due) tag(tags, dayLabel(it.due));
  if (kind === "follow") {
    if (it.fu && it.fu <= t) tag(tags, it.fu < t ? "该问了 · " + md(it.fu) : "今天该问", "now"); else tag(tags, md(it.fu) + " 跟进");
  }
  if (isHigh(it.pri) && !done) tag(tags, "高优先", "hi");
  if (it.cat) tag(tags, it.cat);
  if (kind === "today" && it.due && it.due < t && !done) tag(tags, "已过期 " + md(it.due), "late");
  if (tags.childNodes.length) tx.append(tags);
  li.append(ck, tx);
  if (/^https:\/\//.test(it.url)) {
    const a = document.createElement("a"); a.className = "go"; a.href = it.url; a.target = "_blank"; a.rel = "noopener";
    a.innerHTML = IGO; a.setAttribute("aria-label", "在 Notion 打开：" + it.title); li.append(a);
  }
  return li;
}
function emptyRow(list, text) { const li = document.createElement("li"); li.className = "empty"; li.textContent = text; list.append(li); }
function render() {
  const t = today();
  if (data.today) {
    const items = [...data.today].sort((a, b) => isDone(a) - isDone(b) || rank(a.pri) - rank(b.pri));
    const left = items.filter(x => !isDone(x));
    const l = $("l-today"); l.textContent = "";
    if (!items.length) emptyRow(l, "今天没有截止的事。下面加一条吧。");
    items.forEach(it => l.append(row(it, "today")));
    $("n-today").textContent = items.length ? `${items.length - left.length}/${items.length}` : "";
    $("cnt").textContent = `${items.length - left.length}/${items.length}`;
    $("prog").style.width = items.length ? `${(items.length - left.length) / items.length * 100}%` : "0";
    $("sub").textContent = left.length ? "下一件：" + left[0].title : (items.length ? "今天的都做完啦 🎉" : "今天没有待办");
  }
  if (data.upcoming) {
    const items = data.upcoming.filter(x => !isDone(x) || pending[x.id]);
    const l = $("l-upcoming"); l.textContent = "";
    if (!items.length) emptyRow(l, "接下来 7 天没有安排");
    items.forEach(it => l.append(row(it, "upcoming")));
    $("n-upcoming").textContent = items.length ? `共 ${items.length} 件` : "";
  }
  if (data.follow) {
    const items = data.follow.filter(x => !isDone(x) || pending[x.id]);
    const due = items.filter(x => x.fu && x.fu <= t && !isDone(x)).length;
    const l = $("l-follow"); l.textContent = "";
    if (!items.length) emptyRow(l, "没有要跟进的事。");
    items.forEach(it => l.append(row(it, "follow")));
    $("n-follow").textContent = items.length ? (due ? `${due} 件该问了 · 共 ${items.length}` : `共 ${items.length}`) : "";
  }
}
function msg(list, text, btn) {
  const l = $(list); l.textContent = "";
  const li = document.createElement("li"); li.className = "msg err";
  const p = document.createElement("div"); p.textContent = text; li.append(p);
  if (btn) { const b = document.createElement("button"); b.className = "btn"; b.textContent = btn[0]; b.onclick = btn[1]; li.append(b); }
  l.append(li);
}

// ---------- sync ----------
let loading = null, lastLoad = 0, timer = 0;
async function load() {
  if (!settings || !settings.hasToken || !settings.database) return;
  if (loading) return loading;
  const ic = $("refresh").firstElementChild; ic.classList.add("spin");
  setDate();
  loading = (async () => {
    const res = await Promise.all([api.todo.today(today()), api.todo.upcoming(today(), plus(7)), api.todo.follow()]);
    let failed = null;
    for (const [i, k] of SECS.entries()) {
      const r = res[i];
      if (r.ok) {
        data[k] = r.data;
        for (const it of data[k]) if (pending[it.id] === it.status) delete pending[it.id];
      } else {
        failed = r.error;
        if (!data[k]) msg("l-" + k, r.error.message, ["重试", load]);
      }
    }
    render();
    const n = new Date();
    if (failed) { $("sync").textContent = data.today || data.upcoming || data.follow ? "同步失败，显示上次结果" : ""; if (!data.today) $("sub").textContent = "未连接 Notion"; toast(failed.message); }
    else $("sync").textContent = `已同步 ${pad(n.getHours())}:${pad(n.getMinutes())}`;
    lastLoad = Date.now();
  })();
  try { await loading; } finally { loading = null; ic.classList.remove("spin"); }
}
function startSync() { clearInterval(timer); load(); timer = setInterval(load, 60000); }
window.addEventListener("focus", () => { if (Date.now() - lastLoad > 30000) load(); });

async function toggle(it, btn) {
  const next = !isDone(it);
  btn.disabled = true; pending[it.id] = next ? STATUS.done : STATUS.todo; render();
  const r = await api.todo.setStatus(it.id, next);
  if (r.ok) { it.status = r.data; toast(next ? "完成 ✓ 已同步到 Notion" : "已恢复为未完成"); }
  else { delete pending[it.id]; render(); toast(r.error.message); }
}

$("add").onsubmit = async ev => {
  ev.preventDefault();
  const t = $("inp").value.trim(); if (!t) return;
  const w = $("when").value; store.set("when", w);
  $("addb").disabled = true; $("addb").textContent = "保存中";
  // today / d1 / d7 set the due date; f1 / f7 set the follow-up date
  const days = { today: 0, d1: 1, d7: 7, f1: 1, f7: 7 }[w] ?? 0;
  const follow = w[0] === "f";
  const r = await api.todo.add(t, follow ? "follow" : "due", plus(days));
  $("addb").disabled = false; $("addb").textContent = "添加";
  if (r.ok) { $("inp").value = ""; toast(follow ? "已加到待跟进" : days ? "已加到接下来" : "已加到今日"); await load(); }
  else toast(r.error.message);
};
$("refresh").onclick = load;

// ---------- window ----------
function applyFold() {
  $("note").classList.toggle("collapsed", collapsed);
  $("fold").setAttribute("aria-expanded", String(!collapsed));
  $("foldp").setAttribute("d", collapsed ? "M6 9l6 6 6-6" : "M6 15l6-6 6 6");
}
function setCollapsed(c) { collapsed = c; applyFold(); api.win.collapse(c); }
$("fold").onclick = () => setCollapsed(!collapsed);
$("bar").ondblclick = e => { if (!e.target.closest("button")) setCollapsed(!collapsed); };
$("close").onclick = () => api.win.close();
function applySecs() {
  for (const k of SECS) {
    $("s-" + k).classList.toggle("open", !!open[k]);
    document.querySelector(`[data-sec="${k}"]`).setAttribute("aria-expanded", String(!!open[k]));
  }
}
document.querySelectorAll(".sh").forEach(b => b.onclick = () => { const k = b.dataset.sec; open[k] = !open[k]; store.set("sections", open); applySecs(); });
const pinLabel = on => { $("pinb").textContent = on ? "置顶：开" : "置顶：关"; $("pinb").setAttribute("aria-pressed", String(on)); };
$("pinb").onclick = async () => { settings.alwaysOnTop = await api.win.pin(!settings.alwaysOnTop); pinLabel(settings.alwaysOnTop); };

// ---------- settings ----------
function showSettings(on) {
  $("settings").hidden = !on; $("main").hidden = on;
  if (on) {
    if (collapsed) setCollapsed(false);
    $("token").value = "";
    $("token").placeholder = settings.hasToken ? "已保存（留空则不修改）" : "ntn_…";
    $("database").value = settings.database;
    document.querySelectorAll("[data-f]").forEach(i => { i.value = settings.fields[i.dataset.f] || ""; });
    document.querySelectorAll("[data-s]").forEach(i => { i.value = settings.status[i.dataset.s] || ""; });
    $("serr").textContent = "";
    $("scancel").hidden = !(settings.hasToken && settings.database);
    $("snote").textContent = settings.encrypted ? "密钥用系统加密保存在本机，不会上传到任何地方。" : "密钥只保存在本机。";
    $("sub").textContent = settings.hasToken && settings.database ? "设置" : "需要连接 Notion";
    (settings.hasToken ? $("database") : $("token")).focus();
  }
}
$("openSettings").onclick = () => showSettings(true);
$("scancel").onclick = () => { showSettings(false); render(); };
$("settings").onsubmit = async ev => {
  ev.preventDefault();
  const token = $("token").value.trim(), database = $("database").value.trim();
  if (!token && !settings.hasToken) { $("serr").textContent = "请填写 Notion 密钥。"; return; }
  if (!database) { $("serr").textContent = "请填写数据库链接。"; return; }
  const fields = {}, status = {};
  document.querySelectorAll("[data-f]").forEach(i => { if (i.value.trim()) fields[i.dataset.f] = i.value.trim(); });
  document.querySelectorAll("[data-s]").forEach(i => { if (i.value.trim()) status[i.dataset.s] = i.value.trim(); });
  $("ssave").disabled = true; $("ssave").textContent = "正在连接…"; $("serr").textContent = "";
  const r = await api.settings.save({ token, database, fields, status });
  $("ssave").disabled = false; $("ssave").textContent = "保存并连接";
  if (!r.ok) { $("serr").textContent = r.error.message; return; }
  settings = await api.settings.get(); STATUS = settings.status;
  $("dbname").textContent = "同步自 Notion · " + r.data.name;
  store.set("dbname", r.data.name);
  data.today = data.upcoming = data.follow = null;
  $("l-today").innerHTML = '<li class="msg">正在读取今日待办…</li>'; $("l-upcoming").innerHTML = '<li class="msg">正在读取接下来的安排…</li>'; $("l-follow").innerHTML = '<li class="msg">正在读取待跟进…</li>';
  showSettings(false); toast("已连接 Notion"); startSync();
};

// ---------- start ----------
(async () => {
  setDate(); applySecs();
  settings = await api.settings.get();
  STATUS = settings.status;
  collapsed = settings.collapsed; applyFold(); pinLabel(settings.alwaysOnTop);
  const name = store.get("dbname", ""); if (name) $("dbname").textContent = "同步自 Notion · " + name;
  if (!settings.hasToken || !settings.database) showSettings(true);
  else startSync();
})();
}
