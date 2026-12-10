#!/usr/bin/env node
// Starts a release: sets the version, commits, tags v<version> and pushes. GitHub Actions
// (.github/workflows/ci.yml) then tests, builds and publishes the release with update.json.
// Usage: npm run release -- 0.2.0      (or without a version to release the current one)
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { changelogSection } = require("./release-notes");

const ROOT = path.join(__dirname, "..");
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const fail = (msg) => { console.error(msg); process.exit(1); };

/**
 * Turns the "## [Unreleased]" section of CHANGELOG.md into "## [<version>] - <date>" and starts a
 * new empty Unreleased section above it. Throws if there is nothing under Unreleased.
 */
function promoteUnreleased(text, version, date) {
  if (!changelogSection(text, "Unreleased")) {
    throw new Error("CHANGELOG.md: nothing under \"## [Unreleased]\". Describe the changes there first.");
  }
  return text.replace(/^## \[Unreleased\][^\n]*$/m, `## [Unreleased]\n\n## [${version}] - ${date}`);
}

/** Replaces the top-level "version" value in a JSON text, keeping its formatting. */
function setVersion(text, version) {
  return text.replace(/("version"\s*:\s*")[^"]*(")/, `$1${version}$2`);
}

function main() {
  const version = process.argv[2];
  if (version && !/^\d+\.\d+\.\d+$/.test(version)) fail(`Not a version: ${version} (expected e.g. 0.2.0)`);
  if (git("status", "--porcelain")) fail("Uncommitted changes - commit them first.");
  if (git("rev-parse", "--abbrev-ref", "HEAD") !== "main") fail("Release from the main branch.");

  const files = ["manifest.json", "package.json"];
  const changelog = path.join(ROOT, "CHANGELOG.md");
  if (version) {
    if (changelogSection(fs.readFileSync(changelog, "utf8"), version)) {
      fail(`CHANGELOG.md already has a section for ${version}.`);
    }
    let promoted;
    try {
      promoted = promoteUnreleased(fs.readFileSync(changelog, "utf8"), version, new Date().toISOString().slice(0, 10));
    } catch (e) { fail(e.message); }
    fs.writeFileSync(changelog, promoted);
    for (const f of files) {
      const p = path.join(ROOT, f);
      fs.writeFileSync(p, setVersion(fs.readFileSync(p, "utf8"), version));
    }
  }
  const [mv, pv] = files.map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8")).version);
  if (mv !== pv) fail(`manifest.json (${mv}) and package.json (${pv}) versions differ.`);
  const tag = "v" + mv;
  if (!changelogSection(fs.readFileSync(changelog, "utf8"), mv)) {
    fail(`CHANGELOG.md has no section for ${mv}: it becomes the release notes.`);
  }
  if (git("tag", "--list", tag)) fail(`Tag ${tag} already exists - pass a new version.`);

  if (version) {
    git("add", ...files, "CHANGELOG.md");
    git("commit", "-m", `Release ${version}`);
  }
  git("tag", tag);
  git("push", "origin", "main", tag);
  console.log(`Pushed ${tag}. GitHub Actions now builds and publishes the release:`);
  console.log("https://github.com/Davtax/zotero-preprint-updater/actions");
}

if (require.main === module) main();

module.exports = { setVersion, promoteUnreleased };
