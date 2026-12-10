// Runs src/detect.js + src/cache.js + src/lookup.js in Node with a stubbed Zotero.
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = process.argv[2];
const log = [];
const Zotero = {
  isWin: true,
  DataDirectory: { dir: process.env.TEMP },
  debug: (m) => log.push(m), logError: (e) => console.error("logError", e),
  Promise: { delay: (ms) => new Promise((r) => setTimeout(r, ms)) },
  Prefs: { get: (n) => ({ "extensions.preprint-updater.recheckDays": 14 })[n] ?? "" },
  File: {
    getContentsAsync: async () => { throw new Error("no cache"); },
    putContentsAsync: async () => {},
  },
  HTTP: {
    async request(method, url, o) {
      const t0 = Date.now();
      const r = await fetch(url, { method, body: o.body, headers: o.headers });
      const text = await r.text();
      console.log(`  ${new Date().toISOString().slice(17, 23)} ${r.status} ${method} ${url.slice(0, 95)} (${Date.now() - t0}ms)`);
      if (!o.successCodes.includes(r.status)) {
        const e = new Error("HTTP " + r.status); e.status = r.status;
        e.xmlhttp = { getResponseHeader: (h) => r.headers.get(h) }; throw e;
      }
      return { status: r.status, responseText: text, response: o.responseType === "json" ? JSON.parse(text) : text };
    },
  },
};
const ctx = vm.createContext({ Zotero, console, setTimeout, PreprintUpdater: undefined });
vm.runInContext(fs.readFileSync(path.join(root, "src/core.js"), "utf8") + ";this.PreprintUpdater=PreprintUpdater;", ctx);
for (const f of ["detect", "cache", "lookup"]) vm.runInContext(fs.readFileSync(path.join(root, `src/${f}.js`), "utf8"), ctx);
const PU = ctx.PreprintUpdater;

let n = 0;
const mk = (o) => ({ item: { key: "K" + n++, libraryID: 1 }, doi: null, arxiv: null, authors: [], year: "", ...o });
const cands = [
  mk({ title: "Pulse Engineering via Projection of Response Functions", arxiv: "2404.10462", doi: "10.48550/arxiv.2404.10462", authors: ["Heimann", "Broers", "Mathey"] }),
  mk({ title: "Routing Techniques for Error-Corrected Silicon Spin Qubit Quantum Architectures", arxiv: "2607.07822", doi: "10.48550/arxiv.2607.07822" }),
  mk({ title: "Attention is all you need", arxiv: "1706.03762", authors: ["Vaswani"] }),
  mk({ title: "bioRxiv example", doi: "10.1101/2020.03.22.002386" }),
  mk({ title: "Relation between conductivity and transmission matrix", authors: ["Fisher", "Lee"], year: "1981" }),
];
(async () => {
  const t0 = Date.now();
  const { results, incomplete } = await PU.Lookup.findAll(cands, { onProgress: (t) => console.log("PROGRESS", t) });
  console.log(`\n=== ${((Date.now() - t0) / 1000).toFixed(1)}s, incomplete=${incomplete}`);
  for (const c of cands) console.log(c.title.slice(0, 50).padEnd(52), JSON.stringify(results.get(c.item.key) || null));
  console.log("\nlog:", log.join("\n"));
})();
