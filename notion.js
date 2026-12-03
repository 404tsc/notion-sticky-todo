// Talks to the official Notion API (https://developers.notion.com).
// Runs in Electron's main process: browsers block direct calls to api.notion.com (CORS),
// and keeping the token here means the page itself never sees it.
"use strict";

const API = "https://api.notion.com/v1";
const VERSION = "2025-09-03";

class NotionError extends Error {
  constructor(message, code, status) { super(message); this.code = code; this.status = status; }
}

// Pull the 32-hex-char ID out of a Notion link (or accept a bare ID, with or without dashes).
function parseId(input) {
  const s = String(input || "").trim();
  const path = s.split(/[?#]/)[0].replace(/-/g, "");
  const m = path.match(/([0-9a-f]{32})(?!.*[0-9a-f]{32})/i);
  if (!m) return "";
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function explain(status, body) {
  const code = body && body.code;
  if (status === 401 || code === "unauthorized") return "Notion 密钥无效：请检查是否完整复制了集成的 Internal Integration Secret。";
  if (status === 404 || code === "object_not_found") return "找不到这个数据库：请确认链接正确，并且已经在数据库右上角 ··· → 连接 里添加了你的集成。";
  if (status === 403 || code === "restricted_resource") return "集成没有权限：请在集成设置里打开「读取 / 更新 / 插入内容」权限。";
  if (status === 429 || code === "rate_limited") return "Notion 请求太频繁，稍后会自动重试。";
  if (status >= 500) return "Notion 暂时没响应，稍后会自动重试。";
  return "Notion 返回错误：" + String((body && body.message) || status).slice(0, 160);
}

function createClient(getToken, fetchImpl = globalThis.fetch) {
  async function call(method, path, body) {
    const token = getToken();
    if (!token) throw new NotionError("还没有填写 Notion 密钥。", "no_token", 0);
    let res;
    try {
      res = await fetchImpl(API + path, {
        method,
        headers: { "Authorization": "Bearer " + token, "Notion-Version": VERSION, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw new NotionError("连不上 Notion：请检查网络。", "network", 0);
    }
    let json = null;
    try { json = await res.json(); } catch { /* empty body */ }
    if (!res.ok) throw new NotionError(explain(res.status, json), (json && json.code) || "http_" + res.status, res.status);
    return json;
  }
  return { call };
}

const DEFAULT_FIELDS = { title: "任务名称", status: "状态", priority: "优先级", category: "分类", due: "截止日期", followUp: "跟进日期" };
const DEFAULT_STATUS = { todo: "未开始", done: "完成" };

// Read the value of one property from a page, whatever its type.
function plain(prop) {
  if (!prop) return "";
  switch (prop.type) {
    case "title": return prop.title.map(t => t.plain_text).join("");
    case "rich_text": return prop.rich_text.map(t => t.plain_text).join("");
    case "status": return prop.status ? prop.status.name : "";
    case "select": return prop.select ? prop.select.name : "";
    case "multi_select": return prop.multi_select.map(o => o.name).join(", ");
    case "date": return prop.date ? String(prop.date.start || "").slice(0, 10) : "";
    default: return "";
  }
}

// Everything the sticky note needs, bound to one database and its property names.
function createTodoStore(client, settings) {
  const F = { ...DEFAULT_FIELDS, ...(settings.fields || {}) };
  const S = { ...DEFAULT_STATUS, ...(settings.status || {}) };
  let ds = null; // { id, types: { fieldKey: propertyType } }

  async function connect() {
    const id = parseId(settings.database);
    if (!id) throw new NotionError("数据库链接里找不到 ID：请复制数据库页面的完整链接。", "bad_link", 0);
    let dsId;
    try {
      const db = await client.call("GET", "/databases/" + id);
      if (!db.data_sources || !db.data_sources.length) throw new NotionError("这个数据库里没有数据源。", "no_source", 0);
      dsId = db.data_sources[0].id;
    } catch (e) {
      // The link may point straight at a data source rather than a database.
      if (e.status !== 404 && e.code !== "object_not_found" && e.code !== "validation_error") throw e;
      dsId = id;
    }
    const src = await client.call("GET", "/data_sources/" + dsId);
    const props = src.properties || {};
    const want = { title: ["title"], status: ["status", "select"], due: ["date"], followUp: ["date"] };
    const missing = [], wrong = [], types = {};
    for (const [k, okTypes] of Object.entries(want)) {
      const p = props[F[k]];
      if (!p) missing.push(F[k]);
      else if (!okTypes.includes(p.type)) wrong.push(`${F[k]}（应为${okTypes.includes("date") ? "日期" : okTypes.includes("title") ? "标题" : "状态或单选"}）`);
      else types[k] = p.type;
    }
    if (missing.length) throw new NotionError("数据库里缺少这些字段：" + missing.join("、") + "。可以在设置里改成你的字段名。", "missing_fields", 0);
    if (wrong.length) throw new NotionError("这些字段类型不对：" + wrong.join("、"), "wrong_type", 0);
    for (const k of ["priority", "category"]) if (props[F[k]]) types[k] = props[F[k]].type;
    ds = { id: dsId, types, title: (src.title || []).map(t => t.plain_text).join("") || "待办" };
    return { name: ds.title };
  }

  async function ready() { if (!ds) await connect(); return ds; }

  const statusFilter = (op, value) => ({ property: F.status, [ds.types.status]: { [op]: value } });

  function toItem(page) {
    const p = page.properties || {};
    return {
      id: page.id, url: page.url || "",
      title: plain(p[F.title]) || "（无标题）",
      status: plain(p[F.status]) || S.todo,
      pri: plain(p[F.priority]), cat: plain(p[F.category]),
      due: plain(p[F.due]), fu: plain(p[F.followUp])
    };
  }

  async function queryAll(body) {
    const out = [];
    let cursor;
    do {
      const r = await client.call("POST", `/data_sources/${ds.id}/query`, { ...body, page_size: 100, start_cursor: cursor });
      out.push(...r.results.filter(x => x.object === "page" && !x.in_trash && !x.archived));
      cursor = r.has_more ? r.next_cursor : undefined;
    } while (cursor && out.length < 300);
    return out.map(toItem);
  }

  // Today: due today (done or not, so progress shows), plus anything overdue and not done.
  async function today(date) {
    await ready();
    return queryAll({
      filter: { or: [
        { property: F.due, date: { equals: date } },
        { and: [{ property: F.due, date: { before: date } }, statusFilter("does_not_equal", S.done)] }
      ] }
    });
  }

  // Upcoming: due after today and within the next week, not done, soonest first.
  async function upcoming(date, until) {
    await ready();
    return queryAll({
      filter: { and: [
        { property: F.due, date: { after: date } },
        { property: F.due, date: { on_or_before: until } },
        statusFilter("does_not_equal", S.done)
      ] },
      sorts: [{ property: F.due, direction: "ascending" }]
    });
  }

  // Follow-ups: has a follow-up date and is not done, soonest first.
  async function followUps() {
    await ready();
    return queryAll({
      filter: { and: [{ property: F.followUp, date: { is_not_empty: true } }, statusFilter("does_not_equal", S.done)] },
      sorts: [{ property: F.followUp, direction: "ascending" }]
    });
  }

  async function setStatus(pageId, done) {
    await ready();
    const name = done ? S.done : S.todo;
    await client.call("PATCH", "/pages/" + pageId, { properties: { [F.status]: { [ds.types.status]: { name } } } });
    return name;
  }

  // which: "due" sets the due date (today / upcoming), "follow" sets the follow-up date.
  async function add(title, which, date) {
    await ready();
    const field = which === "follow" ? F.followUp : F.due;
    await client.call("POST", "/pages", {
      parent: { type: "data_source_id", data_source_id: ds.id },
      properties: {
        [F.title]: { title: [{ text: { content: String(title).slice(0, 2000) } }] },
        [F.status]: { [ds.types.status]: { name: S.todo } },
        [field]: { date: { start: date } }
      }
    });
  }

  return { connect, today, upcoming, followUps, setStatus, add, statusNames: S };
}

module.exports = { createClient, createTodoStore, parseId, NotionError, DEFAULT_FIELDS, DEFAULT_STATUS };
