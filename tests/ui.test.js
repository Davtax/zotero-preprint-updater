const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPlugin, info } = require("./helpers/load");

function setup(prefs = {}) {
  const p = loadPlugin({ prefs }, ["detect", "cache", "lookup", "migrate", "ui"]);
  const launched = [];
  const migrated = [];
  p.Zotero.launchURL = (u) => launched.push(u);
  p.Zotero.ProgressWindow = function () {
    this.changeHeadline = () => {};
    this.show = () => {};
    this.close = () => {};
    this.ItemProgress = function () { this.setText = () => {}; };
  };
  let id = 500;
  p.PU.Migrate.migrate = async (item, match) => {
    if (item.key === "BROKEN") throw new Error("no metadata");
    migrated.push(item.key);
    return { newItem: { id: id++ }, gotPDF: item.key === "WITHPDF", trashed: true };
  };
  const selected = [];
  const win = { ZoteroPane: { selectItems: async (ids) => selected.push(...ids) } };
  return { ...p, launched, migrated, selected, win };
}

const high = (key, extra = {}) => ({
  info: { ...info({ title: "Paper " + key }), item: { key, libraryID: 1 } },
  match: { doi: "10.1103/" + key.toLowerCase(), url: "https://doi.org/10.1103/" + key.toLowerCase(),
    source: "OpenAlex", confidence: "high", journal: "PRB", ...extra },
});

test("buildRows: confirmed links default to migrate, title guesses to skip", () => {
  const { PU } = setup();
  const rows = PU.UI.buildRows([high("AAA"), high("BBB", { confidence: "medium", foundTitle: "Other" })]);
  assert.equal(rows[0].action, "migrate");
  assert.equal(rows[1].action, "skip");
  assert.equal(rows[1].foundTitle, "Other");
  assert.equal(rows[0].journal, "PRB");
});

test("applyDecisions carries out each choice and keeps going after a failure", async () => {
  const s = setup();
  await s.PU.Cache.load();
  const found = [high("WITHPDF"), high("NOPDF"), high("BROKEN"), high("BROWSE"), high("NOPE"), high("LATER")];
  const res = await s.PU.UI.applyDecisions(s.win, found, {
    WITHPDF: "migrate", NOPDF: "migrate", BROKEN: "migrate", BROWSE: "browser", NOPE: "dismiss", LATER: "skip",
  });
  assert.deepEqual(s.migrated, ["WITHPDF", "NOPDF"]);
  assert.equal(res.migrated, 2);
  assert.equal(res.pdfs, 1);
  assert.equal(res.trashed, 2);
  assert.equal(res.opened, 2, "one browser fallback (counted by migrate) + one 'open in browser only'");
  assert.deepEqual(s.launched, ["https://doi.org/10.1103/browse"]);
  assert.equal(res.dismissed, 1);
  assert.equal(res.skipped, 1);
  assert.equal(res.failed.length, 1);
  assert.match(res.failed[0], /BROKEN.*no metadata/);
  assert.deepEqual([...res.newIDs], [500, 501], "new item ids are returned for selection");
});

test("dismissed matches are remembered and never suggested again", async () => {
  const s = setup();
  await s.PU.Cache.load();
  const f = high("NOPE");
  await s.PU.UI.applyDecisions(s.win, [f], { NOPE: "dismiss" });
  assert.ok(s.PU.Cache.isDismissed(f.info.item, f.match.doi));
  assert.equal(s.PU.Cache.get(f.info.item, 14), null);
});

test("skipped matches stay cached so they are suggested again", async () => {
  const s = setup();
  await s.PU.Cache.load();
  const f = high("LATER");
  s.PU.Cache.set(f.info.item, f.match);
  await s.PU.UI.applyDecisions(s.win, [f], { LATER: "skip" });
  assert.equal(s.PU.Cache.get(f.info.item, 14).doi, f.match.doi);
});

test("migrated items are removed from the cache", async () => {
  const s = setup();
  await s.PU.Cache.load();
  const f = high("NOPDF");
  s.PU.Cache.set(f.info.item, f.match);
  await s.PU.UI.applyDecisions(s.win, [f], { NOPDF: "migrate" });
  assert.equal(s.PU.Cache.get(f.info.item, 14), undefined);
});

test("summaryText mentions every outcome", () => {
  const { PU } = setup();
  const t = PU.UI.summaryText({ migrated: 2, pdfs: 1, trashed: 2, opened: 1, dismissed: 1, skipped: 1, failed: ["X: err"] });
  assert.match(t, /2 items migrated \(1 PDF downloaded automatically\)/);
  assert.match(t, /2 old preprints moved to the trash/);
  assert.match(t, /1 article page opened/);
  assert.match(t, /not the same paper/);
  assert.match(t, /1 skipped/);
  assert.match(t, /Failed:\nX: err/);
  assert.equal(PU.UI.summaryText({ migrated: 0, opened: 0, dismissed: 0, skipped: 0, failed: [] }), "Nothing to do.");
});

test("applyDecisions reports a status per row: spinner first, then tick or cross", async () => {
  const s = setup();
  await s.PU.Cache.load();
  const found = [high("WITHPDF"), high("BROKEN"), high("NOPDF"), high("LATER"), high("BROWSE"), high("NOPE")];
  const events = [];
  await s.PU.UI.applyDecisions(s.win, found,
    { WITHPDF: "migrate", BROKEN: "migrate", NOPDF: "migrate", LATER: "skip", BROWSE: "browser", NOPE: "dismiss" },
    (key, st) => events.push(`${key}:${st.state}${st.gotPDF ? "+pdf" : ""}${st.opened ? "+browser" : ""}${st.message ? "!" + st.message : ""}`));
  assert.deepEqual(events, [
    // quick actions settle first, in their original order
    "LATER:skipped", "BROWSE:browser", "NOPE:dismissed",
    // then each migration: working -> done / failed
    "WITHPDF:working", "WITHPDF:done+pdf",
    "BROKEN:working", "BROKEN:failed!no metadata",
    "NOPDF:working", "NOPDF:done+browser",
  ]);
});

test("a throwing status callback (window closed) doesn't break the migration", async () => {
  const s = setup();
  await s.PU.Cache.load();
  const r = await s.PU.UI.applyDecisions(s.win, [high("NOPDF")], { NOPDF: "migrate" }, () => { throw new Error("dead object"); });
  assert.equal(r.migrated, 1);
});

test("regression: applyDecisions never waits on the main window (it hung the modal dialog)", async () => {
  const s = setup();
  await s.PU.Cache.load();
  let touched = false;
  s.win.ZoteroPane.selectItems = () => { touched = true; return new Promise(() => {}); }; // never resolves
  const r = await s.PU.UI.applyDecisions(s.win, [high("NOPDF")], { NOPDF: "migrate" });
  assert.equal(r.migrated, 1);
  assert.equal(touched, false);
});

test("showDialog selects the new items only after the window has closed", async () => {
  const s = setup();
  await s.PU.Cache.load();
  const order = [];
  s.win.openDialog = (url, name, features, io) => {
    order.push("dialog-open");
    // simulate the user clicking Apply inside the modal window
    return io.process({ NOPDF: "migrate" }, () => {}).then(() => order.push("dialog-closed"));
  };
  s.win.ZoteroPane.selectItems = async (ids) => { order.push("select:" + ids.join(",")); };
  const io = s.PU.UI.showDialog(s.win, [high("NOPDF")], { checked: 1, busyNote: "" });
  // openDialog is modal in Zotero (blocks); emulate by waiting for the process to finish
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(order[0], "dialog-open");
  assert.ok(io.newIDs.length === 1);
});

test("merged items: row flag, 'merged' status and summary line", async () => {
  const s = setup();
  await s.PU.Cache.load();
  const f = high("EXISTS");
  f.existing = true;
  assert.equal(s.PU.UI.buildRows([f])[0].existing, true);
  s.PU.Migrate.migrate = async () => ({ newItem: { id: 900 }, gotPDF: true, trashed: false, merged: true });
  const events = [];
  const res = await s.PU.UI.applyDecisions(s.win, [f], { EXISTS: "migrate" }, (k, st) => events.push(st));
  assert.equal(res.merged, 1);
  assert.equal(events[1].merged, true);
  assert.match(s.PU.UI.summaryText(res), /1 of them was already in your library and was merged/);
});

// ---------------------------------------------------------------- accepted, not published yet

test("accepted match: migrate is told so; no browser fallback is counted; summary names the tag", async () => {
  const s = setup();
  await s.PU.Cache.load();
  let got;
  s.PU.Migrate.migrate = async (item, match) => {
    got = match;
    return { newItem: { id: 9 }, gotPDF: false, trashed: true, accepted: !!match.accepted, keptPDF: true };
  };
  const events = [];
  const f = { ...high("ACC"), accepted: true };
  const res = await s.PU.UI.applyDecisions(s.win, [f], { ACC: "migrate" }, (k, st) => events.push(st));
  assert.equal(got.accepted, true);
  assert.equal(f.match.accepted, undefined, "the cached match object is not changed");
  assert.equal(res.accepted, 1);
  assert.equal(res.opened, 0);
  assert.deepEqual({ ...events.at(-1) }, { state: "done", gotPDF: false, opened: false, merged: false, accepted: true, keptPDF: true });
  const text = s.PU.UI.summaryText(res);
  assert.match(text, /1 article is accepted but not published yet/);
  assert.match(text, /_awaiting-published-PDF/);
});

test("buildRows carries the accepted and pending flags", () => {
  const { PU } = setup();
  const rows = PU.UI.buildRows([{ ...high("A"), accepted: true }, { ...high("B"), pending: true }, high("C")]);
  assert.deepEqual(rows.map((r) => [r.accepted, r.pending, r.action]),
    [[true, false, "migrate"], [false, true, "migrate"], [false, false, "migrate"]]);
});

test("checkPending: only articles that are out now become rows; the rest are counted as waiting", async () => {
  const s = setup();
  const item = (key, doi) => ({ key, libraryID: 1, getField: (f) => ({ DOI: doi, title: "T " + key, publicationTitle: "PRR" })[f] ?? "" });
  const status = { "10.1103/out": "published", "10.1103/notyet": "accepted", "10.1103/busy": undefined };
  s.PU.Lookup.publicationStatus = async (doi) => status[doi];
  const { ready, waiting } = await s.PU.UI.checkPending(
    [item("OUT", "10.1103/out"), item("NOTYET", "10.1103/notyet"), item("BUSY", "10.1103/busy")]);
  assert.equal(waiting, 2);
  assert.equal(ready.length, 1);
  assert.equal(ready[0].pending, true);
  assert.equal(ready[0].info.item.key, "OUT");
  assert.equal(ready[0].match.url, "https://doi.org/10.1103/out");
  assert.equal(ready[0].match.journal, "PRR");
});

test("pending row: 'migrate' gets the published PDF instead of migrating again", async () => {
  const s = setup();
  await s.PU.Cache.load();
  const done = [];
  s.PU.Migrate.completePending = async (item) => {
    done.push(item.key);
    return { newItem: item, gotPDF: item.key === "READY", opened: item.key !== "READY", completed: item.key === "READY" };
  };
  const row = (key) => ({ ...high(key), pending: true, info: { title: key, item: { key, id: key, libraryID: 1 } } });
  const res = await s.PU.UI.applyDecisions(s.win, [row("READY"), row("PAYWALL"), row("LATER")],
    { READY: "migrate", PAYWALL: "migrate", LATER: "skip" });
  assert.deepEqual(done, ["READY", "PAYWALL"]);
  assert.deepEqual(s.migrated, [], "never migrated a second time");
  assert.equal(res.completed, 1);
  assert.equal(res.opened, 1);
  assert.equal(res.migrated, 0);
  assert.match(s.PU.UI.summaryText(res), /1 accepted article is now published/);
});

test("run: a tagged item alone (no preprint candidates) is still checked", async () => {
  const s = setup();
  const alerts = [];
  s.win.alert = (t) => alerts.push(t);
  s.PU.Detect.findCandidates = async () => [];
  const tagged = { key: "TAG", libraryID: 1, getField: (f) => (f === "DOI" ? "10.1103/notyet" : "") };
  s.PU.Migrate.findPending = async () => [tagged];
  s.PU.Lookup.publicationStatus = async () => "accepted";
  await s.PU.UI.run(s.win, [tagged]);
  assert.equal(alerts.length, 1);
  assert.doesNotMatch(alerts[0], /No preprints/);
  assert.match(alerts[0], /1 accepted article is still waiting to be published/);
});
