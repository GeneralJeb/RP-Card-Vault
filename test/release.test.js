/**
 * What a release relies on: the bundled libraries, the version numbers, the
 * Node check and the GitHub workflows.
 *
 *   node test/release.test.js
 *
 *   - lib/ holds the exact files the page pins by hash, every one is served
 *     and cached for offline use, and nothing is loaded from the internet
 *   - the page, serve.js, package.json, package-lock.json and the newest
 *     CHANGELOG heading all name the same version
 *   - serve.js refuses Node older than 20 up front, in a message even an old
 *     Node can show
 *   - the workflows run the tests on Windows and release from CHANGELOG.md
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const t = require("./harness");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const { reEscape } = require("./pure-region").loadPureRegion(["reEscape"]).mod;
const page = read("RP_Card_Vault.html");
const serveSrc = read("serve.js");
const sw = read("sw.js");
const relay = require("../serve.js");

console.log("\nthe bundled libraries are the files the page pins");
const localTags = [...page.matchAll(/<script src="lib\/([^"]+)" integrity="(sha512-[^"]+)" data-local="1"><\/script>/g)];
t.eq(localTags.map((m) => m[1]).join(" "), "react.production.min.js react-dom.production.min.js babel.min.js jszip.min.js",
  "React, ReactDOM, Babel and JSZip load from lib/, in that order");
for (const [, file, hash] of localTags) {
  const buf = fs.readFileSync(path.join(ROOT, "lib", file));
  t.eq("sha512-" + crypto.createHash("sha512").update(buf).digest("base64"), hash, "lib/" + file + " matches its pinned hash");
  t.ok(new RegExp('"/lib/' + reEscape(file) + '": "lib/' + reEscape(file) + '"').test(serveSrc), "serve.js serves lib/" + file);
  t.ok(sw.indexOf('"/lib/' + file + '"') >= 0, "the service worker keeps lib/" + file + " for offline use");
}
const otherScripts = [...page.matchAll(/<script\b[^>]*\bsrc=["']?([^"' >]+)/g)].map((m) => m[1]).filter((s) => !/^lib\//.test(s));
t.eq(otherScripts.length, 0, "no script loads from anywhere but lib/", otherScripts);
t.ok(!/https?:\/\/[^"'\s)]*\.(js|css)\b/i.test(page) && page.indexOf("document.write") < 0,
  "and nothing in the page loads a script or style from the internet (no fallback is written in)");
t.ok(/The lib folder is missing next to RP_Card_Vault\.html\. Download the full release and copy the whole folder\./.test(page),
  "a missing library stops the page with a message saying what to do");
{
  const csp = (serveSrc.match(/const PAGE_CSP = \[([\s\S]*?)\]\.join/) || [])[1] || "";
  t.ok(csp.length > 50 && !/https?:|\*|\b[a-z0-9-]+\.[a-z]{2,}\b/i.test(csp.replace(/'[a-z-]+'/g, "")),
    "the page's security policy names no outside host: only the vault's own address", csp.replace(/\s+/g, " "));
}
t.ok(/^lib\/\*\* -text -diff/m.test(read(".gitattributes")), "git never rewrites the libraries' bytes (line endings would break their hashes)");
const licenses = read("lib/LICENSES.md");
for (const [, file] of localTags) t.ok(licenses.indexOf("`" + file + "`") >= 0, "lib/LICENSES.md lists " + file);
t.ok(/MIT License/.test(licenses) && /Permission is hereby granted/.test(licenses), "and carries the MIT license text");

console.log("\nthe fonts ship in lib/fonts too, so Google Fonts is never contacted");
{
  const css = read("lib/fonts/fonts.css");
  const used = [...new Set([...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]))].sort();
  const files = fs.readdirSync(path.join(ROOT, "lib", "fonts")).filter((f) => /\.woff2$/.test(f)).sort();
  t.eq(used.join(), files.join(), "fonts.css uses exactly the font files in lib/fonts, and they all exist");
  for (const fam of ["Crimson Pro", "JetBrains Mono", "Outfit"]) t.ok(css.indexOf("font-family: '" + fam + "'") >= 0, fam + " is defined");
  for (const f of ["fonts.css"].concat(files)) {
    t.ok(serveSrc.indexOf('"/lib/fonts/' + f + '": "lib/fonts/' + f + '"') >= 0 && sw.indexOf('"/lib/fonts/' + f + '"') >= 0, f + " is served and cached for offline use");
  }
  for (const n of ["CrimsonPro", "JetBrainsMono", "Outfit"]) {
    t.ok(/SIL OPEN FONT LICENSE Version 1\.1/.test(read("lib/fonts/OFL-" + n + ".txt")), n + "'s Open Font License ships with it");
  }
  t.ok(/@import url\('lib\/fonts\/fonts\.css'\);/.test(page), "the page imports the local stylesheet");
  t.ok(!/fonts\.googleapis|fonts\.gstatic/.test(page + serveSrc + sw), "and nothing mentions Google Fonts any more, the content policy included");
  t.ok(/"font-src 'self'"/.test(serveSrc), "fonts may only come from the vault itself");
}

console.log("\none version everywhere");
const version = require("../package.json").version;
t.ok(/^\d+\.\d+\.\d+$/.test(version), "package.json has a version", version);
t.eq((page.match(/const APP_VERSION = "([^"]+)";/) || [])[1], version, "the page's APP_VERSION");
t.eq(relay.VAULT_VERSION, version, "serve.js's VAULT_VERSION");
const lock = require("../package-lock.json");
t.eq(lock.version, version, "package-lock.json");
t.eq(lock.packages[""].version, version, "package-lock.json's root package");
const changelog = read("CHANGELOG.md");
const headings = [...changelog.matchAll(/^## (\S+)$/gm)].map((m) => m[1]);
t.eq(headings[0], version, "the newest CHANGELOG.md heading");
t.eq(new Set(headings).size, headings.length, "no version appears twice in the changelog");
t.ok(/subtitle=\{APP_NAME \+ " v" \+ APP_VERSION/.test(page), "Settings shows the version");
t.ok(/version: APP_VERSION, format: 2/.test(page), "and exported vault data records it");

console.log("\nserve.js needs Node 20 and says so up front");
t.eq(relay.NODE_MIN, 20, "the minimum is Node 20");
for (const [v, old] of [["v18.19.0", true], ["v16.20.2", true], ["v8.9.4", true], ["", true], ["nonsense", true], ["v20.0.0", false], ["v22.11.0", false], ["v24.1.0", false]]) {
  t.eq(relay.nodeTooOld(v), old, (v || "(empty)") + (old ? " is too old" : " is fine"));
}
const head = serveSrc.slice(0, serveSrc.indexOf('const http = require("http");'));
t.ok(/nodeTooOld\(process\.version\)/.test(head), "the check runs before anything else is loaded");
t.ok(!/\b(const|let)\b|=>|`/.test(head.replace(/\/\*[\s\S]*?\*\//g, "")), "and is written in syntax any Node parses (no const, let, arrows or template strings)");
{
  const fake = path.join(require("os").tmpdir(), "vault-fake-node18.js");
  fs.writeFileSync(fake, 'Object.defineProperty(process, "version", { value: "v18.19.0" });');
  const r = spawnSync(process.execPath, ["-r", fake, path.join(ROOT, "serve.js"), "0", "--no-open"], { encoding: "utf8", timeout: 15000 });
  fs.unlinkSync(fake);
  t.eq(r.status, 1, "on Node 18 serve.js stops with an error code");
  t.ok(/needs Node\.js 20 or newer; this is Node v18\.19\.0/.test(r.stderr), "and says which Node it needs", r.stderr);
}

console.log("\nthe GitHub workflows");
const testYml = read(".github/workflows/test.yml");
t.ok(/runs-on: windows-latest/.test(testYml), "tests run on Windows (the launcher tests need cmd, cscript and PowerShell)");
t.ok(/pull_request:\s*\n\s*branches: \[dev, main\]/.test(testYml), "on every pull request into dev or main");
t.ok(/- run: npm ci\s*\n\s*- run: npm test/.test(testYml), "installing from the lockfile, then npm test");
t.eq(Number((testYml.match(/node-version: (\d+)/) || [])[1]), relay.NODE_MIN, "on the oldest Node the vault supports");
t.ok(/contents: read/.test(testYml), "with read-only access");
t.ok(/browser: \[chrome, brave\]/.test(testYml) && /- run: node test\/browser\.test\.js \$\{\{ matrix\.browser \}\}/.test(testYml),
  "the browser test also runs in Chrome and in Brave, not only in the Edge the first job finds");
t.ok(/if: matrix\.browser == 'brave'\s*\n\s*run: choco install brave/.test(testYml) && /continue-on-error: \$\{\{ matrix\.browser == 'brave' \}\}/.test(testYml),
  "Brave is installed for its run, and a failed install doesn't fail the pull request");
t.ok(/- os: ubuntu-latest\s*\n\s*run: npm test/.test(testYml), "every suite runs on Linux too");
t.ok(/- os: macos-latest\s*\n\s*run: node test\/launchers\.test\.js && node test\/browser\.test\.js/.test(testYml), "and on a Mac, the launchers and the browser test");
{
  const bt = read("test/browser.test.js");
  t.ok(/const BROWSER_ORDER = \["edge", "chrome", "brave", "chromium"\];/.test(bt), "left to itself the browser test takes the first installed of Edge, Chrome, Brave and Playwright's Chromium");
  t.ok(!/chromium\.launch\(\{ channel: "msedge" \}\)/.test(bt), "it is no longer tied to Edge");
  t.eq(require("../package.json").scripts["test:browsers"], "node test/browser.test.js all", "npm run test:browsers runs it in every browser that's installed");
}
console.log("\nthe offline copy can't keep an old library");
{
  // sw.js serves lib/ cache-first under unchanging names. Its LIB_HASH must
  // follow the files, so a changed library changes sw.js and is fetched again.
  const files = [...sw.matchAll(/"\/(lib\/[^"]+)"/g)].map((m) => m[1]).sort();
  const h = crypto.createHash("sha256");
  for (const f of files) { h.update(f + "\n"); h.update(fs.readFileSync(path.join(ROOT, f))); }
  const want = h.digest("hex").slice(0, 16);
  const got = (sw.match(/const LIB_HASH = "([0-9a-f]+)"/) || [])[1];
  t.eq(got, want, "sw.js's LIB_HASH matches the " + files.length + " lib/ files it caches (update it to " + want + " when a library changes)");
}

const relYml = read(".github/workflows/release.yml");
t.ok(/push:\s*\n\s*branches: \[main\]/.test(relYml), "releases come only from main");
t.ok(/refs\/tags\/v\$VERSION/.test(relYml) && /already released/.test(relYml), "an already-released version releases nothing");
t.ok(/awk -v v="## \$VERSION"/.test(relYml) && /--notes-file notes\.md/.test(relYml), "the notes are that version's CHANGELOG section");
{
  // The download zip: everything the vault serves, every launcher, and nothing for developers.
  const cp = (relYml.match(/cp -r ([\s\S]*?) "\$DIR"\//) || [])[1] || "";
  const listed = [...cp.replace(/\\\n/g, " ").matchAll(/"([^"]+)"|(\S+)/g)].map((m) => m[1] || m[2]);
  const served = [...new Set(Object.values(relay.STATIC_FILES || {}).map((f) => f.split("/")[0]))];
  const launchers = fs.readdirSync(ROOT).filter((f) => /\.(bat|vbs|ps1|sh|command)$/i.test(f));
  t.ok(served.length > 5 && served.every((f) => listed.indexOf(f) >= 0), "the release zip has every file the server serves (" + served.join(", ") + ")",
    served.filter((f) => listed.indexOf(f) < 0));
  t.ok(launchers.every((f) => listed.indexOf(f) >= 0) && listed.indexOf("HOW TO RUN.txt") >= 0, "and every launcher, with HOW TO RUN.txt",
    launchers.filter((f) => listed.indexOf(f) < 0));
  t.ok(!listed.some((f) => /^(test|\.github|package(-lock)?\.json|node_modules|docs)$/.test(f)), "but none of the developer files");
  // README.md is read inside the zip too: every link in it to a file of ours must be one the zip has.
  const shipped = listed.concat(/cp docs\/portable\.md "\$DIR\/docs\/"/.test(relYml) ? ["docs/portable.md"] : []);
  const readmeLinks = [...read("README.md").matchAll(/\]\(([^)#\s]+)/g)].map((m) => decodeURIComponent(m[1])).filter((l) => !/^[a-z]+:/i.test(l));
  t.ok(readmeLinks.length > 3 && readmeLinks.every((l) => shipped.indexOf(l) >= 0),
    "every file README.md links to is in the release zip (" + readmeLinks.join(", ") + ")", readmeLinks.filter((l) => shipped.indexOf(l) < 0));
  // HOW TO RUN.txt comes with the zip as well: a file it names (outside a web
  // address) must be one the zip has.
  const howTo = read("HOW TO RUN.txt").replace(/https?:\/\/\S+/g, "");
  const howToFiles = [...howTo.matchAll(/(?:[\w-]+[\\/])*[\w-]+\.md\b/g)].map((m) => m[0].replace(/\\/g, "/"));
  t.ok(howToFiles.length > 0 && howToFiles.every((f) => shipped.indexOf(f) >= 0),
    "every file HOW TO RUN.txt names is in the release zip (" + [...new Set(howToFiles)].join(", ") + ")", howToFiles.filter((f) => shipped.indexOf(f) < 0));
  t.ok(/zip -qr "\$DIR\.zip" "\$DIR"/.test(relYml) && /--notes-file notes\.md "\$DIR\.zip"/.test(relYml), "and it's attached to the release");

  // Without Node, the launcher serves a copy of the app's files: the same list.
  const bat = read("Start RP Card Vault.bat");
  const staged = ((bat.match(/robocopy "%~dp0\." "%STAGE%" ([^\r\n]*?) \/NJH/) || [])[1] || "").split(/\s+/)
    .concat(/robocopy "%~dp0lib" "%STAGE%\\lib"/.test(bat) ? ["lib"] : []);
  t.ok(served.every((f) => staged.indexOf(f) >= 0), "the Python fallback's copy has every file the server serves",
    served.filter((f) => staged.indexOf(f) < 0));

  // The Mac and Linux launchers: in the zip marked as programs, and the same copy without Node.
  const unix = launchers.filter((f) => /\.(sh|command)$/i.test(f));
  t.ok(unix.length === 3 && unix.every((f) => new RegExp("chmod \\+x [^\\n]*\\$DIR/" + reEscape(f)).test(relYml)), "start.sh, stop.sh and the .command are marked as programs in the zip", unix);
  const sh = read("start.sh");
  const shStaged = [...(((sh.match(/\ncp ([^\n]*) "\$STAGE\/"/) || [])[1] || "").matchAll(/"\$DIR\/([^"]+)"/g))].map((m) => m[1])
    .concat(/cp -R "\$DIR\/lib" "\$STAGE\/lib"/.test(sh) ? ["lib"] : []);
  t.ok(served.every((f) => shStaged.indexOf(f) >= 0), "start.sh's Python fallback copies every file the server serves too",
    served.filter((f) => shStaged.indexOf(f) < 0));
  t.ok(shStaged.every((f) => served.indexOf(f) >= 0), "and nothing else", shStaged.filter((f) => served.indexOf(f) < 0));
}
{
  // The awk the workflow runs, done in JS: the section must exist and not run into the next one.
  const lines = changelog.split("\n");
  const at = lines.indexOf("## " + version);
  const next = lines.findIndex((l, i) => i > at && /^## /.test(l));
  const notes = lines.slice(at + 1, next < 0 ? undefined : next).join("\n").trim();
  t.ok(at >= 0 && notes.length > 20, "this version's notes aren't empty", notes.slice(0, 80));
  t.ok(notes.indexOf("## ") < 0, "and stop at the next version");
}

console.log("\nchanges/: one notes file per change, gathered at a release");
{
  const os = require("os");
  const R = require("../tools/release.js");
  const dir = path.join(ROOT, "changes");
  const waiting = fs.readdirSync(dir).filter((n) => n !== "README.md");
  const problems = [].concat(...waiting.map((n) => R.fragmentProblems(n, fs.readFileSync(path.join(dir, n), "utf8"))));
  t.ok(problems.length === 0, "every file waiting in changes/ is well-formed (" + waiting.length + ")", problems);

  t.eq(R.fragmentProblems("fix-port.md", "- **Something.** Now it works.\n"), [], "a fix's entry passes");
  t.ok(R.fragmentProblems("port.md", "- x").length && R.fragmentProblems("fix-port.md", "").length &&
    R.fragmentProblems("fix-port.md", "## 1.2.3\n- x").length && R.fragmentProblems("fix-port.md", "Fixed it.").length,
    "a bad name, an empty file, a heading or text that isn't an entry are refused");
  t.eq([R.nextVersion("1.11.0", false), R.nextVersion("1.11.0", true), R.nextVersion("1.9.9", true)], ["1.11.1", "1.12.0", "1.10.0"],
    "a patch for fixes, a minor when anything is new");

  // A whole release, on a copy of the five files it changes.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vault-release-"));
  try {
    for (const f of ["RP_Card_Vault.html", "serve.js", "package.json", "package-lock.json", "CHANGELOG.md"]) fs.copyFileSync(path.join(ROOT, f), path.join(tmp, f));
    fs.mkdirSync(path.join(tmp, "changes"));
    fs.writeFileSync(path.join(tmp, "changes", "README.md"), "kept");
    fs.writeFileSync(path.join(tmp, "changes", "fix-b.md"), "- **B fixed.** Now B.\n");
    fs.writeFileSync(path.join(tmp, "changes", "feature-a.md"), "- **A is new.** You can A.\n");
    const was = JSON.parse(fs.readFileSync(path.join(tmp, "package.json"), "utf8")).version;
    const v = R.release(tmp);
    const rd = (f) => fs.readFileSync(path.join(tmp, f), "utf8");
    t.eq(v, R.nextVersion(was, true), "a feature among them makes it a minor release (" + was + " → " + v + ")");
    t.ok(rd("RP_Card_Vault.html").indexOf('APP_VERSION = "' + v + '"') >= 0 && rd("serve.js").indexOf('VAULT_VERSION = "' + v + '"') >= 0 &&
      JSON.parse(rd("package.json")).version === v && JSON.parse(rd("package-lock.json")).version === v &&
      JSON.parse(rd("package-lock.json")).packages[""].version === v, "the version changes in all four places");
    t.ok(rd("CHANGELOG.md").indexOf("## " + v + "\n\n- **A is new.** You can A.\n- **B fixed.** Now B.\n\n## " + was + "\n") >= 0,
      "the entries go under a new heading above the last release, new things first");
    t.eq(fs.readdirSync(path.join(tmp, "changes")), ["README.md"], "and the files are gone, all but the README");
    let err = null; try { R.release(tmp); } catch (e) { err = e; }
    t.ok(err && /nothing to release/.test(err.message), "with nothing waiting, it refuses");
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

t.done();
