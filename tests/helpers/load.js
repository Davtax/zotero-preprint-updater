// Loads the plugin's src/*.js files into a VM context with a stubbed `Zotero` global.
// Tests are fully offline: HTTP is answered by `routes` (url regex -> response).
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..", "..");
const { makeLocalization } = require("./fluent");

function createZotero({ prefs = {}, routes = [], files = {}, locale = "en-US" } = {}) {
  const calls = [];
  const Localization = makeLocalization(path.join(ROOT, "locale", locale, "preprint-updater.ftl"));
  const Zotero = {
    getMainWindow: () => ({ Localization }),
    isWin: false,
    DataDirectory: { dir: "/data" },
    debug: () => {},
    logError: () => {},
    Promise: { delay: (ms) => new Promise((r) => setTimeout(r, ms)) },
    Prefs: { get: (name) => prefs[name.replace("extensions.preprint-updater.", "")] },
    ItemTypes: { getName: (id) => id },
    CreatorTypes: { getName: (id) => id },
    Items: { getByLibraryAndKey: () => null, get: () => null },
    File: {
      getContentsAsync: async (p) => {
        if (!(p in files)) throw new Error("ENOENT");
        return files[p];
      },
      putContentsAsync: async (p, text) => { files[p] = text; },
    },
    HTTP: {
      async request(method, url, opts = {}) {
        calls.push({ method, url, body: opts.body, t: Date.now() });
        const route = routes.find((r) => r.match.test(url) && (!r.method || r.method === method));
        const res = route ? (typeof route.reply === "function" ? route.reply(url, opts) : route.reply)
          : { status: 404 };
        const status = res.status ?? 200;
        if (!(opts.successCodes || [200]).includes(status)) {
          const e = new Error("HTTP " + status);
          e.status = status;
          e.xmlhttp = { getResponseHeader: (h) => (res.headers || {})[h] ?? null };
          throw e;
        }
        const text = typeof res.body === "string" ? res.body : JSON.stringify(res.body ?? null);
        return { status, responseText: text, response: opts.responseType === "json" ? JSON.parse(text) : text };
      },
    },
  };
  return { Zotero, calls, files };
}

function loadPlugin(opts = {}, modules = ["detect", "cache", "lookup", "migrate"]) {
  const z = createZotero(opts);
  const ctx = vm.createContext({ Zotero: z.Zotero, console, setTimeout });
  const read = (f) => fs.readFileSync(path.join(ROOT, "src", f + ".js"), "utf8");
  vm.runInContext(read("core") + "\nthis.PreprintUpdater = PreprintUpdater;", ctx);
  for (const m of modules) vm.runInContext(read(m), ctx);
  return { PU: ctx.PreprintUpdater, ...z };
}

/** Fake Zotero item for Detect.describe / Migrate. */
function fakeItem({ key = "ITEM0001", type = "preprint", fields = {}, creators = [], tags = [],
  related = [], attachments = [], notes = [], libraryID = 1 } = {}) {
  return {
    key, libraryID, itemTypeID: type, relatedItems: related,
    isRegularItem: () => true,
    getField: (f) => {
      if (f === "DOI" && type === "book") throw new Error("no DOI field");
      return fields[f] ?? "";
    },
    getCreators: () => creators,
    getTags: () => tags,
    hasTag: (t) => tags.some((x) => x.tag === t),
    getAttachments: () => attachments,
    getNotes: () => notes,
  };
}

/** Candidate info object as produced by Detect.describe. */
let n = 0;
function info(o = {}) {
  return { item: { key: "K" + n++, libraryID: 1 }, doi: null, arxiv: null, title: "", authors: [], year: "", ...o };
}

module.exports = { loadPlugin, fakeItem, info, ROOT };
