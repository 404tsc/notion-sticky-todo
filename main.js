"use strict";
const { app, BrowserWindow, ipcMain, safeStorage, shell, screen } = require("electron");
const fs = require("fs");
const path = require("path");
const { createClient, createTodoStore, DEFAULT_FIELDS, DEFAULT_STATUS } = require("./notion");

// One fixed settings folder, so the installed .exe and `npm start` share the same settings.
app.setPath("userData", path.join(app.getPath("appData"), "notion-sticky-todo"));

const BAR = 52;
const file = () => path.join(app.getPath("userData"), "settings.json");

// ---------- settings (kept in the app's user-data folder, never in the repo) ----------
let cfg = {};
function load() { try { cfg = JSON.parse(fs.readFileSync(file(), "utf8")); } catch { cfg = {}; } }
function save() { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(cfg, null, 2)); }

function getToken() {
  if (cfg.tokenEnc && safeStorage.isEncryptionAvailable()) {
    try { return safeStorage.decryptString(Buffer.from(cfg.tokenEnc, "base64")); } catch { return ""; }
  }
  return cfg.token || "";
}
function setToken(t) {
  delete cfg.token; delete cfg.tokenEnc;
  if (!t) return;
  if (safeStorage.isEncryptionAvailable()) cfg.tokenEnc = safeStorage.encryptString(t).toString("base64");
  else cfg.token = t;
}

const client = createClient(getToken);
let store = null;
const makeStore = () => (store = createTodoStore(client, { database: cfg.database, fields: cfg.fields, status: cfg.status }));

// ---------- window ----------
let win;
function create() {
  const b = cfg.bounds || { width: 340, height: 460 };
  win = new BrowserWindow({
    width: b.width, height: cfg.collapsed ? BAR : b.height, x: b.x, y: b.y,
    minWidth: 252, minHeight: cfg.collapsed ? BAR : 160, resizable: !cfg.collapsed,
    frame: false, alwaysOnTop: cfg.alwaysOnTop !== false, skipTaskbar: false,
    backgroundColor: "#ffe680", title: "今日待办", show: false,
    icon: fs.existsSync(path.join(__dirname, "build", "icon.png")) ? path.join(__dirname, "build", "icon.png") : undefined,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  // Put it back on screen if the saved position is on a monitor that's gone.
  if (b.x !== undefined) {
    const visible = screen.getAllDisplays().some(d => {
      const a = d.workArea; return b.x < a.x + a.width - 40 && b.x + 40 > a.x && b.y >= a.y - 10 && b.y < a.y + a.height - 40;
    });
    if (!visible) win.center();
  }
  win.loadFile(path.join(__dirname, "renderer", "index.html"));
  win.once("ready-to-show", () => win.show());

  let t;
  const remember = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (win.isDestroyed()) return;
      const r = win.getBounds();
      cfg.bounds = { x: r.x, y: r.y, width: r.width, height: cfg.collapsed ? (cfg.bounds || {}).height || 460 : r.height };
      save();
    }, 400);
  };
  win.on("move", remember);
  win.on("resize", remember);

  // Links (e.g. "open in Notion") go to the real browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", e => e.preventDefault());
}

// ---------- IPC: the page asks, the main process talks to Notion ----------
const wrap = fn => async (_e, ...args) => {
  try { return { ok: true, data: await fn(...args) }; }
  catch (e) { return { ok: false, error: { message: e.message || String(e), code: e.code || "error" } }; }
};

ipcMain.handle("settings:get", () => ({
  hasToken: !!getToken(), database: cfg.database || "",
  fields: { ...DEFAULT_FIELDS, ...(cfg.fields || {}) }, status: { ...DEFAULT_STATUS, ...(cfg.status || {}) },
  collapsed: !!cfg.collapsed, alwaysOnTop: cfg.alwaysOnTop !== false, encrypted: safeStorage.isEncryptionAvailable()
}));

// Check the new settings against Notion before keeping them.
ipcMain.handle("settings:save", wrap(async s => {
  const old = { ...cfg };
  if (s.token) setToken(String(s.token).trim());
  cfg.database = String(s.database || "").trim();
  cfg.fields = s.fields; cfg.status = s.status;
  try { const info = await makeStore().connect(); save(); return info; }
  catch (e) { cfg = old; makeStore(); throw e; }
}));
ipcMain.handle("settings:reset", () => { cfg = { bounds: cfg.bounds }; save(); store = null; return true; });

const need = () => { if (!store) throw Object.assign(new Error("还没有设置 Notion。"), { code: "not_configured" }); return store; };
ipcMain.handle("todo:today", wrap(date => need().today(date)));
ipcMain.handle("todo:upcoming", wrap((date, until) => need().upcoming(date, until)));
ipcMain.handle("todo:follow", wrap(() => need().followUps()));
ipcMain.handle("todo:setStatus", wrap((id, done) => need().setStatus(id, done)));
ipcMain.handle("todo:add", wrap((title, which, date) => need().add(title, which, date)));

ipcMain.handle("win:collapse", (_e, c) => {
  cfg.collapsed = !!c; save();
  const r = win.getBounds(), h = (cfg.bounds && cfg.bounds.height) || 460;
  win.setMinimumSize(252, c ? BAR : 160);
  win.setBounds({ x: r.x, y: r.y, width: r.width, height: c ? BAR : h });
  win.setResizable(!c);
});
ipcMain.handle("win:pin", (_e, on) => { cfg.alwaysOnTop = !!on; save(); win.setAlwaysOnTop(!!on); return !!on; });
ipcMain.handle("win:minimize", () => win.minimize());
ipcMain.handle("win:close", () => win.close());

// ---------- app ----------
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    load();
    if (cfg.database && getToken()) makeStore();
    create();
  });
  app.on("window-all-closed", () => app.quit());
}
