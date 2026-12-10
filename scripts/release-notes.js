#!/usr/bin/env node
// Prints the release notes for one version: its section of CHANGELOG.md, or, if it has none,
// the commit subjects since the previous tag. Used by .github/workflows/ci.yml.
// Usage: node scripts/release-notes.js [version]   (default: the version in manifest.json)
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The body of `## [<version>]` in a changelog text, trimmed; "" if there is none or it is empty. */
function changelogSection(text, version) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const head = new RegExp(`^## \\[?${escape(version)}\\]?(\\s|$)`);
  const start = lines.findIndex((l) => head.test(l));
  if (start < 0) return "";
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end < 0) end = lines.length;
  return lines.slice(start + 1, end).join("\n").trim();
}

/** Fallback: commit subjects as a list, without the "Release x.y.z" commits. */
function commitList(subjects) {
  return subjects.filter((s) => s && !/^Release \d+\.\d+\.\d+$/.test(s)).map((s) => "- " + s).join("\n");
}

/** Commit subjects since the previous tag, up to v<version> (or HEAD if it isn't tagged yet). */
function gitSubjects(version) {
  const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const tag = "v" + version;
  const end = git("tag", "--list", tag) ? tag : "HEAD";
  let previous = "";
  try { previous = git("describe", "--tags", "--abbrev=0", end + "^"); } catch (e) { /* first release */ }
  return git("log", "--format=%s", previous ? `${previous}..${end}` : end).split("\n");
}

function releaseNotes(version) {
  const file = path.join(ROOT, "CHANGELOG.md");
  const section = fs.existsSync(file) ? changelogSection(fs.readFileSync(file, "utf8"), version) : "";
  return section || commitList(gitSubjects(version));
}

if (require.main === module) {
  const version = process.argv[2] || JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8")).version;
  process.stdout.write(releaseNotes(version) + "\n");
}

module.exports = { changelogSection, commitList, releaseNotes };
