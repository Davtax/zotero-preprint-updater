/* Results dialog. Receives `io` via window.arguments[0]:
 *   { rows, checked, busyNote, actions: {value: label}, launch(url), process(decisions, onStatus) }
 * On Apply the window stays open: it calls io.process(), shows each row's status
 * (spinner -> tick / cross) and finally the summary; the Apply button becomes "Close".
 * Rows with `pending` (accepted articles that are out now) use io.pendingActions.
 * Cancel before Apply changes nothing.
 * All metadata is inserted with textContent (no HTML injection).
 * Interface text comes from locale/<lang>/preprint-updater.ftl via document.l10n (Fluent).
 */
var PUResults = {
  io: null,
  rows: [], // { key, sel, tr, status }
  state: "choosing", // choosing | working | finished

  // status.state -> [icon class, l10n id]
  STATUS: {
    working: ["pu-icon-spinner", "ppu-results-status-working"],
    failed: ["pu-icon-cross", "ppu-results-status-failed"],
    browser: ["pu-icon-info", "ppu-results-status-browser"],
    dismissed: ["pu-icon-muted", "ppu-results-status-dismissed"],
    skipped: ["pu-icon-muted", "ppu-results-status-skipped"],
  },

  h(tag, cls, text) {
    const el = document.createElementNS("http://www.w3.org/1999/xhtml", tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  },

  l10n(el, id, args) {
    document.l10n.setAttributes(el, id, args);
    return el;
  },

  init() {
    this.io = window.arguments[0];
    const { rows, checked, busyNote, actions } = this.io;
    const doc = document;
    const h = this.h.bind(this), l10n = this.l10n.bind(this);
    const options = (select, withPlaceholder, labels = actions) => {
      if (withPlaceholder) select.append(new Option("—", ""));
      for (const [value, label] of Object.entries(labels)) select.append(new Option(label, value));
    };

    l10n(doc.getElementById("pu-summary"), "ppu-results-summary", { checked, found: rows.length });
    if (busyNote) {
      const busy = doc.getElementById("pu-busy");
      busy.textContent = busyNote;
      busy.hidden = false;
    }

    const tbody = doc.getElementById("pu-rows");
    for (const r of rows) {
      const tr = h("tr", r.confidence === "high" ? "pu-high" : "pu-medium");

      const c1 = h("td");
      c1.append(h("div", "pu-title", r.title));
      tr.append(c1);

      const c2 = h("td");
      c2.append(r.journal ? h("div", null, r.journal) : l10n(h("div"), "ppu-results-journal-article"));
      if (r.foundTitle && r.foundTitle.toLowerCase() !== r.title.toLowerCase()) {
        c2.append(l10n(h("div", "pu-sub"), "ppu-results-found-title", { title: r.foundTitle }));
      }
      if (r.existing) c2.append(l10n(h("div", "pu-existing"), "ppu-results-existing"));
      if (r.accepted) c2.append(l10n(h("div", "pu-accepted"), "ppu-results-accepted"));
      if (r.pending) c2.append(l10n(h("div", "pu-existing"), "ppu-results-pending-ready"));
      const link = h("a", "pu-link", r.doi);
      link.href = r.url;
      link.addEventListener("click", (e) => { e.preventDefault(); this.io.launch(r.url); });
      const sub = h("div", "pu-sub");
      sub.append(link);
      c2.append(sub);
      tr.append(c2);

      const c3 = h("td");
      c3.append(h("div", null, r.source));
      c3.append(l10n(h("span", "pu-badge " + r.confidence), r.confidence === "high" ? "ppu-badge-high" : "ppu-badge-medium"));
      tr.append(c3);

      const c4 = h("td");
      const sel = h("select");
      options(sel, false, r.pending ? this.io.pendingActions : actions);
      sel.value = r.action;
      sel.addEventListener("change", () => this.refresh());
      c4.append(sel);
      tr.append(c4);

      const c5 = h("td", "pu-status-cell");
      const status = h("div", "pu-status");
      c5.append(status);
      tr.append(c5);

      this.rows.push({ key: r.key, sel, tr, status });
      tbody.append(tr);
    }

    const setAll = doc.getElementById("pu-set-all");
    options(setAll, true);
    setAll.addEventListener("change", () => {
      if (!setAll.value) return;
      // A row without that choice (e.g. "not the same paper" for an accepted article) keeps its own
      for (const { sel } of this.rows) {
        if ([...sel.options].some((o) => o.value === setAll.value)) sel.value = setAll.value;
      }
      setAll.value = "";
      this.refresh();
    });

    doc.getElementById("pu-apply").addEventListener("command", () => {
      if (this.state === "choosing") this.apply();
      else if (this.state === "finished") window.close();
    });
    doc.getElementById("pu-cancel").addEventListener("command", () => window.close());
    this.refresh();
  },

  refresh() {
    let n = 0;
    for (const { sel, tr } of this.rows) {
      if (sel.value === "migrate") n++;
      tr.classList.toggle("pu-off", sel.value === "skip" || sel.value === "dismiss");
    }
    document.l10n.setAttributes(document.getElementById("pu-counts"), "ppu-results-to-migrate", { count: n });
    document.l10n.setAttributes(document.getElementById("pu-apply"),
      n ? "ppu-results-apply-count" : "ppu-results-apply", { count: n });
  },

  /** Shows a row's status: icon + localized text. */
  setStatus(key, status) {
    const row = this.rows.find((r) => r.key === key);
    if (!row) return;
    let [icon, id] = this.STATUS[status.state] || ["", ""];
    if (status.state === "done") {
      icon = "pu-icon-tick";
      id = status.accepted
        ? (status.keptPDF ? "ppu-results-status-accepted-pdf" : "ppu-results-status-accepted-no-pdf")
        : status.merged
        ? (status.gotPDF ? "ppu-results-status-merged-pdf"
          : status.opened ? "ppu-results-status-merged-browser" : "ppu-results-status-merged-no-pdf")
        : (status.gotPDF ? "ppu-results-status-done-pdf"
          : status.opened ? "ppu-results-status-done-browser" : "ppu-results-status-done-no-pdf");
    }
    row.status.textContent = "";
    row.status.append(this.h("span", "pu-icon " + icon));
    row.status.append(this.l10n(this.h("span", "pu-status-text"), id, { message: status.message || "" }));
    row.tr.classList.toggle("pu-active", status.state === "working");
    if (status.state === "working") row.tr.scrollIntoView({ block: "nearest" });
  },

  async apply() {
    const decisions = {};
    for (const { key, sel } of this.rows) decisions[key] = sel.value;

    // Lock the choices while working
    this.state = "working";
    const doc = document;
    for (const { sel } of this.rows) sel.disabled = true;
    doc.getElementById("pu-set-all").disabled = true;
    doc.getElementById("pu-cancel").hidden = true;
    const applyBtn = doc.getElementById("pu-apply");
    applyBtn.disabled = true;
    doc.l10n.setAttributes(applyBtn, "ppu-results-working");

    let summary = "";
    try {
      summary = await this.io.process(decisions, (key, status) => this.setStatus(key, status));
    } catch (e) {
      summary = String(e?.message || e);
    } finally {
      this.finish(summary);
    }
  },

  /** Shows the summary and turns Apply into Close. Always runs, even after an error. */
  finish(summary) {
    const doc = document;
    const applyBtn = doc.getElementById("pu-apply");

    // Finished: show the summary in place of the intro text; Apply becomes Close
    this.state = "finished";
    const sumEl = doc.getElementById("pu-summary");
    sumEl.removeAttribute("data-l10n-id");
    sumEl.textContent = summary;
    sumEl.classList.add("pu-final");
    applyBtn.disabled = false;
    doc.l10n.setAttributes(applyBtn, "ppu-results-close");
  },
};

window.addEventListener("load", () => PUResults.init(), { once: true });
