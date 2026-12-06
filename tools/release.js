#!/usr/bin/env node
/**
 * Release notes kept one file per change, so pull requests never collide.
 *
 * A pull request with a user-facing change adds one file to changes/ and
 * leaves the version and CHANGELOG.md alone:
 *
 *   changes/fix-<short-name>.md       a fix
 *   changes/feature-<short-name>.md   something new
 *
 * holding its CHANGELOG.md entries: "- " bullets written for someone using
 * the vault. Every pull request's file has its own name, so two of them never
 * touch the same lines.
 *
 * Releasing is one more pull request into dev, made with
 *
 *   node tools/release.js            raise the version, write the notes
 *   node tools/release.js --check    only check the files in changes/
 *
 * which raises the version in its four places (minor when any file is a
 * feature, else patch), puts every file's entries under a new heading at the
 * top of CHANGELOG.md, and deletes the files. Merging dev into main then
 * releases it as before.
 */
"use strict";
const fs = require("fs");
const path = require("path");

const NAME = /^(fix|feature)-[a-z0-9][a-z0-9-]*\.md$/;

/** The problems with one changes/ file (name and text), or [] when it's fine. */
function fragmentProblems(name, text) {
  const out = [];
  if (!NAME.test(name)) out.push(name + ": name it fix-<short-name>.md or feature-<short-name>.md");
  const t = String(text || "").replace(/\r/g, "").trim();
  if (!t) out.push(name + ": it's empty");
  else if (!/^- \S/.test(t)) out.push(name + ": start with a \"- \" entry, as in CHANGELOG.md");
  if (/^#/m.test(t)) out.push(name + ": no headings; the release adds the version heading");
  return out;
}

/** Text matched as itself inside a RegExp. */
function reEscape(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

/** The next version: a minor raise when anything is new, else a patch. */
function nextVersion(version, hasFeature) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version));
  if (!m) throw new Error("Not a version: " + version);
  return hasFeature ? m[1] + "." + (Number(m[2]) + 1) + ".0" : m[1] + "." + m[2] + "." + (Number(m[3]) + 1);
}

/** CHANGELOG.md with a new section on top, before the newest version's heading. */
function changelogWith(changelog, version, fragments) {
  const order = fragments.slice().sort((a, b) =>
    (a.name.indexOf("feature-") === 0 ? 0 : 1) - (b.name.indexOf("feature-") === 0 ? 0 : 1) || (a.name < b.name ? -1 : 1));
  const section = "## " + version + "\n\n" + order.map((f) => f.text.replace(/\r/g, "").trim()).join("\n") + "\n\n";
  const at = changelog.search(/^## /m);
  if (at < 0) throw new Error("CHANGELOG.md has no version heading to put the new one above");
  return changelog.slice(0, at) + section + changelog.slice(at);
}

/** Change the version in the four places and the changelog, in `root`. Returns the new version. */
function release(root, opts) {
  opts = opts || {};
  const dir = path.join(root, "changes");
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n !== "README.md").sort() : [];
  const fragments = names.map((name) => ({ name, text: fs.readFileSync(path.join(dir, name), "utf8") }));
  const problems = [].concat(...fragments.map((f) => fragmentProblems(f.name, f.text)));
  if (problems.length) throw new Error("changes/ has problems:\n  " + problems.join("\n  "));
  if (opts.check) return null;
  if (!fragments.length) throw new Error("changes/ is empty: there's nothing to release");

  const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
  const write = (f, s) => fs.writeFileSync(path.join(root, f), s);
  const old = JSON.parse(read("package.json")).version;
  const oldRe = reEscape(old);
  const v = opts.version || nextVersion(old, fragments.some((f) => f.name.indexOf("feature-") === 0));
  const swap = (file, re, count) => {
    let n = 0;
    const s = read(file).replace(re, (m) => (n++ < count ? m.replace(old, v) : m));
    if (n < count) throw new Error(file + ": didn't find version " + old);
    write(file, s);
  };
  swap("RP_Card_Vault.html", new RegExp('const APP_VERSION = "' + oldRe + '"'), 1);
  swap("serve.js", new RegExp('const VAULT_VERSION = "' + oldRe + '"'), 1);
  swap("package.json", new RegExp('"version": "' + oldRe + '"'), 1);
  swap("package-lock.json", new RegExp('"version": "' + oldRe + '"', "g"), 2);
  write("CHANGELOG.md", changelogWith(read("CHANGELOG.md"), v, fragments));
  for (const f of fragments) fs.unlinkSync(path.join(dir, f.name));
  return v;
}

if (require.main === module) {
  try {
    const check = process.argv.indexOf("--check") >= 0;
    const v = release(path.join(__dirname, ".."), { check });
    console.log(check ? "changes/ is fine." : "Version " + v + ": CHANGELOG.md has its notes, and changes/ is empty again.");
  } catch (e) { console.error(e.message); process.exit(1); }
} else {
  module.exports = { fragmentProblems, nextVersion, changelogWith, release };
}
