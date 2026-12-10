// Keeps the Fluent files complete and in sync with the code.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { load, format } = require("./helpers/fluent");
const { loadPlugin, ROOT } = require("./helpers/load");

const LOCALE_DIR = path.join(ROOT, "locale");
const locales = fs.readdirSync(LOCALE_DIR);
const bundles = Object.fromEntries(locales.map((l) => [l, load(path.join(LOCALE_DIR, l, "preprint-updater.ftl"))]));

/** Every "ppu-…" id referenced in code and markup. Dynamic ids are listed explicitly. */
function usedIds() {
  const files = [
    ...fs.readdirSync(path.join(ROOT, "src")).map((f) => path.join(ROOT, "src", f)),
    ...fs.readdirSync(path.join(ROOT, "content")).filter((f) => /\.(js|xhtml)$/.test(f))
      .map((f) => path.join(ROOT, "content", f)),
    path.join(ROOT, "preferences.xhtml"),
  ];
  const ids = new Set();
  for (const f of files) {
    for (const m of fs.readFileSync(f, "utf8").matchAll(/\bppu-[a-z0-9-]+[a-z0-9]/g)) ids.add(m[0]);
  }
  // Built dynamically: "ppu-action-" + action, "ppu-stage-" + stage
  for (const a of ["migrate", "browser", "skip", "dismiss"]) ids.add("ppu-action-" + a);
  for (const s of ["checking", "semantic-scholar", "title-search"]) ids.add("ppu-stage-" + s);
  for (const prefix of ["ppu-action-", "ppu-stage-"]) ids.delete(prefix.slice(0, -1));
  return ids;
}

test("there is an en-US locale and at least one translation", () => {
  assert.ok(locales.includes("en-US"));
  assert.ok(locales.length >= 2, `locales: ${locales}`);
});

test("every id used in the code exists in every locale", () => {
  const missing = [];
  for (const id of usedIds()) {
    for (const l of locales) if (!bundles[l].has(id)) missing.push(`${l}: ${id}`);
  }
  assert.deepEqual(missing, []);
});

test("all locales define the same messages and attributes", () => {
  const shape = (b) => [...b].map(([id, m]) => `${id}${m.value != null ? "" : ""}[${Object.keys(m.attrs).sort()}]`).sort();
  for (const l of locales) assert.deepEqual(shape(bundles[l]), shape(bundles["en-US"]), `locale ${l}`);
});

test("no unused messages are left in en-US", () => {
  const used = usedIds();
  const unused = [...bundles["en-US"].keys()].filter((id) => !used.has(id));
  assert.deepEqual(unused, []);
});

test("every message renders in every locale for 1 and for many", () => {
  const args = (n) => ({ count: n, checked: n, found: n, migrated: n, pdfs: n, total: n, done: n, cached: n,
    stage: "S", title: "T", message: "M", tag: "_tag" });
  for (const l of locales) {
    for (const [id, m] of bundles[l]) {
      for (const n of [1, 3]) {
        for (const p of [m.value, ...Object.values(m.attrs)].filter(Boolean)) {
          const s = format(p, args(n));
          assert.ok(!/[{}]/.test(s), `${l} ${id} left braces: ${s}`);
          assert.ok(s.trim(), `${l} ${id} is empty`);
        }
      }
    }
  }
});

test("plurals pick the right variant", () => {
  const en = bundles["en-US"], de = bundles.de;
  assert.equal(format(en.get("ppu-summary-skipped").value, { count: 1 }), "1 skipped (will be suggested again next time).");
  assert.match(format(en.get("ppu-summary-trashed").value, { count: 2 }), /^2 old preprints/);
  assert.match(format(de.get("ppu-summary-trashed").value, { count: 2 }), /^2 alte Preprints/);
});

test("PU.str uses the locale, and falls back to the id when a message is missing", () => {
  const de = loadPlugin({ locale: "de" });
  assert.equal(de.PU.str("ppu-action-dismiss"), "Nicht dieselbe Arbeit");
  const en = loadPlugin();
  assert.equal(en.PU.str("ppu-alert-no-candidates"), "No preprints or DOI-less journal articles found.");
  assert.equal(en.PU.str("ppu-does-not-exist"), "ppu-does-not-exist");
});

test("UI texts come from the locale (German summary and progress)", () => {
  const { PU } = loadPlugin({ locale: "de" }, ["detect", "cache", "lookup", "migrate", "ui"]);
  const t = PU.UI.summaryText({ migrated: 2, pdfs: 1, trashed: 0, opened: 0, dismissed: 0, skipped: 0, failed: [] });
  assert.equal(t, "2 Einträge übernommen (1 PDF automatisch heruntergeladen).");
  assert.equal(PU.UI.progressText({ stage: "title-search", found: 1, total: 4, cached: 0 }),
    "Titelsuche · 1 gefunden · 4 zu prüfen");
  assert.deepEqual(Object.keys(PU.UI.actionLabels()), ["migrate", "browser", "skip", "dismiss"]);
});
