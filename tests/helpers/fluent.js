// Minimal Fluent (.ftl) reader for tests: messages, attributes, { $var } placeables,
// "string" literals and plural select expressions ([one] / *[other] / exact numbers).
// Enough for this plugin's files; not a full Fluent implementation.
const fs = require("fs");

function parse(text) {
  const messages = new Map();
  let cur = null;   // current message
  let target = null; // null = message value, otherwise attribute name
  for (const raw of text.split(/\r?\n/)) {
    if (/^\s*#/.test(raw) || !raw.trim()) continue;
    const m = raw.match(/^([a-zA-Z][\w-]*)\s*=\s?(.*)$/);
    if (m) {
      cur = { value: m[2], attrs: {} };
      messages.set(m[1], cur);
      target = null;
      continue;
    }
    // Continuation lines are indented; a closing "}" may also start at column 0
    if (!cur || !(/^\s/.test(raw) || /^\}/.test(raw))) throw new Error("Unexpected line: " + raw);
    const a = raw.match(/^\s+\.([\w-]+)\s*=\s?(.*)$/);
    if (a) {
      cur.attrs[a[1]] = a[2];
      target = a[1];
      continue;
    }
    const line = raw.trim();
    if (target === null) cur.value += (cur.value ? "\n" : "") + line;
    else cur.attrs[target] += (cur.attrs[target] ? "\n" : "") + line;
  }
  for (const msg of messages.values()) {
    msg.value = msg.value.trim() || null;
    for (const k in msg.attrs) msg.attrs[k] = msg.attrs[k].trim();
  }
  return messages;
}

function pluralCategory(n) {
  return n === 1 ? "one" : "other"; // en and de
}

function evalPlaceable(inner, args) {
  inner = inner.trim();
  const sel = inner.match(/^\$([\w-]+)\s*->([\s\S]*)$/);
  if (sel) {
    const v = args[sel[1]];
    if (v === undefined) throw new Error("Missing variable $" + sel[1]);
    const variants = [];
    let def = null;
    for (const line of sel[2].split("\n")) {
      const vm = line.trim().match(/^(\*?)\[([^\]]+)\]\s?(.*)$/);
      if (!vm) continue;
      const variant = { key: vm[2].trim(), text: vm[3] };
      variants.push(variant);
      if (vm[1]) def = variant;
    }
    if (!def) throw new Error("Select expression without default variant");
    const hit = variants.find((x) => x.key === String(v))
      || variants.find((x) => typeof v === "number" && x.key === pluralCategory(v)) || def;
    return format(hit.text, args);
  }
  const variable = inner.match(/^\$([\w-]+)$/);
  if (variable) {
    if (args[variable[1]] === undefined) throw new Error("Missing variable $" + variable[1]);
    return String(args[variable[1]]);
  }
  const literal = inner.match(/^"(.*)"$/);
  if (literal) return literal[1];
  throw new Error("Unsupported placeable: " + inner);
}

function format(pattern, args = {}) {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] !== "{") { out += pattern[i]; continue; }
    let depth = 1, j = i + 1;
    for (; j < pattern.length && depth; j++) {
      if (pattern[j] === "{") depth++;
      else if (pattern[j] === "}") depth--;
    }
    if (depth) throw new Error("Unbalanced braces in: " + pattern);
    out += evalPlaceable(pattern.slice(i + 1, j - 1), args);
    i = j - 1;
  }
  return out;
}

function load(file) {
  return parse(fs.readFileSync(file, "utf8"));
}

/** Stand-in for Firefox's Localization class (sync mode only). */
function makeLocalization(file) {
  const messages = load(file);
  return class {
    formatValueSync(id, args) {
      const m = messages.get(id);
      if (!m || m.value == null) return null;
      return format(m.value, args || {});
    }
  };
}

module.exports = { parse, format, load, makeLocalization };
