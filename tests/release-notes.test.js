"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { changelogSection, commitList } = require("../scripts/release-notes");
const { promoteUnreleased } = require("../scripts/release");

const LOG = `# Changelog

## [Unreleased]

### Added
- New thing.

## [0.2.0] - 2026-12-10

### Added
- Spanish translation.

## [0.1.0] - 2026-12-01
- First release.
`;

test("changelogSection returns only that version's entries", () => {
  assert.equal(changelogSection(LOG, "0.2.0"), "### Added\n- Spanish translation.");
  assert.equal(changelogSection(LOG, "0.1.0"), "- First release.", "the last section runs to the end");
  assert.equal(changelogSection(LOG, "Unreleased"), "### Added\n- New thing.");
  assert.equal(changelogSection(LOG, "0.3.0"), "");
  assert.equal(changelogSection(LOG.replace(/\n/g, "\r\n"), "0.2.0"), "### Added\n- Spanish translation.");
  assert.equal(changelogSection("## [0.10.0]\n- a\n## [0.1.0]\n- b", "0.1.0"), "- b", "0.1.0 is not 0.10.0");
});

test("release notes never contain the full-changelog link", () => {
  assert.doesNotMatch(changelogSection(LOG, "0.2.0"), /Full Changelog|compare\//);
});

test("commitList fallback leaves out the release commits", () => {
  assert.equal(commitList(["Release 0.2.0", "Add Spanish locale", "", "Fix PDF lookup"]),
    "- Add Spanish locale\n- Fix PDF lookup");
});

test("promoteUnreleased moves the entries under the new version and starts a new Unreleased", () => {
  const out = promoteUnreleased(LOG, "0.3.0", "2026-12-24");
  assert.equal(changelogSection(out, "0.3.0"), "### Added\n- New thing.");
  assert.equal(changelogSection(out, "Unreleased"), "");
  assert.equal(changelogSection(out, "0.2.0"), "### Added\n- Spanish translation.");
  assert.ok(out.indexOf("## [Unreleased]") < out.indexOf("## [0.3.0] - 2026-12-24"));
});

test("promoteUnreleased refuses a release with nothing under Unreleased", () => {
  const empty = promoteUnreleased(LOG, "0.3.0", "2026-12-24");
  assert.throws(() => promoteUnreleased(empty, "0.4.0", "2026-12-25"), /nothing under/);
});

test("CHANGELOG.md has a section for the current version", () => {
  const root = path.join(__dirname, "..");
  const { version } = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  assert.ok(changelogSection(fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8"), version),
    `CHANGELOG.md needs a "## [${version}]" section`);
});
