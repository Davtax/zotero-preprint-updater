/* global Zotero, PreprintUpdater */

/**
 * Rate limiter per host: at most `concurrency` requests in flight and at least
 * `interval` ms between request starts.
 */
PreprintUpdater.Limiter = class {
  constructor(interval, concurrency) {
    this.interval = interval;
    this.concurrency = concurrency;
    this.active = 0;
    this.queue = [];
    this.nextStart = 0;
    this.timerSet = false;
  }

  run(fn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ fn, resolve, reject });
      this.pump();
    });
  }

  pump() {
    while (this.active < this.concurrency && this.queue.length) {
      const wait = this.nextStart - Date.now();
      if (wait > 0) {
        if (!this.timerSet) {
          this.timerSet = true;
          Zotero.Promise.delay(wait).then(() => { this.timerSet = false; this.pump(); });
        }
        return;
      }
      this.nextStart = Date.now() + this.interval;
      const job = this.queue.shift();
      this.active++;
      job.fn().then(job.resolve, job.reject).finally(() => { this.active--; this.pump(); });
    }
  }
};

PreprintUpdater.Lookup = {
  /*
   * Provider limits (checked 2026-11):
   * - OpenAlex: singleton lookups are free and unlimited; 10 req/s without a key, 30 with one.
   *   Searches cost budget (~100/day without a key), so we never search OpenAlex.
   * - Crossref: public pool ~5 req/s with 1 concurrent; "polite" pool (mailto) more.
   * - arXiv API: 1 request every 3 s; up to 100+ ids per request.
   * - Semantic Scholar: shared unauthenticated pool (~1 req/s, often overloaded); batch of 500.
   * - bioRxiv API: no published limit; keep it gentle.
   */
  hostConfig() {
    const PU = PreprintUpdater;
    const oaKey = !!PU.pref("openalexApiKey");
    const polite = !!PU.pref("crossrefMailto");
    return {
      "api.openalex.org": { interval: oaKey ? 40 : 120, concurrency: 5, block429: 5 },
      "api.crossref.org": { interval: polite ? 100 : 220, concurrency: polite ? 3 : 1, block429: 30 },
      "export.arxiv.org": { interval: 3100, concurrency: 1, block429: 60 },
      "api.semanticscholar.org": { interval: 1100, concurrency: 1, block429: 300 },
      "api.biorxiv.org": { interval: 300, concurrency: 2, block429: 60 },
    };
  },

  limiters: new Map(),
  blockedUntil: new Map(),

  limiter(host) {
    if (!this.limiters.has(host)) {
      const c = this.hostConfig()[host] || { interval: 500, concurrency: 1 };
      this.limiters.set(host, new PreprintUpdater.Limiter(c.interval, c.concurrency));
    }
    return this.limiters.get(host);
  },

  /**
   * Returns the XHR on 200, null on 404 (= "not found", a valid answer),
   * or undefined on a temporary failure (rate limit, network): the item must be rechecked later.
   */
  async request(url, { method = "GET", responseType = "json", body = null, headers = {} } = {}) {
    const host = (url.match(/^https?:\/\/([^/]+)/) || [])[1];
    if ((this.blockedUntil.get(host) || 0) > Date.now()) return undefined;
    return this.limiter(host).run(async () => {
      if ((this.blockedUntil.get(host) || 0) > Date.now()) return undefined;
      try {
        const xhr = await Zotero.HTTP.request(method, url, {
          responseType, body, headers, timeout: 30000, successCodes: [200, 404],
        });
        return xhr.status === 200 ? xhr : null;
      } catch (e) {
        if (e.status === 429) {
          const retry = parseInt(e.xmlhttp?.getResponseHeader?.("Retry-After"), 10);
          const sec = Math.max(Number.isFinite(retry) ? retry : 0, this.hostConfig()[host]?.block429 || 60);
          this.blockedUntil.set(host, Date.now() + sec * 1000);
          PreprintUpdater.log(`${host} rate-limited (429); pausing it for ${sec}s`);
        } else {
          PreprintUpdater.log(`${method} ${url} failed: ${e.status || e.message}`);
        }
        return undefined;
      }
    });
  },

  withParams(url, params) {
    const q = Object.entries(params).filter(([, v]) => v)
      .map(([k, v]) => k + "=" + encodeURIComponent(v)).join("&");
    return q ? url + (url.includes("?") ? "&" : "?") + q : url;
  },

  cleanDOI(d) {
    return d ? d.toLowerCase().trim().replace(/^https?:\/\/(dx\.)?doi\.org\//, "") : null;
  },

  isPublishedDOI(d, info) {
    return !!d && d !== info.doi && !PreprintUpdater.Detect.isPreprintDOI(d);
  },

  match(doi, source, confidence, extra = {}) {
    doi = this.cleanDOI(doi);
    return { doi, url: "https://doi.org/" + doi, source, confidence, ...extra };
  },

  // ---------------------------------------------------------------- providers

  /** OpenAlex merges preprint and published versions into one work: free singleton lookup. */
  async openalex(info) {
    const doi = info.doi || (info.arxiv ? "10.48550/arxiv." + info.arxiv : null);
    if (!doi) return null;
    const url = this.withParams(`https://api.openalex.org/works/doi:${doi}`, {
      select: "doi,type,primary_location,locations",
      api_key: PreprintUpdater.pref("openalexApiKey"),
      mailto: PreprintUpdater.pref("crossrefMailto"),
    });
    const xhr = await this.request(url);
    if (!xhr) return xhr;
    const w = xhr.response;
    // Direct link to the publisher's own PDF (published version), when OpenAlex knows one
    const pdfLoc = (w?.locations || []).find((l) => l.version === "publishedVersion" && l.pdf_url
      && !PreprintUpdater.Detect.isPreprintURL(l.pdf_url));
    const pdfUrl = pdfLoc?.pdf_url || undefined;
    const d = this.cleanDOI(w?.doi);
    if (w?.type !== "preprint" && this.isPublishedDOI(d, info)) {
      return this.match(d, "OpenAlex", "high", { journal: w.primary_location?.source?.display_name, pdfUrl });
    }
    for (const loc of w?.locations || []) {
      const ld = this.cleanDOI(loc.doi);
      if (loc.source?.type === "journal" && this.isPublishedDOI(ld, info)) {
        return this.match(ld, "OpenAlex", "high", { journal: loc.source.display_name, pdfUrl });
      }
    }
    return null;
  },

  /** Crossref relation "is-preprint-of" (only for DOIs registered at Crossref, i.e. not arXiv). */
  async crossrefRelation(info) {
    if (!info.doi || info.doi.startsWith("10.48550/")) return null;
    const xhr = await this.request(this.withParams(
      "https://api.crossref.org/works/" + encodeURIComponent(info.doi),
      { mailto: PreprintUpdater.pref("crossrefMailto") }));
    if (!xhr) return xhr;
    const d = xhr.response?.message?.relation?.["is-preprint-of"]?.find((x) => x["id-type"] === "doi");
    return d ? this.match(d.id, "Crossref relation", "high") : null;
  },

  async biorxiv(info) {
    if (!info.doi?.startsWith("10.1101/")) return null;
    let failed = false;
    for (const server of ["biorxiv", "medrxiv"]) {
      const xhr = await this.request(`https://api.biorxiv.org/pubs/${server}/${info.doi}`);
      if (xhr === undefined) { failed = true; continue; }
      const p = xhr?.response?.collection?.find((c) => c.published_doi);
      if (p) return this.match(p.published_doi, server + " API", "high", { journal: p.published_journal });
    }
    return failed ? undefined : null;
  },

  /** arXiv API, batched (100 ids per request). Calls found(info, match|null|undefined). */
  async arxivBatch(infos, found) {
    infos = infos.filter((i) => i.arxiv);
    for (let i = 0; i < infos.length; i += 100) {
      const chunk = infos.slice(i, i + 100);
      const xhr = await this.request(
        "https://export.arxiv.org/api/query?max_results=100&id_list=" + chunk.map((c) => c.arxiv).join(","),
        { responseType: "text" });
      if (!xhr) { chunk.forEach((c) => found(c, xhr)); continue; }
      const byId = new Map();
      for (const entry of xhr.responseText.split("<entry>").slice(1)) {
        const id = entry.match(/<id>https?:\/\/arxiv\.org\/abs\/(.+?)(v\d+)?<\/id>/)?.[1];
        const doi = this.cleanDOI(entry.match(/<arxiv:doi[^>]*>([^<]+)<\/arxiv:doi>/)?.[1]);
        const jref = entry.match(/<arxiv:journal_ref[^>]*>([^<]+)</)?.[1];
        if (id) byId.set(id.toLowerCase(), { doi, jref });
      }
      for (const c of chunk) {
        const e = byId.get(c.arxiv.toLowerCase());
        found(c, e && this.isPublishedDOI(e.doi, c)
          ? this.match(e.doi, "arXiv API", "high", { journal: e.jref })
          : null);
      }
    }
  },

  /** Semantic Scholar batch endpoint (500 ids per request); used only for what's left. */
  async semanticScholarBatch(infos, found) {
    infos = infos.filter((i) => i.arxiv || i.doi);
    const key = PreprintUpdater.pref("s2ApiKey");
    for (let i = 0; i < infos.length; i += 500) {
      const chunk = infos.slice(i, i + 500);
      const xhr = await this.request(
        "https://api.semanticscholar.org/graph/v1/paper/batch?fields=externalIds,journal,venue", {
          method: "POST",
          body: JSON.stringify({ ids: chunk.map((c) => (c.arxiv ? "arXiv:" + c.arxiv : "DOI:" + c.doi)) }),
          headers: { "Content-Type": "application/json", ...(key ? { "x-api-key": key } : {}) },
        });
      if (!xhr) { chunk.forEach((c) => found(c, xhr)); continue; }
      (xhr.response || []).forEach((p, j) => {
        const d = this.cleanDOI(p?.externalIds?.DOI);
        found(chunk[j], this.isPublishedDOI(d, chunk[j])
          ? this.match(d, "Semantic Scholar", "high", { journal: p.journal?.name || p.venue })
          : null);
      });
    }
  },

  /** Fallback: Crossref bibliographic search; fuzzy, so only "medium" confidence. */
  async crossrefTitle(info) {
    if (!info.title) return null;
    const xhr = await this.request(this.withParams("https://api.crossref.org/works", {
      "query.bibliographic": info.title,
      "query.author": info.authors.slice(0, 3).join(" "),
      filter: "type:journal-article" + (info.year ? ",from-pub-date:" + info.year : ""),
      rows: 5,
      select: "DOI,title,author,container-title,issued",
      mailto: PreprintUpdater.pref("crossrefMailto"),
    }));
    if (!xhr) return xhr;
    const D = PreprintUpdater.Detect;
    const mine = info.authors.map((a) => D.normalizeTitle(a));
    for (const w of xhr.response?.message?.items || []) {
      const d = this.cleanDOI(w.DOI);
      if (!this.isPublishedDOI(d, info)) continue;
      const sim = D.similarity(info.title, w.title?.[0]);
      const theirs = (w.author || []).map((x) => D.normalizeTitle(x.family || ""));
      const overlap = mine.length ? mine.filter((a) => theirs.includes(a)).length / Math.min(mine.length, 3) : 1;
      const firstOk = !mine.length || theirs.includes(mine[0]);
      if ((sim >= 0.9 && firstOk) || (sim >= 0.85 && overlap >= 0.66)) {
        return this.match(d, "Crossref title search", "medium",
          { journal: w["container-title"]?.[0], foundTitle: w.title?.[0], similarity: sim });
      }
    }
    return null;
  },

  /**
   * Is the article behind a published DOI really out, or only accepted? Some publishers (APS, …)
   * register the DOI at acceptance, weeks before the article and its PDF appear.
   * Returns "accepted" | "published", null if Crossref doesn't know the DOI (or is turned off),
   * undefined on a temporary failure.
   */
  async publicationStatus(doi) {
    doi = this.cleanDOI(doi);
    if (!doi || doi.startsWith("10.48550/") || PreprintUpdater.pref("useCrossref") === false) return null;
    const xhr = await this.request(this.withParams(
      "https://api.crossref.org/works/" + encodeURIComponent(doi),
      { mailto: PreprintUpdater.pref("crossrefMailto") }));
    if (!xhr) return xhr;
    const m = xhr.response?.message;
    if (!m) return null;
    return this.isAcceptedOnly(m) ? "accepted" : "published";
  },

  /**
   * A Crossref record deposited at acceptance: no volume, page or article number, and no
   * version of record ("vor") among its links and licenses, but an accepted date or an
   * accepted-manuscript ("am") license. Anything else counts as published.
   */
  isAcceptedOnly(m) {
    if (m.volume || m.page || m["article-number"]) return false;
    const versions = [...(m.link || []), ...(m.license || [])].map((x) => x["content-version"]);
    if (versions.includes("vor")) return false;
    return !!m.accepted || versions.includes("am");
  },

  // ---------------------------------------------------------------- orchestration

  /**
   * Looks up all candidates. Providers on different hosts run in parallel; each host keeps its
   * own rate limit. Cheap/precise providers first; expensive or fuzzy ones only for what's left.
   * Returns { results: Map<itemKey, match>, incomplete: number }.
   */
  async findAll(candidates, { force = false, onProgress = () => {} } = {}) {
    const PU = PreprintUpdater;
    const Cache = PU.Cache;
    await Cache.load();
    const maxAge = PU.pref("recheckDays") ?? 14;
    this.limiters.clear(); // pick up changed keys/email from the settings pane

    const results = new Map();
    const failed = new Set();
    const answered = new Set(); // a precise source (stage 1) gave a definite "not published"
    const pending = [];
    for (const c of candidates) {
      const r = force ? undefined : Cache.get(c.item, maxAge);
      if (r === undefined) pending.push(c);
      else if (r) results.set(c.item.key, r);
    }
    const cached = candidates.length - pending.length;
    const open = () => pending.filter((c) => !results.has(c.item.key));
    const found = (c, m) => {
      if (m === undefined) failed.add(c.item.key);
      else if (m && Cache.isDismissed(c.item, m.doi)) return; // user said "not the same paper"
      else if (m && !results.has(c.item.key)) results.set(c.item.key, m);
    };
    // stage: "checking" | "semantic-scholar" | "title-search" (UI turns this into text)
    const progress = (stage) => onProgress({ stage, found: results.size, total: pending.length, cached });
    const each = (list, fn) => Promise.all(list.map(async (c) => {
      if (results.has(c.item.key)) return;
      try { found(c, await fn.call(this, c)); } catch (e) { Zotero.logError(e); found(c, undefined); }
      progress("checking");
    }));

    // Stage 1: precise sources on four different hosts, in parallel
    progress("checking");
    const s1 = open();
    const found1 = (c, m) => { if (m === null) answered.add(c.item.key); found(c, m); };
    const each1 = (list, fn) => Promise.all(list.map(async (c) => {
      if (results.has(c.item.key)) return;
      try { found1(c, await fn.call(this, c)); } catch (e) { Zotero.logError(e); found(c, undefined); }
      progress("checking");
    }));
    const use = (name) => PU.pref(name) !== false;
    await Promise.all([
      use("useOpenAlex") && each1(s1, this.openalex),
      use("useArxiv") && this.arxivBatch(s1, found1),
      use("useBiorxiv") && each1(s1.filter((c) => c.doi?.startsWith("10.1101/")), this.biorxiv),
      use("useCrossref") && each1(s1.filter((c) => c.doi && !c.doi.startsWith("10.48550/")), this.crossrefRelation),
    ]);

    // Stage 2: Semantic Scholar (one batch request) for what's still open
    if (use("useSemanticScholar")) {
      progress("semantic-scholar");
      await this.semanticScholarBatch(open(), found);
    }

    // Stage 3: fuzzy title search for the rest
    if (use("useTitleSearch")) {
      progress("title-search");
      await each(open(), this.crossrefTitle);
    }

    // A failure in one source doesn't matter if another one found the paper,
    // or if a precise source (OpenAlex, arXiv, bioRxiv, Crossref relation) said "not published"
    let incomplete = 0;
    for (const c of pending) {
      const k = c.item.key;
      if (results.has(k)) Cache.set(c.item, results.get(k));
      else if (!failed.has(k) || answered.has(k)) Cache.set(c.item, null);
      else incomplete++;
    }
    await Cache.save();
    return { results, incomplete };
  },
};
