"use strict";
// The only bridge between the page and the app. The Notion token never crosses it:
// the page can save a new one, but can't read it back.
const { contextBridge, ipcRenderer } = require("electron");
const inv = (ch, ...a) => ipcRenderer.invoke(ch, ...a);

contextBridge.exposeInMainWorld("sticky", {
  settings: { get: () => inv("settings:get"), save: s => inv("settings:save", s), reset: () => inv("settings:reset") },
  todo: {
    today: date => inv("todo:today", date),
    upcoming: (date, until) => inv("todo:upcoming", date, until),
    follow: () => inv("todo:follow"),
    setStatus: (id, done) => inv("todo:setStatus", id, done),
    add: (title, which, date) => inv("todo:add", title, which, date)
  },
  win: { collapse: c => inv("win:collapse", c), pin: on => inv("win:pin", on), minimize: () => inv("win:minimize"), close: () => inv("win:close") }
});
