const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPlugin, info } = require("./helpers/load");

// Fast limits so tests don't wait on real rate limits
function fastPlugin(opts) {
  const p = loadPlugin(opts);
  const orig = p.PU.Lookup.hostConfig.bind(p.PU.Lookup);
  p.PU.Lookup.hostConfig = () => {
    const c = orig();
    for (const h in c) c[h].interval = 1;
    return c;
  };
  return p;
}

const OA_PUBLISHED = {
  doi: "https://doi.org/10.1103/physrevresearch.7.013101", type: "article",
  primary_location: { source: { display_name: "Physical Review Research" } }, locations: [],
};
const OA_PREPRINT = { doi: "https://doi.org/10.48550/arxiv.2607.07822", type: "preprint", locations: [] };
const ARXIV_FEED = `<feed><entry><id>http://arxiv.org/abs/2404.10462v4</id>
  <arxiv:journal_ref>Phys. Rev. Research 7, 013101 (2025)</arxiv:journal_ref>
  <arxiv:doi>10.1103/PhysRevResearch.7.013101</arxiv:doi></entry>
  <entry><id>http://arxiv.org/abs/2607.07822v2</id></entry></feed>`;

// ------------------------------------------------------------------ helpers

test("cleanDOI and isPublishedDOI", () => {
  const { PU } = loadPlugin();
  const L = PU.Lookup;
  assert.equal(L.cleanDOI("https://doi.org/10.1103/ABC"), "10.1103/abc");
  assert.equal(L.cleanDOI(null), null);
  const i = info({ doi: "10.48550/arxiv.1" });
  assert.ok(L.isPublishedDOI("10.1103/abc", i));
  assert.ok(!L.isPublishedDOI("10.48550/arxiv.1", i));
  assert.ok(!L.isPublishedDOI("10.1101/2020.01.01.1", i));
});

test("withParams skips empty values (no email/key is sent when unset)", () => {
  const { PU } = loadPlugin();
  assert.equal(PU.Lookup.withParams("https://x/y", { a: "1", mailto: "", api_key: undefined }), "https://x/y?a=1");
});

// ------------------------------------------------------------------ request()

test("request: 200 -> xhr, 404 -> null, 500 -> undefined", async () => {
  const { PU } = fastPlugin({ routes: [
    { match: /ok/, reply: { body: { a: 1 } } },
    { match: /boom/, reply: { status: 500 } },
  ] });
  assert.equal((await PU.Lookup.request("https://api.openalex.org/ok")).response.a, 1);
  assert.equal(await PU.Lookup.request("https://api.openalex.org/missing"), null);
  assert.equal(await PU.Lookup.request("https://api.openalex.org/boom"), undefined);
});

test("request: 429 pauses only that host, honouring Retry-After", async () => {
  const { PU, calls } = fastPlugin({ routes: [
    { match: /semanticscholar/, reply: { status: 429, headers: { "Retry-After": "900" } } },
    { match: /openalex/, reply: { body: {} } },
  ] });
  const L = PU.Lookup;
  assert.equal(await L.request("https://api.semanticscholar.org/a"), undefined);
  const until = L.blockedUntil.get("api.semanticscholar.org");
  assert.ok(until - Date.now() > 890e3, "Retry-After of 900 s is respected");
  assert.equal(await L.request("https://api.semanticscholar.org/b"), undefined);
  assert.equal(calls.filter((c) => c.url.includes("semanticscholar")).length, 1, "no request while paused");
  assert.ok(await L.request("https://api.openalex.org/c"), "other hosts keep working");
});

test("Limiter enforces spacing and concurrency", async () => {
  const { PU } = loadPlugin();
  const lim = new PU.Limiter(40, 1);
  const starts = [];
  let active = 0, maxActive = 0;
  await Promise.all([1, 2, 3].map(() => lim.run(async () => {
    starts.push(Date.now()); active++; maxActive = Math.max(maxActive, active);
    await new Promise((r) => setTimeout(r, 5)); active--;
  })));
  assert.equal(maxActive, 1);
  assert.ok(starts[1] - starts[0] >= 35 && starts[2] - starts[1] >= 35, `spacing ${starts}`);
});

// ------------------------------------------------------------------ providers

test("openalex: published work, still-preprint work, and journal location", async () => {
  const { PU } = fastPlugin({ routes: [
    { match: /arxiv\.2404/, reply: { body: OA_PUBLISHED } },
    { match: /arxiv\.2607/, reply: { body: OA_PREPRINT } },
    { match: /10\.1101/, reply: { body: { doi: "https://doi.org/10.1101/x", type: "preprint", locations: [
      { doi: "https://doi.org/10.1101/x", source: { type: "repository" } },
      { doi: "https://doi.org/10.1038/nature1", source: { type: "journal", display_name: "Nature" } },
    ] } } },
  ] });
  const m = await PU.Lookup.openalex(info({ arxiv: "2404.10462" }));
  assert.equal(m.doi, "10.1103/physrevresearch.7.013101");
  assert.equal(m.journal, "Physical Review Research");
  assert.equal(await PU.Lookup.openalex(info({ arxiv: "2607.07822" })), null);
  assert.equal((await PU.Lookup.openalex(info({ doi: "10.1101/x" }))).doi, "10.1038/nature1");
  assert.equal(await PU.Lookup.openalex(info({})), null, "no identifier -> no request");
});

test("openalex sends API key and email only when set", async () => {
  const { PU, calls } = fastPlugin({ prefs: { openalexApiKey: "KEY", crossrefMailto: "a@b.c" },
    routes: [{ match: /openalex/, reply: { body: OA_PREPRINT } }] });
  await PU.Lookup.openalex(info({ arxiv: "2607.07822" }));
  assert.match(calls[0].url, /api_key=KEY/);
  assert.match(calls[0].url, /mailto=a%40b\.c/);

  const bare = fastPlugin({ routes: [{ match: /openalex/, reply: { body: OA_PREPRINT } }] });
  await bare.PU.Lookup.openalex(info({ arxiv: "2607.07822" }));
  assert.doesNotMatch(bare.calls[0].url, /api_key|mailto/);
});

test("crossrefRelation: follows is-preprint-of, never queried for arXiv DOIs", async () => {
  const { PU, calls } = fastPlugin({ routes: [{ match: /crossref/, reply: { body: { message: {
    relation: { "is-preprint-of": [{ "id-type": "doi", id: "10.1016/j.cell.1" }] } } } } }] });
  assert.equal((await PU.Lookup.crossrefRelation(info({ doi: "10.31234/osf.io/x" }))).doi, "10.1016/j.cell.1");
  assert.equal(await PU.Lookup.crossrefRelation(info({ doi: "10.48550/arxiv.1" })), null);
  assert.equal(calls.length, 1);
});

test("biorxiv: published_doi found on medRxiv after bioRxiv miss", async () => {
  const { PU } = fastPlugin({ routes: [
    { match: /pubs\/biorxiv/, reply: { body: { collection: [] } } },
    { match: /pubs\/medrxiv/, reply: { body: { collection: [{ published_doi: "10.1038/s1", published_journal: "Nature" }] } } },
  ] });
  const m = await PU.Lookup.biorxiv(info({ doi: "10.1101/2020.01.01.1" }));
  assert.equal(m.doi, "10.1038/s1");
  assert.equal(m.source, "medrxiv API");
});

test("arxivBatch: one request for many ids, parses doi and journal_ref", async () => {
  const { PU, calls } = fastPlugin({ routes: [{ match: /export\.arxiv/, reply: { body: ARXIV_FEED } }] });
  const a = info({ arxiv: "2404.10462" }), b = info({ arxiv: "2607.07822" }), c = info({});
  const got = new Map();
  await PU.Lookup.arxivBatch([a, b, c], (i, m) => got.set(i, m));
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /id_list=2404\.10462,2607\.07822/);
  assert.equal(got.get(a).doi, "10.1103/physrevresearch.7.013101");
  assert.equal(got.get(b), null);
  assert.ok(!got.has(c));
});

test("semanticScholarBatch: POSTs ids, maps answers by position, sends key header", async () => {
  const { PU, calls } = fastPlugin({ prefs: { s2ApiKey: "S2KEY" }, routes: [{ match: /paper\/batch/, method: "POST",
    reply: { body: [{ externalIds: { DOI: "10.1103/A" }, journal: { name: "PRB" } }, null] } }] });
  const a = info({ arxiv: "1" }), b = info({ doi: "10.31234/x" });
  const got = new Map();
  await PU.Lookup.semanticScholarBatch([a, b], (i, m) => got.set(i, m));
  assert.deepEqual(JSON.parse(calls[0].body).ids, ["arXiv:1", "DOI:10.31234/x"]);
  assert.equal(got.get(a).doi, "10.1103/a");
  assert.equal(got.get(b), null);
});

test("crossrefTitle: accepts close title + matching authors, rejects others", async () => {
  const items = [
    { DOI: "10.1/wrong", title: ["Something else entirely"], author: [{ family: "Lee" }] },
    { DOI: "10.1103/PhysRevB.23.6851", title: ["Relation between conductivity and transmission matrix"],
      author: [{ family: "Fisher" }, { family: "Lee" }], "container-title": ["Physical Review B"] },
  ];
  const { PU } = fastPlugin({ routes: [{ match: /crossref/, reply: { body: { message: { items } } } }] });
  const m = await PU.Lookup.crossrefTitle(info({
    title: "Relation between conductivity and transmission matrix", authors: ["Fisher", "Lee"] }));
  assert.equal(m.doi, "10.1103/physrevb.23.6851");
  assert.equal(m.confidence, "medium");

  const none = await PU.Lookup.crossrefTitle(info({
    title: "Relation between conductivity and transmission matrix", authors: ["Nobody"] }));
  assert.equal(none, null, "author mismatch is rejected");
});

// ------------------------------------------------------------------ findAll()

function pipelinePlugin(extraRoutes = [], prefs = {}) {
  return fastPlugin({ prefs: { recheckDays: 14, ...prefs }, routes: [
    ...extraRoutes,
    { match: /openalex.*arxiv\.2404/, reply: { body: OA_PUBLISHED } },
    { match: /openalex/, reply: { body: OA_PREPRINT } },
    { match: /export\.arxiv/, reply: { body: ARXIV_FEED } },
    { match: /semanticscholar/, reply: { status: 429 } },
    { match: /api\.crossref\.org\/works\?/, reply: { body: { message: { items: [] } } } },
  ] });
}

test("findAll: finds published papers and caches definite answers", async () => {
  const { PU } = pipelinePlugin();
  const pub = info({ arxiv: "2404.10462", title: "Pulse" }), unpub = info({ arxiv: "2607.07822", title: "Routing" });
  const { results, incomplete } = await PU.Lookup.findAll([pub, unpub]);
  assert.equal(results.get(pub.item.key).doi, "10.1103/physrevresearch.7.013101");
  assert.ok(!results.has(unpub.item.key));
  assert.equal(incomplete, 0, "Semantic Scholar 429 doesn't matter: OpenAlex/arXiv answered");
  assert.equal(PU.Cache.get(unpub.item, 14), null);
});

test("findAll: second run uses the cache, force bypasses it", async () => {
  const { PU, calls } = pipelinePlugin();
  const unpub = info({ arxiv: "2607.07822", title: "Routing" });
  await PU.Lookup.findAll([unpub]);
  const n = calls.length;
  await PU.Lookup.findAll([unpub]);
  assert.equal(calls.length, n, "no requests for a cached item");
  await PU.Lookup.findAll([unpub], { force: true });
  assert.ok(calls.length > n);
});

test("findAll: temporary failures everywhere -> incomplete, not cached", async () => {
  const { PU } = fastPlugin({ prefs: { recheckDays: 14 }, routes: [{ match: /./, reply: { status: 503 } }] });
  const i = info({ arxiv: "2607.07822", title: "Routing" });
  const { incomplete } = await PU.Lookup.findAll([i]);
  assert.equal(incomplete, 1);
  assert.equal(PU.Cache.get(i.item, 14), undefined);
});

test("findAll: a dismissed DOI is not suggested again", async () => {
  const { PU } = pipelinePlugin();
  const pub = info({ arxiv: "2404.10462", title: "Pulse" });
  await PU.Cache.load();
  PU.Cache.dismiss(pub.item, "10.1103/physrevresearch.7.013101");
  const { results } = await PU.Lookup.findAll([pub], { force: true });
  assert.ok(!results.has(pub.item.key));
});

test("findAll: disabled sources are not contacted", async () => {
  const { PU, calls } = pipelinePlugin([], {
    useOpenAlex: false, useSemanticScholar: false, useTitleSearch: false, useCrossref: false });
  await PU.Lookup.findAll([info({ arxiv: "2404.10462", doi: "10.48550/arxiv.2404.10462", title: "Pulse" })]);
  assert.ok(calls.length > 0 && calls.every((c) => c.url.includes("export.arxiv.org")));
});

test("openalex: returns the publisher's PDF link (published version only, never arXiv)", async () => {
  const { PU } = fastPlugin({ routes: [
    { match: /SciPost/i, reply: { body: { doi: "https://doi.org/10.21468/scipostphyscodeb.46", type: "article",
      primary_location: { source: { display_name: "SciPost Physics Codebases" } }, locations: [
        { version: "publishedVersion", pdf_url: "https://scipost.org/10.21468/SciPostPhysCodeb.46/pdf", source: { type: "journal" } },
        { version: "submittedVersion", pdf_url: "https://arxiv.org/pdf/2404.02712", source: { type: "repository" } },
      ] } } },
    { match: /paywalled/, reply: { body: { doi: "https://doi.org/10.1088/x", type: "article", locations: [
        { version: "publishedVersion", pdf_url: null, source: { type: "journal" } },
        { version: "submittedVersion", pdf_url: "https://arxiv.org/pdf/2403.15909", source: { type: "repository" } },
      ] } } },
  ] });
  const sci = await PU.Lookup.openalex(info({ doi: "10.48550/scipost" }));
  assert.equal(sci.pdfUrl, "https://scipost.org/10.21468/SciPostPhysCodeb.46/pdf");
  const pay = await PU.Lookup.openalex(info({ doi: "10.48550/paywalled" }));
  assert.equal(pay.pdfUrl, undefined, "no arXiv PDF offered as the published PDF");
});

// ------------------------------------------------------------------ accepted, not published yet

// Shape of real Crossref records (APS), trimmed: deposited at acceptance vs. published
const CR_ACCEPTED = {
  DOI: "10.1103/fwl3-s8f5", type: "journal-article", accepted: { "date-parts": [[2026, 12, 5]] },
  license: [{ "content-version": "am", URL: "https://link.aps.org/licenses/aps-default-license" }],
  "container-title": ["Physical Review Research"], "reference-count": 0,
};
const CR_PUBLISHED = {
  DOI: "10.1103/physrevresearch.7.033001", type: "journal-article", volume: "7", issue: "3",
  "article-number": "033001", accepted: { "date-parts": [[2025, 4, 29]] },
  link: [{ URL: "https://link.aps.org/x", "content-version": "vor" }],
};

test("isAcceptedOnly: an acceptance-stage record vs. published ones", () => {
  const L = loadPlugin().PU.Lookup;
  assert.equal(L.isAcceptedOnly(CR_ACCEPTED), true);
  assert.equal(L.isAcceptedOnly(CR_PUBLISHED), false);
  // online first: no volume yet, but the version of record is there
  assert.equal(L.isAcceptedOnly({ ...CR_ACCEPTED, link: [{ "content-version": "vor" }] }), false);
  // a page or article number means it's out
  assert.equal(L.isAcceptedOnly({ ...CR_ACCEPTED, page: "1-10" }), false);
  // no hint of acceptance at all: don't guess, treat as published
  assert.equal(L.isAcceptedOnly({ DOI: "10.1/x", type: "journal-article" }), false);
});

test("publicationStatus: accepted / published / unknown / temporary failure", async () => {
  const { PU, calls } = fastPlugin({ routes: [
    { match: /works\/10\.1103%2Ffwl3-s8f5/, reply: { body: { message: CR_ACCEPTED } } },
    { match: /works\/10\.1103%2Fphysrevresearch/, reply: { body: { message: CR_PUBLISHED } } },
    { match: /works\/10\.9999%2Fbusy/, reply: { status: 503 } },
  ] });
  const L = PU.Lookup;
  assert.equal(await L.publicationStatus("10.1103/FWL3-S8F5"), "accepted");
  assert.equal(await L.publicationStatus("https://doi.org/10.1103/physrevresearch.7.033001"), "published");
  assert.equal(await L.publicationStatus("10.1234/unknown"), null, "404: Crossref doesn't know it");
  assert.equal(await L.publicationStatus("10.9999/busy"), undefined);
  const n = calls.length;
  assert.equal(await L.publicationStatus("10.48550/arxiv.2511.20255"), null);
  assert.equal(await L.publicationStatus(null), null);
  assert.equal(calls.length, n, "arXiv DOIs are never sent to Crossref");
});

test("publicationStatus: not asked when Crossref is turned off", async () => {
  const { PU, calls } = fastPlugin({ prefs: { useCrossref: false } });
  assert.equal(await PU.Lookup.publicationStatus("10.1103/fwl3-s8f5"), null);
  assert.equal(calls.length, 0);
});
