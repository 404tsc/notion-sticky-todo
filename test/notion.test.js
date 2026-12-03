"use strict";
// Exercises notion.js against a fake Notion API, so it runs without a real account.
const test = require("node:test");
const assert = require("node:assert");
const { createClient, createTodoStore, parseId } = require("../notion");

const DB = "0123456789abcdef0123456789abcdef";
const DS = "fedcba98-7654-3210-fedc-ba9876543210";
const DBD = "01234567-89ab-cdef-0123-456789abcdef";

function fakeNotion({ statusType = "status", dbFound = true, schema } = {}) {
  const calls = [];
  const props = schema || {
    "任务名称": { type: "title" }, "状态": { type: statusType }, "截止日期": { type: "date" },
    "跟进日期": { type: "date" }, "优先级": { type: "select" }, "分类": { type: "select" }
  };
  const page = (id, title, extra = {}) => ({
    object: "page", id, url: "https://www.notion.so/" + id.replace(/-/g, ""),
    properties: {
      "任务名称": { type: "title", title: [{ plain_text: title }] },
      "状态": statusType === "status" ? { type: "status", status: { name: extra.status || "未开始" } } : { type: "select", select: { name: extra.status || "未开始" } },
      "截止日期": { type: "date", date: extra.due ? { start: extra.due } : null },
      "跟进日期": { type: "date", date: extra.fu ? { start: extra.fu + "T09:00:00.000+08:00" } : null },
      "优先级": { type: "select", select: extra.pri ? { name: extra.pri } : null },
      "分类": { type: "select", select: null }
    }
  });
  const fetch = async (url, opts) => {
    const path = url.replace("https://api.notion.com/v1", "");
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method: opts.method, path, body, headers: opts.headers });
    const json = (status, data) => ({ ok: status < 300, status, json: async () => data });
    if (opts.headers.Authorization !== "Bearer good") return json(401, { code: "unauthorized", message: "API token is invalid." });
    if (path === "/databases/" + DBD) return dbFound ? json(200, { data_sources: [{ id: DS, name: "待办" }] }) : json(404, { code: "object_not_found" });
    if (path === "/data_sources/" + DS) return json(200, { title: [{ plain_text: "我的待办" }], properties: props });
    if (path === `/data_sources/${DS}/query`) {
      if (body.sorts) return json(200, { results: [page("p3", "问报价", { fu: "2026-12-02" })], has_more: false });
      return json(200, { results: [page("p1", "写周报", { due: "2026-12-03", pri: "高" }), page("p2", "旧事", { due: "2026-11-30" })], has_more: false });
    }
    if (path.startsWith("/pages")) return json(200, { object: "page", id: "new" });
    return json(404, { code: "object_not_found" });
  };
  return { fetch, calls };
}

test("parseId pulls the database ID out of links, not the view ID", () => {
  assert.strictEqual(parseId(`https://www.notion.so/team/My-Todos-${DB}?v=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&pvs=4`), DBD);
  assert.strictEqual(parseId(DB), DBD);
  assert.strictEqual(parseId(DBD), DBD);
  assert.strictEqual(parseId("not a link"), "");
});

test("connect finds the data source and checks the fields", async () => {
  const n = fakeNotion();
  const s = createTodoStore(createClient(() => "good", n.fetch), { database: `https://www.notion.so/x-${DB}` });
  assert.deepStrictEqual(await s.connect(), { name: "我的待办" });
  assert.strictEqual(n.calls[0].headers["Notion-Version"], "2025-09-03");
});

test("connect also accepts a data source link", async () => {
  const n = fakeNotion({ dbFound: false });
  const s = createTodoStore(createClient(() => "good", n.fetch), { database: DS });
  assert.deepStrictEqual(await s.connect(), { name: "我的待办" });
});

test("bad token gives a readable error", async () => {
  const s = createTodoStore(createClient(() => "bad", fakeNotion().fetch), { database: DB });
  await assert.rejects(s.connect(), /密钥无效/);
});

test("missing fields are named", async () => {
  const n = fakeNotion({ schema: { "Name": { type: "title" } } });
  const s = createTodoStore(createClient(() => "good", n.fetch), { database: DB });
  await assert.rejects(s.connect(), /任务名称、状态、截止日期、跟进日期/);
});

test("today and follow-ups query with the right filters and parse pages", async () => {
  const n = fakeNotion();
  const s = createTodoStore(createClient(() => "good", n.fetch), { database: DB });
  const t = await s.today("2026-12-03");
  assert.deepStrictEqual(t.map(x => [x.title, x.due, x.pri, x.status]), [["写周报", "2026-12-03", "高", "未开始"], ["旧事", "2026-11-30", "", "未开始"]]);
  const q = n.calls.find(c => c.path.endsWith("/query")).body;
  assert.deepStrictEqual(q.filter.or[0], { property: "截止日期", date: { equals: "2026-12-03" } });
  assert.deepStrictEqual(q.filter.or[1].and[1], { property: "状态", status: { does_not_equal: "完成" } });
  const f = await s.followUps();
  assert.strictEqual(f[0].fu, "2026-12-02");
});

test("writes use the property's real type (select here)", async () => {
  const n = fakeNotion({ statusType: "select" });
  const s = createTodoStore(createClient(() => "good", n.fetch), { database: DB });
  assert.strictEqual(await s.setStatus("p1", true), "完成");
  const patch = n.calls.find(c => c.method === "PATCH");
  assert.deepStrictEqual(patch.body, { properties: { "状态": { select: { name: "完成" } } } });
  await s.add("买牛奶", "follow", "2026-12-04");
  const post = n.calls.find(c => c.method === "POST" && c.path === "/pages").body;
  assert.deepStrictEqual(post.parent, { type: "data_source_id", data_source_id: DS });
  assert.deepStrictEqual(post.properties["跟进日期"], { date: { start: "2026-12-04" } });
  assert.deepStrictEqual(post.properties["任务名称"], { title: [{ text: { content: "买牛奶" } }] });
});

test("upcoming asks for the next week, not done, soonest first; 'due' adds set the due date", async () => {
  const n = fakeNotion();
  const s = createTodoStore(createClient(() => "good", n.fetch), { database: DB });
  await s.upcoming("2026-12-03", "2026-12-10");
  const q = n.calls.filter(c => c.path.endsWith("/query")).pop().body;
  assert.deepStrictEqual(q.filter.and, [
    { property: "截止日期", date: { after: "2026-12-03" } },
    { property: "截止日期", date: { on_or_before: "2026-12-10" } },
    { property: "状态", status: { does_not_equal: "完成" } }
  ]);
  assert.deepStrictEqual(q.sorts, [{ property: "截止日期", direction: "ascending" }]);
  await s.add("交方案", "due", "2026-12-04");
  const post = n.calls.find(c => c.method === "POST" && c.path === "/pages").body;
  assert.deepStrictEqual(post.properties["截止日期"], { date: { start: "2026-12-04" } });
  assert.strictEqual(post.properties["跟进日期"], undefined);
});

test("custom field and status names are respected", async () => {
  const schema = { Name: { type: "title" }, Status: { type: "status" }, Due: { type: "date" }, "Follow up": { type: "date" } };
  const n = fakeNotion({ schema });
  const s = createTodoStore(createClient(() => "good", n.fetch), {
    database: DB, fields: { title: "Name", status: "Status", due: "Due", followUp: "Follow up" }, status: { todo: "Not started", done: "Done" }
  });
  await s.connect();
  await s.setStatus("p1", false);
  assert.deepStrictEqual(n.calls.find(c => c.method === "PATCH").body, { properties: { Status: { status: { name: "Not started" } } } });
});
