const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPlugin, fakeItem } = require("./helpers/load");

const { PU } = loadPlugin({ prefs: { checkJournalWithoutDOI: true } });
const D = PU.Detect;

test("extractArxivId: new-style ids from URL, archive ID and DOI", () => {
  assert.equal(D.extractArxivId("http://arxiv.org/abs/2404.10462"), "2404.10462");
  assert.equal(D.extractArxivId("https://arxiv.org/pdf/2404.10462v3"), "2404.10462");
  assert.equal(D.extractArxivId("arXiv:2607.07822 [quant-ph]"), "2607.07822");
  assert.equal(D.extractArxivId("10.48550/arXiv.2101.00001"), "2101.00001");
});

test("extractArxivId: old-style ids and non-matches", () => {
  assert.equal(D.extractArxivId("arXiv:hep-th/9901001"), "hep-th/9901001");
  assert.equal(D.extractArxivId("https://doi.org/10.1103/PhysRevB.23.6851"), null);
  assert.equal(D.extractArxivId(""), null);
});

test("isPreprintDOI recognises preprint servers only", () => {
  assert.ok(D.isPreprintDOI("10.48550/arxiv.2404.10462"));
  assert.ok(D.isPreprintDOI("10.1101/2020.03.22.002386"));
  assert.ok(D.isPreprintDOI("10.31234/osf.io/abcd"));
  assert.ok(!D.isPreprintDOI("10.1103/physrevresearch.7.013101"));
  assert.ok(!D.isPreprintDOI(null));
});

test("normalizeTitle strips case, accents and punctuation", () => {
  assert.equal(D.normalizeTitle("  Mapping of Valley-Splitting: A Study! "), "mapping of valley splitting a study");
  assert.equal(D.normalizeTitle("Café Ünïcode"), "cafe unicode");
});

test("similarity: identical, near-identical and unrelated titles", () => {
  assert.equal(D.similarity("A B C", "a b c"), 1);
  assert.ok(D.similarity("Mapping of valley-splitting by conveyor-mode spin-coherent electron shuttling",
    "Mapping of valley splitting by conveyor-mode spin-coherent electron shuttling") >= 0.9);
  assert.ok(D.similarity("Quantum dots in silicon", "Deep learning for proteins") < 0.2);
  assert.equal(D.similarity("", "x"), 0);
});

test("extractDOI reads the DOI field, falls back to Extra, survives types without DOI", () => {
  assert.equal(D.extractDOI(fakeItem({ fields: { DOI: "10.48550/ARXIV.1" } })), "10.48550/arxiv.1");
  assert.equal(D.extractDOI(fakeItem({ type: "book", fields: { extra: "DOI: 10.1/abc" } })), "10.1/abc");
  assert.equal(D.extractDOI(fakeItem({ type: "book" })), null);
});

test("describe: preprints and DOI-less journal articles are candidates", () => {
  const p = D.describe(fakeItem({
    fields: { title: "T", url: "http://arxiv.org/abs/2404.10462", date: "2024-04-16" },
    creators: [{ lastName: "Heimann", creatorTypeID: "author" }, { lastName: "Ed", creatorTypeID: "editor" }],
  }));
  assert.equal(p.arxiv, "2404.10462");
  assert.equal(p.year, "2024");
  assert.deepEqual([...p.authors], ["Heimann"]);

  assert.ok(D.describe(fakeItem({ type: "journalArticle", fields: { title: "No DOI" } })));
  assert.equal(D.describe(fakeItem({ type: "journalArticle", fields: { DOI: "10.1103/x" } })), null);
  assert.equal(D.describe(fakeItem({ type: "book" })), null);
});

test("describe: checkJournalWithoutDOI=false skips DOI-less journal articles", () => {
  const { PU: PU2 } = loadPlugin({ prefs: { checkJournalWithoutDOI: false } });
  assert.equal(PU2.Detect.describe(fakeItem({ type: "journalArticle" })), null);
});

test("describe: preprints already linked to a published related item are skipped", () => {
  const { PU: PU2, Zotero } = loadPlugin({});
  const published = fakeItem({ key: "PUB00001", type: "journalArticle", fields: { DOI: "10.1103/x" } });
  Zotero.Items.getByLibraryAndKey = (lib, key) => (key === "PUB00001" ? published : null);
  const item = fakeItem({ fields: { DOI: "10.48550/arxiv.1" }, related: ["PUB00001"] });
  assert.equal(PU2.Detect.describe(item), null);
});

test("isPreprintURL recognises preprint servers, not publishers", () => {
  assert.ok(D.isPreprintURL("https://arxiv.org/pdf/2404.02712"));
  assert.ok(D.isPreprintURL("https://www.biorxiv.org/content/10.1101/x.full.pdf"));
  assert.ok(D.isPreprintURL("https://papers.ssrn.com/sol3/x"));
  assert.ok(!D.isPreprintURL("https://scipost.org/10.21468/SciPostPhysCodeb.46/pdf"));
  assert.ok(!D.isPreprintURL("https://notarxiv.org.example.com/x"));
  assert.ok(!D.isPreprintURL(""));
});
