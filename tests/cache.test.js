const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPlugin } = require("./helpers/load");

const item = { key: "ABCD1234", libraryID: 1 };
const DAY = 864e5;

test("unknown items need a check (undefined)", async () => {
  const { PU } = loadPlugin();
  await PU.Cache.load();
  assert.equal(PU.Cache.get(item, 14), undefined);
});

test("found matches never expire; 'not published' expires after maxAge", async () => {
  const { PU } = loadPlugin();
  await PU.Cache.load();
  PU.Cache.set(item, { doi: "10.1/x" });
  PU.Cache.data.items["1/ABCD1234"].t -= 400 * DAY;
  assert.equal(PU.Cache.get(item, 14).doi, "10.1/x");

  PU.Cache.set(item, null);
  assert.equal(PU.Cache.get(item, 14), null);
  PU.Cache.data.items["1/ABCD1234"].t -= 15 * DAY;
  assert.equal(PU.Cache.get(item, 14), undefined);
});

test("save/load round-trips through the data directory; corrupt files reset", async () => {
  const { PU, files } = loadPlugin();
  await PU.Cache.load();
  PU.Cache.set(item, { doi: "10.1/x" });
  await PU.Cache.save();
  assert.ok(files["/data/preprint-updater-cache.json"]);

  const again = loadPlugin({ files });
  await again.PU.Cache.load();
  assert.equal(again.PU.Cache.get(item, 14).doi, "10.1/x");

  const corrupt = loadPlugin({ files: { "/data/preprint-updater-cache.json": "{nope" } });
  await corrupt.PU.Cache.load();
  assert.equal(corrupt.PU.Cache.count(), 0);
});

test("dismiss is per item and DOI, survives save/load, and is reset by clear", async () => {
  const { PU, files } = loadPlugin();
  await PU.Cache.load();
  PU.Cache.dismiss(item, "10.1/wrong");
  assert.ok(PU.Cache.isDismissed(item, "10.1/wrong"));
  assert.ok(!PU.Cache.isDismissed(item, "10.1/other"));
  assert.ok(!PU.Cache.isDismissed({ key: "OTHER001", libraryID: 1 }, "10.1/wrong"));
  await PU.Cache.save();

  const again = loadPlugin({ files });
  await again.PU.Cache.load();
  assert.ok(again.PU.Cache.isDismissed(item, "10.1/wrong"));
  await again.PU.Cache.clear();
  assert.ok(!again.PU.Cache.isDismissed(item, "10.1/wrong"));
});

test("remove and clear", async () => {
  const { PU } = loadPlugin();
  await PU.Cache.load();
  PU.Cache.set(item, null);
  PU.Cache.set({ key: "OTHER001", libraryID: 1 }, null);
  PU.Cache.remove(item);
  assert.equal(PU.Cache.count(), 1);
  await PU.Cache.clear();
  assert.equal(PU.Cache.count(), 0);
});
