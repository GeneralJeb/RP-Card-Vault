/**
 * The real page in a real browser, end to end.
 *
 *   node test/browser.test.js
 *
 * The other suites test the parts; this one drives the page itself, the way
 * you would, in a headless browser driven by Playwright:
 *
 *   start → add a folder → scan → search → edit and Save to card → tag →
 *   move to trash → send to a folder destination → Settings and AI panels →
 *   reload, and everything is still there
 *
 * The folder picker can't be clicked through headless, so the test hands the
 * page a folder in the browser's private storage (OPFS) instead, filled with
 * real card files built by the page's own code. Everything runs against a
 * scratch server on a free port with a scratch workspace.
 *
 * Which browser: the vault runs in any Chromium browser, and so does this.
 *
 *   node test/browser.test.js           the first installed of Edge, Chrome,
 *                                       Brave, then Playwright's own Chromium
 *   node test/browser.test.js brave     that one (edge, chrome, brave, chromium,
 *                                       or the path to a browser's program);
 *                                       it's a failure if it isn't installed
 *   node test/browser.test.js all       each of the four that is installed,
 *                                       one after the other
 *
 * VAULT_TEST_BROWSER does the same as the word after the file name. Real,
 * installed browsers come before Playwright's own because they are what
 * people use; Playwright's needs "npx playwright install chromium" once.
 * With no browser at all the suite is skipped on your computer, but fails on
 * GitHub (CI is set).
 *
 * Firefox and Safari aren't run: they have no File System Access API, so the
 * vault can't file cards in them. What the page says to someone who opens it
 * in one of those, or in a Brave with that API still switched off, is checked
 * here all the same, in a tab made to look like one.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");
const { loadPureRegion } = require("./pure-region");
const t = require("./harness");

const ROOT = path.join(__dirname, "..");
// The key held to add a card to the selection, and to reach the browser's own
// shortcuts: Cmd on a Mac, Ctrl everywhere else. A Control-click on a Mac is a
// right-click, so it opens the card's menu instead of selecting it.
const SELECT_KEY = "ControlOrMeta";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const { mod: V } = loadPureRegion(["solidPng", "writeCardIntoPng", "buildV2Payload", "newCardPayload", "parseCardBytes", "readZipDirectory", "readZipEntry", "makeChunk", "cardPictures"]);
const cardPng = (o, rgb, more) => {
  const v3 = V.newCardPayload(o);
  Object.assign(v3.data, more || {});
  return Buffer.from(V.writeCardIntoPng(V.solidPng(40, 60, rgb), v3, V.buildV2Payload(v3)));
};

/* ── which browser ── */

const BROWSERS = {
  edge: { name: "Microsoft Edge", channel: "msedge" },
  chrome: { name: "Google Chrome", channel: "chrome" },
  brave: { name: "Brave", paths: () => {
    const env = process.env;
    if (process.platform === "win32") {
      return [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean)
        .map((d) => path.join(d, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"));
    }
    if (process.platform === "darwin") return ["/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"];
    return ["/usr/bin/brave-browser", "/usr/bin/brave", "/opt/brave.com/brave/brave-browser", "/snap/bin/brave"];
  } },
  chromium: { name: "Chromium (Playwright's own)" },
};
const BROWSER_ORDER = ["edge", "chrome", "brave", "chromium"];

/** The browser asked for: the word after the file name, or VAULT_TEST_BROWSER. "" for the first installed. */
function askedBrowser() {
  const arg = process.argv.slice(2).filter((a) => !/^--/.test(a))[0];
  return String(arg || process.env.VAULT_TEST_BROWSER || "").trim();
}

/** Launch one browser: { browser, name }, or { missing: why } when it isn't installed. Other failures are thrown. */
async function launchOne(chromium, key) {
  const known = BROWSERS[key.toLowerCase()];
  const opts = {};
  let name = known ? known.name : path.basename(key);
  if (!known) {
    if (!fs.existsSync(key)) return { missing: "there's no browser called " + JSON.stringify(key) + " (edge, chrome, brave, chromium, or a path), and no program at that path" };
    opts.executablePath = key;
  } else if (known.channel) {
    opts.channel = known.channel;
  } else if (known.paths) {
    const found = known.paths().filter((p) => fs.existsSync(p))[0];
    if (!found) return { missing: name + " isn't installed" };
    opts.executablePath = found;
  }
  try { return { browser: await chromium.launch(opts), name }; }
  catch (e) {
    if (/is not found|Executable doesn't exist|playwright install/i.test(e.message)) {
      return { missing: name + " isn't installed" + (key === "chromium" ? " (npx playwright install chromium)" : "") };
    }
    throw e;
  }
}

/** Run this file once for each browser that's installed. */
function runInEach() {
  const { spawnSync } = require("child_process");
  const results = [];
  for (const key of BROWSER_ORDER) {
    console.log("\n" + "#".repeat(64) + "\n#  " + BROWSERS[key].name + "\n" + "#".repeat(64));
    const r = spawnSync(process.execPath, [__filename, key, "--if-installed"], { stdio: "inherit", env: Object.assign({}, process.env, { VAULT_TEST_BROWSER: "" }) });
    results.push({ key, code: r.status === null ? 1 : r.status });
  }
  console.log("\n" + "#".repeat(64));
  // 3 is "not installed", from a run started with --if-installed.
  for (const r of results) console.log((r.code === 0 ? "  PASS  " : r.code === 3 ? "  none  " : "  FAIL  ") + BROWSERS[r.key].name + (r.code === 3 ? " (not installed)" : ""));
  const ran = results.filter((r) => r.code !== 3);
  if (!ran.length) return skipAll("no browser is installed (Edge, Chrome, Brave, or npx playwright install chromium)");
  console.log("");
  for (const r of ran) t.ok(r.code === 0, "the whole test passes in " + BROWSERS[r.key].name);
  t.done();
}

function freePort() {
  return new Promise((resolve) => {
    const s = http.createServer();
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

function up(port) {
  return new Promise((resolve) => {
    http.get({ host: "127.0.0.1", port, path: "/__vault/status" }, (res) => { res.resume(); resolve(res.statusCode === 200); })
      .on("error", () => resolve(false));
  });
}

/* ── OPFS helpers, run inside the page ── */

async function writeFiles(page, dir, files) {
  await page.evaluate(async ({ dir, files }) => {
    let d = await navigator.storage.getDirectory();
    for (const part of dir.split("/")) d = await d.getDirectoryHandle(part, { create: true });
    for (const [name, b64] of files) {
      const w = await (await d.getFileHandle(name, { create: true })).createWritable();
      await w.write(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
      await w.close();
    }
  }, { dir, files: files.map(([n, buf]) => [n, buf.toString("base64")]) });
}

/** Every file under an OPFS folder, as "sub/dir/name" → size. */
async function listFiles(page, dir) {
  return page.evaluate(async (dir) => {
    const out = {};
    const walk = async (h, pre) => {
      for await (const [name, e] of h.entries()) {
        if (e.kind === "directory") await walk(e, pre + name + "/");
        else out[pre + name] = (await e.getFile()).size;
      }
    };
    await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle(dir), "");
    return out;
  }, dir);
}

async function readFile(page, dir, rel) {
  const b64 = await page.evaluate(async ({ dir, rel }) => {
    let h = await (await navigator.storage.getDirectory()).getDirectoryHandle(dir);
    const parts = rel.split("/");
    for (const p of parts.slice(0, -1)) h = await h.getDirectoryHandle(p);
    const buf = new Uint8Array(await (await (await h.getFileHandle(parts[parts.length - 1])).getFile()).arrayBuffer());
    let s = "";
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(s);
  }, { dir, rel });
  return new Uint8Array(Buffer.from(b64, "base64"));
}

async function main() {
  if (askedBrowser().toLowerCase() === "all") return runInEach();
  let chromium;
  try { ({ chromium } = require("playwright")); }
  catch (e) { return skipAll("the playwright package isn't installed (npm install)"); }
  const asked = askedBrowser();
  let browser = null, browserName = "";
  if (asked) {
    // A browser that was asked for by name has to be there: testing nothing must never pass.
    const got = await launchOne(chromium, asked);
    if (got.missing) {
      if (process.argv.indexOf("--if-installed") >= 0) { console.log("  – " + got.missing); t.done(3); return; }
      t.ok(false, "the browser test can't run: " + got.missing);
      return t.done();
    }
    browser = got.browser; browserName = got.name;
  } else {
    const missing = [];
    for (const key of BROWSER_ORDER) {
      const got = await launchOne(chromium, key);
      if (got.browser) { browser = got.browser; browserName = got.name; break; }
      missing.push(got.missing);
    }
    if (!browser) return skipAll("no browser to run it in: " + missing.join("; "));
  }
  console.log(browserName + " " + browser.version());
  // Chromium 153 (and Edge 153) close the whole browser when a page that has
  // saved a folder handle opens its saved data again: a regression, fixed in
  // 154. On 153 the vault shows a notice before opening anything. On a real
  // 153 the reload step checks that it does; on a newer Edge, a tab that
  // claims to be 153 does.
  const reloadCrashes = Number(browser.version().split(".")[0]) === 153;
  const UA_153 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36 Edg/153.0.3405.12";

  const port = await freePort();
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vault-browser-ws-"));
  const server = spawn(process.execPath, [path.join(ROOT, "serve.js"), String(port), "--no-open"],
    { cwd: ROOT, env: Object.assign({}, process.env, { VAULT_WORKSPACE: ws }), stdio: "ignore" });
  const cleanup = async () => {
    try { await browser.close(); } catch (e) { /* already closed */ }
    try { server.kill(); } catch (e) { /* already gone */ }
    try { fs.rmSync(ws, { recursive: true, force: true }); } catch (e) { /* busy on Windows: left in temp */ }
  };
  for (let i = 0; i < 100 && !(await up(port)); i++) await wait(100);

  const url = "http://127.0.0.1:" + port + "/RP_Card_Vault.html";
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const problems = [];
  const offsite = [];
  page.on("pageerror", (e) => problems.push("page error: " + e.message));
  page.on("console", (m) => {
    // Babel's note that the app is over 500 KB is expected and harmless.
    if (m.type() === "error" && !/code generator has deoptimised/.test(m.text())) problems.push("console: " + m.text());
  });
  // Nothing may come from anywhere but the vault itself: libraries and fonts included.
  page.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith("http://127.0.0.1:" + port + "/") && !/^(data|blob):/.test(u)) offsite.push(u);
  });
  // Confirmations are answered yes, as you would.
  page.on("dialog", (d) => d.accept());
  // The folder picker hands over an OPFS folder: "Cards" unless told otherwise.
  // The save dialog hands over an OPFS file: window.__saveAs, a path.
  await page.addInitScript(() => {
    window.showSaveFilePicker = async (o) => {
      const parts = (window.__saveAs || o.suggestedName).split("/");
      let h = await navigator.storage.getDirectory();
      for (const p of parts.slice(0, -1)) h = await h.getDirectoryHandle(p, { create: true });
      return h.getFileHandle(parts[parts.length - 1], { create: true });
    };
    window.showDirectoryPicker = async () =>
      (window.__pickFolder || "Cards").split("/").reduce(async (h, part) => (await h).getDirectoryHandle(part, { create: true }), navigator.storage.getDirectory());
  });

  const toast = (re) => page.getByText(re).first().waitFor();
  const tile = (name) => page.locator(".cardTile").filter({ hasText: name }).first();
  const shown = async () => Number(((await page.getByText(/\d+ shown/).first().innerText()).match(/(\d+) shown/) || [])[1]);

  const step = async (title, fn) => {
    console.log("\n" + title);
    // Each step says how long it took, so a timeout shows whether the runner is
    // only slow (every step longer) or one step hangs.
    const began = Date.now();
    const took = () => "  (" + ((Date.now() - began) / 1000).toFixed(1) + " s)";
    try { await fn(); console.log(took()); }
    catch (e) {
      console.log(took());
      t.ok(false, title + " — " + e.message.split("\n")[0]);
      const shot = path.join(process.env.RUNNER_TEMP || os.tmpdir(), "vault-browser-fail.png");
      try { await page.screenshot({ path: shot, fullPage: true }); console.log("  screenshot: " + shot); } catch (x) { /* page gone */ }
      throw e;
    }
  };

  try {
    await step("the page starts", async () => {
      await page.goto(url);
      await page.locator("#root[data-mounted='1']").waitFor({ timeout: 30000 });
      t.ok(!(await page.getByText("RP Card Vault failed to start").count()), "no failure panel");
      t.ok(await page.evaluate(() => [typeof React, typeof ReactDOM, typeof Babel, typeof JSZip].join() === "object,object,object,function"),
        "React, ReactDOM, Babel and JSZip are loaded");
      if (reloadCrashes) {
        // A real 153 shows the browser-bug notice first. This profile is new and
        // has no saved folders yet, so going ahead is safe.
        await page.getByText(/^Update (Edge|Chrome|Brave|Opera|this browser) before opening the vault$/).waitFor();
        t.ok(true, "on a 153 browser the notice comes first");
        await page.getByRole("button", { name: "Open the vault anyway" }).click();
      }
    });

    await writeFiles(page, "Cards", [
      ["Ada Clockmaker.png", cardPng({ name: "Ada Clockmaker", description: "A clockmaker.", tags: ["victorian"] }, [90, 60, 120])],
      ["Bram Lighthouse.png", cardPng({ name: "Bram Lighthouse", description: "Keeps the light.", tags: ["sea"] }, [40, 90, 120], {
        alternate_greetings: ["The lamp is lit.", "A storm is coming."],
        character_book: { name: "Coast", entries: [{ keys: ["/\\b(gulls?|terns?){1,2}\\b/i", "seabird"], content: "Birds of the coast.", insertion_order: 100 }] },
      })],
      ["Cora Gardener.png", cardPng({ name: "Cora Gardener", description: "Grows roses.", tags: [] }, [60, 120, 60])],
    ]);
    await page.evaluate(async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Frontend", { create: true }));

    await step("adding a folder scans its cards", async () => {
      await page.getByText("Add a folder").first().click();
      await toast(/Scan complete — 3 cards indexed/);
      for (const n of ["Ada Clockmaker", "Bram Lighthouse", "Cora Gardener"]) t.ok(await tile(n).isVisible(), n + " is in the grid");
      t.eq(await shown(), 3, "3 shown");
      // The grid wasn't on the page when it first loaded (the "add a folder"
      // screen was), and must still measure itself. Unmeasured, it counts one
      // column and draws only the first few cards of a bigger folder.
      const cols = Number(await page.locator(".card-grid").getAttribute("data-cols"));
      t.ok(cols > 1, "the grid measured itself once it appeared (" + cols + " columns)");
    });

    await step("the vault data is backed up into the folder after the first scan", async () => {
      await toast(/Vault data backed up to Cards\/_vault data/);
      const files = Object.keys(await listFiles(page, "Cards")).filter((f) => /^_vault data\//.test(f));
      t.eq(files.length, 1, "one backup file in Cards/_vault data", files);
      t.ok(/^_vault data\/rp-card-vault-data \d{8}-\d{6}\.json$/.test(files[0] || ""), "named with the date and time", files[0]);
      const data = JSON.parse(Buffer.from(await readFile(page, "Cards", files[0])).toString("utf8"));
      t.ok(data.app === "RP Card Vault" && data.format === 2 && Array.isArray(data.edits), "it's a full vault-data export that Import vault data reads");
      t.ok(/\b3 cards\b/.test(await page.locator("body").innerText()), "and isn't indexed as a card");
    });

    await step("search narrows the grid", async () => {
      const box = page.getByPlaceholder(/^Search/);
      await box.fill("lighthouse");
      await page.waitForFunction(() => /\b1 shown\b/.test(document.body.innerText));
      t.ok(await tile("Bram Lighthouse").isVisible() && !(await tile("Ada Clockmaker").count()), "only Bram Lighthouse matches");
      await box.fill("");
      await page.waitForFunction(() => /\b3 shown\b/.test(document.body.innerText));
      t.ok(true, "clearing it brings the rest back");
    });

    await step("a deep search shows only what the words typed now find", async () => {
      const box = page.getByPlaceholder(/^Search/);
      await page.getByText("Deep text").first().click();
      // "storm" is only in one of Bram's greetings: a deep hit, not a name or tag.
      await box.fill("storm");
      await page.getByText(/^1 deep hits$/).waitFor();
      t.ok(await tile("Bram Lighthouse").isVisible(), "the deep search finds Bram by his greeting");
      // Typed on to other words, the old hit doesn't count while the next search waits.
      await box.fill("cora");
      t.eq(await tile("Bram Lighthouse").count(), 0, "Bram is gone the moment the words change");
      t.eq(await page.getByText(/deep hits$/).count(), 0, "and the old hit count with him");
      await page.waitForFunction(() => /\b1 shown\b/.test(document.body.innerText));
      await page.getByText(/^0 deep hits$/).waitFor();   // the deep search for "cora" has run
      t.ok(await tile("Cora Gardener").isVisible() && !(await tile("Bram Lighthouse").count()), "and after the deep search for the new words, only Cora");
      // The same words in other case or spacing are the same search.
      await box.fill("storm");
      await page.getByText(/^1 deep hits$/).waitFor();
      await box.fill("  STORM ");
      t.ok(await tile("Bram Lighthouse").isVisible(), "case and spaces don't drop the hit");
      await box.fill("");
      await page.getByText("Deep text").first().click();
      await page.waitForFunction(() => /\b3 shown\b/.test(document.body.innerText));
    });

    await step("a right-click menu and a dialog keep the keys to themselves", async () => {
      const menu = page.getByText("Open in inspector");
      const inspectorOpen = () => page.getByText(/^Tags & Notes/).isVisible();
      await tile("Ada Clockmaker").click();
      await page.getByText(/^Tags & Notes/).waitFor();
      await tile("Cora Gardener").click({ button: "right" });
      await menu.waitFor();
      const selectedNames = () => page.evaluate(() => Array.from(document.querySelectorAll(".cardTile"))
        .filter((el) => /accent-warm\)/.test(el.style.border)).map((el) => el.innerText.split("\n")[0]));
      t.eq(await selectedNames(), ["Cora Gardener"], "the right-clicked card is selected");
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(300);
      t.eq(await selectedNames(), ["Cora Gardener"], "an arrow key with the menu up doesn't move to another card");
      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "detached" });
      t.ok(await inspectorOpen(), "Escape closes the menu, not the inspector behind it");
      // A press on the menu's own header (or scrollbar) is in the menu.
      await tile("Cora Gardener").click({ button: "right" });
      await menu.waitFor();
      const header = await page.evaluate(() => {
        const r = Array.from(document.querySelectorAll("div")).find((d) => d.style.zIndex === "300").firstElementChild.getBoundingClientRect();
        return [r.x + 10, r.y + r.height / 2];
      });
      await page.mouse.click(header[0], header[1]);
      t.ok(await menu.isVisible(), "clicking the menu's header doesn't close it");
      await page.mouse.click(700, 15);   // the header bar, outside the menu
      await menu.waitFor({ state: "detached" });
      t.ok(true, "a click outside it does");
      // "/" in a dialog stays in the dialog.
      await page.keyboard.press("Escape");
      await page.getByTitle("Settings", { exact: true }).click();
      const settings = page.getByText(/ cards indexed$/);   // the dialog's subtitle
      await settings.waitFor();
      await settings.click();   // focus on the dialog, not a box (nor a toggle)
      t.eq(await page.evaluate(() => document.activeElement.tagName), "BODY", "nothing in the dialog has focus");
      await page.keyboard.press("/");
      t.ok(!(await page.evaluate(() => document.activeElement && /^Search/.test(document.activeElement.placeholder || ""))),
        "/ in Settings doesn't jump to the search box behind it");
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await settings.waitFor({ state: "detached" });
      await page.keyboard.press("/");
      t.ok(await page.evaluate(() => /^Search/.test(document.activeElement.placeholder || "")), "with nothing up, / goes to the search box");
      await page.keyboard.press("Escape");
    });

    await step("Ctrl+F and Ctrl+S are the browser's, not the card's f and s", async () => {
      const favourites = () => page.evaluate(() => new Promise((res) => {
        const r = indexedDB.open("rpCardVault");
        r.onsuccess = () => {
          const q = r.result.transaction("edits", "readonly").objectStore("edits").getAll();
          q.onsuccess = () => res(q.result.filter((e) => e.favorite).length);
        };
      }));
      const before = await favourites();
      await tile("Bram Lighthouse").click();
      await page.keyboard.press(SELECT_KEY + "+f");
      await page.keyboard.press(SELECT_KEY + "+s");
      await page.waitForTimeout(500);
      t.eq(await favourites(), before, "Ctrl+F doesn't favourite the card you're looking at");
      t.eq(await page.getByText("Normalize tag case and separators").count(), 0, "and Ctrl+S doesn't start a send (which opens Settings with no destination)");
      await page.keyboard.press("Escape");
    });

    await step("an edit is saved into the card file, with a backup", async () => {
      await tile("Ada Clockmaker").click();
      await page.getByText("Fields", { exact: true }).click();
      const desc = page.locator("xpath=//label[normalize-space()='Description']/following::textarea[1]");
      await desc.fill("A clockmaker who repairs time itself.");
      const save = page.getByRole("button", { name: /Save to card \(1\)/ });
      await save.click();
      await page.getByRole("button", { name: /Saved/ }).first().waitFor();
      const parsed = await V.parseCardBytes(await readFile(page, "Cards", "Ada Clockmaker.png"), "Ada Clockmaker.png");
      t.ok(parsed.ok && parsed.data.description === "A clockmaker who repairs time itself.", "the file on disk has the new description", parsed.data && parsed.data.description);
      t.eq(parsed.data.name, "Ada Clockmaker", "and keeps everything else");
      const files = Object.keys(await listFiles(page, "Cards"));
      t.ok(files.some((f) => /backup/i.test(f) && /Ada Clockmaker/.test(f)), "a backup of the original was made first", files);
      // The save rescans the folder; the backup must not be indexed as a card.
      await page.waitForTimeout(1500);
      t.ok(/\b3 cards\b/.test(await page.locator("header, body").first().innerText()), "the backup isn't counted as a card (still 3 cards)");
      t.eq(await page.getByText("_vault backups", { exact: true }).count(), 0, "and the backup folder isn't in the folder tree");
      // The save clears the vault's edit, so the field has to show the file's new text.
      t.eq(await desc.inputValue(), "A clockmaker who repairs time itself.", "the Fields tab shows the saved text without picking another card");
    });

    await step("a tag is added", async () => {
      await page.getByText(/^Tags & Notes/).click();
      const tagBox = page.getByPlaceholder("add tag, Enter to commit").first();   // card tags (the second box is vault-only tags)
      await tagBox.fill("clockwork");
      await tagBox.press("Enter");
      await page.getByPlaceholder("filter tags…").fill("clockwork");
      await page.locator("text=clockwork").nth(1).waitFor();
      t.ok(true, "it appears in the sidebar's tag list");
      await page.getByPlaceholder("filter tags…").fill("");
    });

    await step("a tag you add is marked, and one taken off again leaves nothing to save", async () => {
      // The card-tag box's chips, as "tag=colour". Ada has "victorian" from her file and "clockwork" added here.
      const chips = () => page.evaluate(() => {
        const wrap = document.querySelector("input[placeholder='add tag, Enter to commit']").parentElement.previousElementSibling;
        return Array.from(wrap.children).filter((c) => c.firstChild && c.firstChild.nodeType === 3)
          .map((c) => c.firstChild.nodeValue + "=" + getComputedStyle(c).color);
      });
      const colour = (list, tag) => (list.filter((c) => c.startsWith(tag + "="))[0] || "").split("=")[1];
      const ada = await chips();
      t.ok(colour(ada, "victorian") && colour(ada, "clockwork") && colour(ada, "victorian") !== colour(ada, "clockwork"),
        "the added tag is marked apart from the file's own", ada);
      await tile("Cora Gardener").click();
      await page.getByText(/^Tags & Notes/).click();
      const box = page.getByPlaceholder("add tag, Enter to commit").first();
      await box.fill("zz");
      await box.press("Enter");
      await page.getByRole("button", { name: /Save to card \(1\)/ }).waitFor();
      await page.evaluate(() => {
        const wrap = document.querySelector("input[placeholder='add tag, Enter to commit']").parentElement.previousElementSibling;
        Array.from(wrap.children).filter((c) => c.firstChild && c.firstChild.nodeValue === "zz")[0].lastElementChild.click();
      });
      await page.getByRole("button", { name: /Saved/ }).first().waitFor();
      t.ok(true, "taking it off again leaves nothing to save");
      t.eq(await page.getByText("revert to the card's own tags").count(), 0, "and no tag edit to revert");
    });

    await step("keys don't reach the card behind the flag dialog", async () => {
      const favourites = () => page.evaluate(() => new Promise((res) => {
        const r = indexedDB.open("rpCardVault");
        r.onsuccess = () => {
          const q = r.result.transaction("edits", "readonly").objectStore("edits").getAll();
          q.onsuccess = () => res(q.result.filter((e) => e.favorite).length);
        };
      }));
      const favouritesBecome = async (n, what) => {
        for (let i = 0; i < 50 && (await favourites()) !== n; i++) await wait(100);
        t.eq(await favourites(), n, what);
      };
      const before = await favourites();
      const dialog = page.getByText("Vault-only. Flags and their reasons are never written").first();
      const openDialog = async () => {
        await page.getByText(/^\+ .*Needs a rewrite$/).first().click();
        await dialog.waitFor();
        await dialog.click();   // out of the reason box, as a click anywhere on the dialog does
      };
      // Cora is open in the inspector.
      await openDialog();
      await page.keyboard.press("f");
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await dialog.waitFor({ state: "detached" });
      // f once the dialog is closed favourites Cora: once, not twice (which would undo it).
      await page.keyboard.press("f");
      await favouritesBecome(before + 1, "f behind the dialog did nothing; f after it favourited the card");
      await openDialog();
      await page.keyboard.press("Escape");
      t.ok(await dialog.isVisible(), "Escape doesn't close the dialog");
      t.ok(await page.getByText(/^Tags & Notes/).isVisible(), "nor the inspector behind it");
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await page.keyboard.press("f");
      await favouritesBecome(before, "f takes the favourite off again");
    });

    await step("looking through a card's lorebook and greetings changes nothing", async () => {
      await tile("Bram Lighthouse").click();
      const saved = page.getByRole("button", { name: /Saved/ }).first();
      await page.getByRole("tab", { name: /^Lorebook/ }).click();
      // A regex key can hold a comma: going in and out of the box mustn't split it.
      const keys = page.locator(".lore-keys").first();
      await keys.click();
      await keys.press("Tab");
      t.eq(await keys.inputValue(), "/\\b(gulls?|terns?){1,2}\\b/i, seabird", "the keys are as the file has them");
      t.ok(await saved.isVisible(), "and there's nothing to save");
      // Editing the keys keeps the regex whole too, and typing them back is no change.
      await keys.fill("/\\b(gulls?|terns?){1,2}\\b/i, seabird, gannet");
      await keys.press("Tab");
      t.eq(await keys.inputValue(), "/\\b(gulls?|terns?){1,2}\\b/i, seabird, gannet", "editing the keys keeps the regex key whole");
      await page.getByRole("button", { name: /Save to card \(1\)/ }).waitFor();
      await keys.fill("/\\b(gulls?|terns?){1,2}\\b/i, seabird");
      await keys.press("Tab");
      t.ok(await saved.isVisible(), "and typing them back leaves nothing to save");
      // A greeting typed back to what it was is no change either, as a field is.
      await page.getByRole("tab", { name: /^Greetings/ }).click();
      const second = page.locator("xpath=//label[starts-with(normalize-space(), 'Alternate greetings')]/following::textarea[2]");
      t.eq(await second.inputValue(), "A storm is coming.", "the second greeting is the file's");
      await second.fill("A storm is coming tonight.");
      await page.getByRole("button", { name: /Save to card \(1\)/ }).waitFor();
      await second.fill("A storm is coming.");
      t.ok(await saved.isVisible(), "typing it back leaves nothing to save");
    });

    await step("a lorebook whose scan depth isn't a number still opens", async () => {
      // The file's own value is shown as text; React can't draw an object, and
      // one used to take the whole page down.
      await writeFiles(page, "Cards", [["Eli Oddbook.png", cardPng({ name: "Eli Oddbook", description: "Odd book." }, [120, 120, 40], {
        character_book: { name: "Odd", scan_depth: { depth: 4 }, token_budget: "lots", entries: [{ keys: ["odd"], content: "Odd." }] },
      })]]);
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await tile("Eli Oddbook").click();
      await page.getByRole("tab", { name: /^Lorebook/ }).click();
      const row = page.locator("div").filter({ has: page.getByText("Scan depth", { exact: true }) }).last();
      await row.waitFor();
      t.eq(await row.innerText(), "Scan depth\n{\"depth\":4}", "the scan depth is shown as the file has it");
      t.ok(await tile("Eli Oddbook").isVisible(), "and the page is still there");
      await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle("Cards")).removeEntry("Eli Oddbook.png"));
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await page.waitForFunction(() => !Array.from(document.querySelectorAll(".cardTile")).some((e) => /Eli Oddbook/.test(e.textContent)));
    });

    await step("the Raw tab says when it hasn't read the card file, and asks before copying without it", async () => {
      await tile("Ada Clockmaker").click();
      await page.getByRole("tab", { name: /^Raw/ }).click();
      await page.locator("pre").filter({ hasText: "chara_card_v3" }).first().waitFor();
      await page.waitForFunction(() => !document.querySelector(".raw-warning"));
      t.ok(true, "once the file is read there's no warning");
      // A card whose file has gone since the last scan: the file can't be read.
      await writeFiles(page, "Cards", [["Dora Vanishing.png", cardPng({ name: "Dora Vanishing", description: "Here and gone." }, [120, 40, 40])]]);
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await tile("Dora Vanishing").waitFor();
      await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle("Cards")).removeEntry("Dora Vanishing.png"));
      await tile("Dora Vanishing").click();
      await page.getByRole("tab", { name: /^Raw/ }).click();
      const warn = page.locator(".raw-warning").filter({ hasText: "couldn't be read" });
      await warn.waitFor();
      t.ok(/couldn't be read/.test(await warn.innerText()) && /lorebook entry extensions/.test(await warn.innerText()), "a file that can't be read is said so, and what that leaves out", await warn.innerText());
      const asked = [];
      const seen = (d) => asked.push(d.message());
      page.on("dialog", seen);
      await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.resolve(); });   // a headless browser may refuse the real one
      await page.getByRole("button", { name: "Copy V3 JSON" }).click();
      await toast(/V3 JSON copied \(without the file's extra fields\)/);
      page.off("dialog", seen);
      t.ok(asked.length === 1 && /Copy it anyway\?/.test(asked[0]), "Copy asks first, and still copies when you say yes", asked);
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await page.waitForFunction(() => !Array.from(document.querySelectorAll(".cardTile")).some((e) => /Dora Vanishing/.test(e.textContent)));
    });

    await step("the inspector shows what a save wrote, and keeps what you do meanwhile", async () => {
      await writeFiles(page, "Cards", [["Nell Editor.png", cardPng({ name: "Nell Editor", description: "Edits.", tags: ["ink"] }, [120, 90, 40], {
        personality: "Quiet.", alternate_greetings: ["One.", "Two."],
        character_book: { name: "Press", entries: [{ keys: ["type"], content: "Lead type.", insertion_order: 10, position: "before_char" }] },
      })]]);
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await tile("Nell Editor").waitFor();
      await tile("Nell Editor").click();
      const file = async () => (await V.parseCardBytes(await readFile(page, "Cards", "Nell Editor.png"), "Nell Editor.png"));
      const box = (label) => page.locator("xpath=//label[starts-with(normalize-space(), '" + label + "')]/following::textarea[1]");
      // The toolbar's Rescan button is back when the save's rescan is over.
      const idle = () => page.getByRole("button", { name: "Rescan", exact: true }).waitFor();
      const save = async () => {
        await page.getByRole("button", { name: /Save to card \(\d+\)/ }).click();
        await page.getByRole("button", { name: /Saved/ }).first().waitFor();
        await idle();
      };
      // For what the page should come to show: a miss is a failed check, not the end of the run.
      const eventually = async (fn) => {
        for (const end = Date.now() + 5000; Date.now() < end; await page.waitForTimeout(50)) {
          if (await fn().catch(() => false)) return true;
        }
        return false;
      };
      const boxShows = (b, want) => eventually(async () => (await b.inputValue()) === want);
      // These fields aren't part of the fingerprint, which stays the same.
      await page.getByRole("tab", { name: /^Fields/ }).click();
      await box("Personality").fill("Loud.");
      await save();
      t.eq((await file()).data.personality, "Loud.", "the personality went into the file");
      t.ok(await boxShows(box("Personality"), "Loud."), "and the Fields tab shows it, not the text from before the save");
      // Building on what's shown must not undo the last save.
      await page.getByRole("tab", { name: /^Greetings/ }).click();
      const greeting = (n) => page.locator("xpath=//label[starts-with(normalize-space(), 'Alternate greetings')]/following::textarea[" + n + "]");
      await greeting(1).fill("One, changed.");
      await save();
      t.ok(await boxShows(greeting(1), "One, changed."), "a saved greeting shows");
      await greeting(2).fill("Two, changed.");
      await save();
      t.eq((await file()).data.alternate_greetings, ["One, changed.", "Two, changed."], "and the next save keeps it");

      // Gates hold a write or a folder listing until the test lets go.
      await page.evaluate(() => {
        const W = FileSystemWritableFileStream.prototype, D = FileSystemDirectoryHandle.prototype, H = FileSystemFileHandle.prototype;
        window.__real = { close: W.close, values: D.values, getFile: H.getFile };
        W.close = async function () { if (window.__writeGate) { window.__atGate = true; await window.__writeGate; } return window.__real.close.call(this); };
        D.values = function () { const self = this, gate = this.name === "Cards" ? window.__listGate : null;
          return (async function* () { if (gate) { window.__atList = true; await gate; } yield* window.__real.values.call(self); })(); };
        H.getFile = async function () { if (window.__readGate) await window.__readGate; return window.__real.getFile.call(this); };
        window.__gate = (name) => new Promise((go) => { window["__open" + name] = () => { window["__" + name + "Gate"] = null; go(); }; });
        window.__hold = (name) => { window["__" + name + "Gate"] = window.__gate(name); };
      });
      // Changed while the save is being written.
      const favourite = page.getByRole("button", { name: /Favourite/ }).first();
      await page.getByRole("tab", { name: /^Fields/ }).click();
      await box("Personality").fill("Louder.");
      await page.evaluate(() => { window.__atGate = false; window.__hold("write"); });
      await page.getByRole("button", { name: /Save to card \(1\)/ }).click();
      await page.waitForFunction(() => window.__atGate);
      await favourite.click();
      await box("Scenario").fill("Typed during the save.");
      await page.evaluate(() => window.__openwrite());
      await toast(/Saved into Nell Editor/);
      await idle();
      t.ok(/★/.test(await favourite.innerText()), "a favourite set during a save is kept");
      t.eq(await box("Scenario").inputValue(), "Typed during the save.", "and so is a field typed during it");
      t.eq((await file()).data.personality, "Louder.", "while what was saved went into the file");
      await box("Scenario").fill("");
      t.ok(await eventually(() => page.getByRole("button", { name: /Saved/ }).first().isVisible()), "and clearing that field again leaves nothing to save");
      // A save that changes the fingerprint, with its rescan still to come (a big folder takes a while).
      await box("Description").fill("Edits again.");
      await page.evaluate(() => { window.__atList = false; window.__hold("list"); });
      await page.getByRole("button", { name: /Save to card \(1\)/ }).click();
      await page.waitForFunction(() => window.__atList);
      // Long enough for a page that loses the edit to have lost it.
      t.ok(await eventually(() => page.getByRole("button", { name: /Saved/ }).first().isVisible()), "the save is done, with the rescan still to come");
      t.ok(await boxShows(box("Description"), "Edits again."), "before the rescan, the saved text is what shows");
      t.ok(/★/.test(await favourite.innerText()), "the favourite is still there");
      await page.getByRole("tab", { name: /^Tags/ }).click();
      await box("Private notes").fill("Written before the rescan.");
      await page.evaluate(() => window.__openlist());
      await idle();
      t.eq(await box("Private notes").inputValue(), "Written before the rescan.", "a note written before the rescan is still there after it");

      // The lorebook: order and position.
      await page.getByRole("tab", { name: /^Lorebook/ }).click();
      const order = page.locator(".lore-order").first();
      await order.click({ clickCount: 3 });
      await page.keyboard.type("-5");
      t.eq(await order.inputValue(), "-5", "a negative order can be typed");
      await order.click({ clickCount: 3 });
      await page.keyboard.press("Backspace");
      await page.keyboard.type("25");
      t.eq(await order.inputValue(), "25", "and an order typed into an emptied box has no zero in front");
      await page.getByPlaceholder("e.g. before_char").fill("");
      await save();
      const entry = (await file()).raw.data.character_book.entries[0];
      t.eq([entry.insertion_order, "position" in entry], [25, false], "the order is saved, and an emptied position is gone from the file", entry);
      t.ok(await boxShows(page.getByPlaceholder("e.g. before_char"), ""), "and stays empty in the box");
      await page.getByText("+ add entry").click();
      t.ok(/^Lorebook\s*2$/.test((await page.getByRole("tab", { name: /^Lorebook/ }).innerText()).trim()), "the tab counts an entry just added");
      await page.getByRole("button", { name: "Revert lorebook" }).click();

      // A card with no lorebook: one started and emptied again leaves nothing to save.
      await tile("Cora Gardener").click();
      await page.getByRole("tab", { name: /^Lorebook/ }).click();
      await page.getByText("+ Start a lorebook").click();
      await page.locator(".lore-entry").first().getByText("remove").click();
      t.ok(await page.getByText("No embedded lorebook").isVisible(), "a lorebook started and emptied again is no lorebook");
      t.ok(await page.getByRole("button", { name: /Saved/ }).first().isVisible(), "and leaves nothing to save");

      // The picture viewer keeps keys from the card behind it, with one picture too.
      await page.locator(".inspector-picture").click();
      await page.locator(".picture-viewer").waitFor();
      const coraFav = await favourite.innerText();
      await page.keyboard.press("f");
      await page.waitForTimeout(200);
      t.eq(await favourite.innerText(), coraFav, "f in the viewer doesn't favourite the card behind it");
      await page.keyboard.press("ArrowLeft");
      await page.waitForTimeout(200);
      t.ok(await page.locator(".picture-viewer").isVisible(), "an arrow key with one picture leaves the viewer up, on this card");
      await page.keyboard.press("Escape");
      await page.locator(".picture-viewer").waitFor({ state: "detached" });
      t.ok(await page.getByText(/^Tags & Notes/).isVisible(), "Escape closes the viewer, not the inspector");

      // A picture still being read doesn't open over the next card.
      await page.evaluate(() => window.__hold("read"));
      await page.locator(".inspector-picture").click();
      await tile("Ada Clockmaker").click();
      await page.evaluate(() => window.__openread());
      await page.waitForTimeout(500);
      t.eq(await page.locator(".picture-viewer").count(), 0, "moving to another card drops the picture being read");

      // Only says copied when it was.
      await page.evaluate(() => {
        window.__realExec = document.execCommand;
        navigator.clipboard.writeText = () => Promise.reject(new Error("refused"));
        document.execCommand = () => false;
      });
      await page.getByRole("button", { name: "Copy path" }).click();
      t.ok(await eventually(() => page.getByText(/Couldn't copy the path/).first().isVisible()), "a refused copy says so");
      t.eq(await page.getByText("Path copied").count(), 0, "and doesn't say it was copied");
      await page.evaluate(() => {
        navigator.clipboard.writeText = () => Promise.resolve();
        document.execCommand = window.__realExec;
        const W = FileSystemWritableFileStream.prototype, D = FileSystemDirectoryHandle.prototype, H = FileSystemFileHandle.prototype;
        W.close = window.__real.close; D.values = window.__real.values; H.getFile = window.__real.getFile;
      });
      await page.getByRole("button", { name: "Copy path" }).click();
      await toast(/Path copied/);

      // Tidy up for the steps after this one.
      await page.evaluate(async () => {
        const c = await (await navigator.storage.getDirectory()).getDirectoryHandle("Cards");
        await c.removeEntry("Nell Editor.png");
      });
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await page.waitForFunction(() => !Array.from(document.querySelectorAll(".cardTile")).some((e) => /Nell Editor/.test(e.textContent)));
    });

    await step("a folder can't be rescanned while a scan runs, so Stop reaches the one scan", async () => {
      // Each file read waits until it's let go, so the scan stays running. The
      // reads waiting at once are the scans running at once.
      await page.evaluate(() => {
        const H = FileSystemFileHandle.prototype;
        window.__heldGetFile = H.getFile;
        window.__held = [];
        H.getFile = function () {
          const me = this, args = arguments;
          return new Promise((res) => window.__held.push(() => res(window.__heldGetFile.apply(me, args))));
        };
      });
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await page.getByRole("button", { name: "Stop", exact: true }).waitFor();
      await page.waitForFunction(() => window.__held.length === 1);
      await page.locator(".folder-tree, body").first().getByText("Cards", { exact: true }).first().click({ button: "right" });
      await page.getByText("Rescan this folder").first().click();
      await page.waitForTimeout(400);
      t.eq(await page.evaluate(() => window.__held.length), 1, "\"Rescan this folder\" starts no second scan while one runs");
      await page.keyboard.press("Escape");
      await page.evaluate(() => {
        FileSystemFileHandle.prototype.getFile = window.__heldGetFile;
        for (const go of window.__held.splice(0)) go();
      });
      await page.getByRole("button", { name: "Rescan", exact: true }).waitFor();
    });

    await step("a card in a Reference folder can't be saved to its file", async () => {
      const setRole = async (role) => {
        await page.locator(".folder-tree, body").first().getByText("Cards", { exact: true }).first().click({ button: "right" });
        await page.getByText(/^Role: /).hover();
        await page.getByText(role, { exact: true }).last().click();
      };
      await setRole("Reference");
      await tile("Cora Gardener").click();
      await page.getByText("Fields", { exact: true }).click();
      const desc = page.locator("xpath=//label[normalize-space()='Description']/following::textarea[1]");
      await desc.fill("Grows roses and thorns.");
      const save = page.locator("button", { hasText: "Save to card (1)" }).first();
      await save.waitFor();
      t.ok(await save.isDisabled(), "Save to card is off");
      t.ok(/Reference folder, which is never written to/.test(await save.getAttribute("title")), "and says why", await save.getAttribute("title"));
      await desc.fill("Grows roses.");
      await setRole("Library");
      t.ok(true, "the folder is a Library again");
    });

    await step("an animated card is marked, filtered, and plays only while you point at it", async () => {
      // A two-frame APNG (red, then blue) made into a card the way Save to card does.
      const zlib = require("zlib");
      const be = (n) => { const x = Buffer.alloc(4); x.writeUInt32BE(n); return x; };
      const chunk = (type, data) => Buffer.from(V.makeChunk(type, new Uint8Array(data)));
      const pix = (r, g, bl) => zlib.deflateSync(Buffer.concat([0, 1].map(() => Buffer.from([0].concat(Array(2).fill([r, g, bl, 255]).flat())))));
      const fctl = (seq) => Buffer.concat([be(seq), be(2), be(2), be(0), be(0), Buffer.from([0, 50, 0, 100, 0, 0])]);
      const apng = Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk("IHDR", Buffer.concat([be(2), be(2), Buffer.from([8, 6, 0, 0, 0])])),
        chunk("acTL", Buffer.concat([be(2), be(0)])), chunk("fcTL", fctl(0)), chunk("IDAT", pix(200, 40, 40)),
        chunk("fcTL", fctl(1)), chunk("fdAT", Buffer.concat([be(2), pix(40, 40, 200)])), chunk("IEND", Buffer.alloc(0)),
      ]);
      const v3 = V.newCardPayload({ name: "Animated Ada", description: "Moves." });
      await writeFiles(page, "Cards", [["Animated Ada.png", Buffer.from(V.writeCardIntoPng(new Uint8Array(apng), v3, V.buildV2Payload(v3)))]]);
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      const anim = tile("Animated Ada");
      await anim.waitFor();
      t.ok(await anim.getByTitle("Animated picture").isVisible(), "its tile has the ▶ badge");
      t.eq(await tile("Ada Clockmaker").getByTitle("Animated picture").count(), 0, "a still card doesn't");
      await page.getByText("Animated", { exact: true }).first().click();
      await page.waitForFunction(() => /\b1 shown\b/.test(document.body.innerText));
      t.ok(true, "the Animated filter shows just that card");
      await page.getByText("Animated", { exact: true }).first().click();
      await page.mouse.move(2, 2);
      t.eq(await page.locator(".card-moving").count(), 0, "nothing plays while nothing is pointed at");
      await anim.hover();
      const moving = anim.locator("img.card-moving");
      await moving.waitFor();
      t.ok(/^blob:/.test(await moving.getAttribute("src")), "pointing at it plays the card's own file");
      await page.mouse.move(2, 2);
      await page.waitForFunction(() => !document.querySelector(".cardTile .card-moving"));
      t.ok(true, "and it stops when you move away");
      // The pointer leaving just as the picture under it is swapped can bring
      // no leave event at all: a move anywhere else still stops it.
      await anim.hover();
      await moving.waitFor();
      await page.evaluate(() => document.body.dispatchEvent(new MouseEvent("mousemove", { bubbles: true })));
      await page.waitForFunction(() => !document.querySelector(".cardTile .card-moving"));
      t.ok(true, "and stops on a move elsewhere even when the leave never came");
      await page.mouse.move(2, 2);
      await anim.click();
      await page.mouse.move(2, 2);
      await page.locator(".card-moving").first().waitFor();
      t.eq(await page.locator(".cardTile .card-moving").count(), 0, "the card panel plays it, the grid doesn't");
      const setMode = async (label) => {
        await page.getByRole("button", { name: "⚙" }).first().click();
        const sel = page.getByLabel("Animated card pictures");
        const was = await sel.inputValue();
        await sel.selectOption({ label });
        await page.getByRole("button", { name: "Close", exact: true }).click();
        return was;
      };
      // Never play: neither the grid nor the card panel.
      t.eq(await setMode("Never play"), "hover", "Settings starts at Play when you point at them");
      await anim.hover();
      await page.waitForTimeout(800);
      t.eq(await page.locator(".card-moving").count(), 0, "with Never play, neither plays");
      // Always play: it plays with nothing pointed at, and still cards stay still.
      await setMode("Always play");
      await page.mouse.move(2, 2);
      await anim.locator("img.card-moving").waitFor();
      t.ok(true, "with Always play, the tile plays without being pointed at");
      t.eq(await page.locator(".cardTile .card-moving").count(), 1, "and only the animated card does");
      await setMode("Play when you point at them");
      await page.waitForFunction(() => !document.querySelector(".cardTile .card-moving"));
      t.ok(true, "back to pointing, it stops");
      await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle("Cards")).removeEntry("Animated Ada.png"));
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await page.waitForFunction(() => !Array.from(document.querySelectorAll(".cardTile")).some((e) => /Animated Ada/.test(e.textContent)));
    });

    await step("a .charx card shows its picture, saves as a .charx and downloads in any format", async () => {
      const JSZip = global.JSZip = require("../lib/jszip.min.js");
      const pic = (rgb) => Buffer.from(V.solidPng(30, 40, rgb));
      const cx = V.newCardPayload({ name: "Charx Cora", description: "Before." });
      cx.data.assets = [{ type: "icon", uri: "embeded://assets/icon/images/main.png", name: "main", ext: "png" },
        { type: "emotion", uri: "embeded://assets/emotion/images/sad.png", name: "sad", ext: "png" }];
      const zip = new JSZip();
      zip.file("card.json", JSON.stringify(cx));
      zip.file("assets/icon/images/main.png", pic([160, 30, 30]));
      zip.file("assets/emotion/images/sad.png", pic([30, 30, 160]));
      zip.file("module.risum", "a front end's own module");
      await writeFiles(page, "Cards", [["Charx Cora.charx", await zip.generateAsync({ type: "nodebuffer" })]]);
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await tile("Charx Cora").locator("img").first().waitFor();
      t.ok(true, "its tile shows the icon packed in it");

      await tile("Charx Cora").click();
      await page.getByText("Fields", { exact: true }).click();
      await page.locator("xpath=//label[normalize-space()='Description']/following::textarea[1]").fill("After.");
      await page.getByRole("button", { name: /Save to card \(1\)/ }).click();
      await page.getByRole("button", { name: /Saved/ }).first().waitFor();
      const saved = await readFile(page, "Cards", "Charx Cora.charx");
      const back = await V.parseCardBytes(saved, "Charx Cora.charx");
      const inside = await JSZip.loadAsync(saved);
      t.ok(back.ok && back.data.description === "After.", "Save to card writes into the .charx", back.data && back.data.description);
      t.ok(Buffer.compare(await inside.file("assets/emotion/images/sad.png").async("nodebuffer"), pic([30, 30, 160])) === 0 && !!inside.file("module.risum"),
        "and its pictures and other files are still in it");

      const download = async (act) => {
        const [dl] = await Promise.all([page.waitForEvent("download"), act()]);
        return { name: dl.suggestedFilename(), bytes: new Uint8Array(fs.readFileSync(await dl.path())) };
      };
      const own = await download(() => page.getByRole("button", { name: "Download copy" }).click());
      t.eq(own.name, "Charx Cora (vault).charx", "Download copy keeps the card's own format");
      const asPng = await download(() => page.getByLabel("Download as").selectOption("png"));
      const png = await V.parseCardBytes(asPng.bytes, asPng.name);
      t.ok(asPng.name === "Charx Cora (vault).png" && png.ok && png.data.description === "After.", "Download as PNG gives a PNG card", asPng.name);
      t.eq((await V.cardPictures(asPng.bytes, asPng.name)).pictures.map((p) => p.name), ["Card picture", "sad"], "with the icon as its picture and the expression inside");
      const asJson = await download(() => page.getByLabel("Download as").selectOption("json"));
      t.ok(asJson.name === "Charx Cora (vault).json" && JSON.parse(Buffer.from(asJson.bytes).toString()).data.description === "After.", "Download as JSON gives the text", asJson.name);
      await toast(/2 pictures or files couldn't come along \(JSON holds no pictures/);
      t.ok(true, "and says the two pictures were left out");

      await page.getByRole("button", { name: "Duplicate" }).click();
      await page.waitForFunction(() => Array.from(document.querySelectorAll(".cardTile")).some((e) => /Charx Cora \(copy\)/.test(e.textContent)));
      t.ok(Object.keys(await listFiles(page, "Cards")).includes("Charx Cora (copy).charx"), "Duplicate makes a .charx too");

      await page.keyboard.press("Escape");
      await page.evaluate(async () => {
        const d = await (await navigator.storage.getDirectory()).getDirectoryHandle("Cards");
        for (const n of ["Charx Cora.charx", "Charx Cora (copy).charx"]) await d.removeEntry(n);
      });
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await page.waitForFunction(() => !Array.from(document.querySelectorAll(".cardTile")).some((e) => /Charx Cora/.test(e.textContent)));
    });

    await step("a card's picture opens full size, and its Gallery shows the pictures it embeds", async () => {
      const pic = (rgb) => V.solidPng(30, 40, rgb);
      const b64 = (x) => Buffer.from(x).toString("base64");
      const v3 = V.newCardPayload({ name: "Gallery Gwen", description: "Has pictures." });
      v3.data.assets = [
        { type: "icon", uri: "ccdefault:", name: "main", ext: "png" },
        { type: "emotion", uri: "__asset:0", name: "happy", ext: "png" },
        { type: "background", uri: "data:image/png;base64," + b64(pic([0, 120, 0])), name: "meadow", ext: "png" },
      ];
      let card = Buffer.from(V.writeCardIntoPng(pic([160, 30, 30]), v3, V.buildV2Payload(v3)));
      const chunk = Buffer.from(V.makeChunk("tEXt", new Uint8Array(Buffer.concat([Buffer.from("chara-ext-asset_:0"), Buffer.from([0]), Buffer.from(b64(pic([30, 30, 160])))]))));
      card = Buffer.concat([card.subarray(0, card.length - 12), chunk, card.subarray(card.length - 12)]);
      await writeFiles(page, "Cards", [["Gallery Gwen.png", card]]);
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await tile("Gallery Gwen").click();

      const viewer = page.locator(".picture-viewer");
      const caption = viewer.locator(".picture-caption");
      await page.locator(".inspector-picture").click();
      await viewer.waitFor();
      await page.waitForFunction(() => /30 × 40/.test((document.querySelector(".picture-caption") || {}).textContent || ""));
      t.ok(/^Card picture · 30 × 40 · 1 of 3$/.test((await caption.innerText()).trim()), "clicking the card's picture opens it full size, at its real size", await caption.innerText());
      await page.keyboard.press("ArrowRight");
      await page.waitForFunction(() => /happy/.test(document.querySelector(".picture-caption").textContent));
      t.ok(/^happy · emotion/.test((await caption.innerText()).trim()), "→ steps to the next picture the card holds", await caption.innerText());
      await page.keyboard.press("Escape");
      await viewer.waitFor({ state: "detached" });
      t.ok(await page.locator(".inspector-picture").isVisible(), "Escape closes the picture, and the card stays open");

      await page.getByRole("tab", { name: /^Gallery/ }).click();
      const items = page.locator(".card-gallery .gallery-item");
      await items.first().waitFor();
      t.eq(await items.count(), 3, "the Gallery tab shows the card's own picture and the two it embeds");
      await items.nth(2).click();
      await viewer.waitFor();
      t.ok(/^meadow · background/.test((await caption.innerText()).trim()), "clicking one opens that one", await caption.innerText());
      await viewer.click({ position: { x: 5, y: 5 } });
      await viewer.waitFor({ state: "detached" });
      t.ok(true, "a click outside the picture closes it");

      // With Never play, pictures are drawn still.
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByLabel("Animated card pictures").selectOption({ label: "Never play" });
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await items.first().click();
      await viewer.locator("canvas").waitFor();
      t.eq(await viewer.locator("img").count(), 0, "with Never play the full-size picture is a still");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByLabel("Animated card pictures").selectOption({ label: "Play when you point at them" });
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle("Cards")).removeEntry("Gallery Gwen.png"));
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await page.waitForFunction(() => !Array.from(document.querySelectorAll(".cardTile")).some((e) => /Gallery Gwen/.test(e.textContent)));
    });

    await step("Shift-click selects the cards between, in the order shown now", async () => {
      const sort = page.locator("select").filter({ has: page.locator("option[value='nameDesc']") }).first();
      const was = await sort.inputValue();
      await sort.selectOption("name");
      await tile("Ada Clockmaker").click();
      await page.keyboard.press("Escape");
      // Z–A puts Cora first. The range starts at Ada wherever Ada is now, not
      // at the place Ada had before the re-sort (Cora's place now).
      await sort.selectOption("nameDesc");
      await tile("Bram Lighthouse").click({ modifiers: ["Shift"] });
      await page.getByText(/\b\d+ selected\b/).first().waitFor();
      const n = Number(((await page.locator("body").innerText()).match(/(\d+) selected/) || [])[1]);
      t.eq(n, 2, "Ada to Bram is 2 cards, Cora isn't one of them");
      await page.getByRole("button", { name: "clear", exact: true }).click();
      await sort.selectOption(was);
    });

    await step("taking a merged tag off a selection takes off every spelling of it", async () => {
      const managerRow = (k) => page.locator(".tagRow", { has: page.getByRole("button", { name: "pin" }) }).filter({ hasText: k }).first();
      await page.getByRole("button", { name: "Tags", exact: true }).click();
      await managerRow("sea").getByRole("button", { name: "merge…" }).click();
      await managerRow("victorian").getByRole("button", { name: "← merge here" }).click();
      await page.getByText("sea → victorian").waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await tile("Ada Clockmaker").click();
      await tile("Bram Lighthouse").click({ modifiers: [SELECT_KEY] });
      await page.getByText("2 selected").waitFor();
      await page.getByRole("button", { name: "Tag…", exact: true }).click();
      const remove = page.getByPlaceholder("add tag, Enter to commit").nth(1);
      await remove.fill("Victorian");
      await remove.press("Enter");
      await page.getByRole("button", { name: /^Apply to 2/ }).click();
      await toast(/Tagged 2 cards/);
      const listed = (await page.locator("body").innerText()).split("\n").filter((l) => /^(victorian|sea)$/i.test(l.trim()));
      t.eq(listed, [], "neither Ada's \"victorian\" nor Bram's \"sea\" (merged into it) is left in the tag list");
      // Put the tag settings back for the steps after this one.
      await page.getByRole("button", { name: "Tags", exact: true }).click();
      await page.getByText("sea → victorian").locator("span").click();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await page.getByRole("button", { name: "clear", exact: true }).click();
    });

    await step("moving to trash hides the card, and Show trash brings it back", async () => {
      await tile("Cora Gardener").click({ button: "right" });
      await page.getByText("Move to trash", { exact: true }).click();
      await page.waitForFunction(() => /\b2 shown\b/.test(document.body.innerText));
      t.ok(!(await tile("Cora Gardener").count()), "Cora Gardener leaves the grid");
      const files = Object.keys(await listFiles(page, "Cards"));
      t.ok(files.some((f) => /trash/i.test(f) && /Cora Gardener\.png$/.test(f)) && files.indexOf("Cora Gardener.png") < 0,
        "the file moved into the trash folder; nothing was deleted", files);
      await page.getByText("Show trash", { exact: true }).click();
      await tile("Cora Gardener").waitFor();
      t.ok(true, "Show trash shows it");
      await page.getByText("Show trash", { exact: true }).click();
    });

    await step("trashing cards from a Reference folder and a Library one moves the Library card, and writes nothing into the Reference folder", async () => {
      await writeFiles(page, "Refshelf", [["Gil Reader.png", cardPng({ name: "Gil Reader", description: "Reads the old books." }, [120, 120, 40])]]);
      await writeFiles(page, "Loose", [["Hal Tinker.png", cardPng({ name: "Hal Tinker", description: "Mends kettles." }, [40, 120, 120])]]);
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      for (const name of ["Refshelf", "Loose"]) {
        await page.evaluate((n) => { window.__pickFolder = n; }, name);
        await page.getByRole("button", { name: "+ Add folder" }).click();
        // Its notice may already have made way for "Scan complete": its row in the list is what stays.
        await page.getByText(name, { exact: true }).first().waitFor();
      }
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await tile("Gil Reader").waitFor();
      await tile("Hal Tinker").waitFor();
      await page.locator(".folder-tree, body").first().getByText("Refshelf", { exact: true }).first().click({ button: "right" });
      await page.getByText(/^Role: /).hover();
      await page.getByText("Reference", { exact: true }).last().click();
      // Gil (Reference, so it stays) is picked first: the trash isn't looked for in its folder.
      await tile("Gil Reader").click();
      await tile("Hal Tinker").click({ modifiers: [SELECT_KEY] });
      await page.getByTitle("Relocate to your trash folder").click();
      await toast(/^1 sent to Loose\/_vault trash\. 1 card\(s\) live in a read-only folder/);
      t.ok(true, "the notice says the one went to the trash, and the other can't be moved");
      await page.waitForFunction(() => !Array.from(document.querySelectorAll(".cardTile")).some((e) => /Hal Tinker/.test(e.textContent)));
      const ref = Object.keys(await listFiles(page, "Refshelf"));
      t.eq(ref, ["Gil Reader.png"], "the Reference folder is as it was: no trash folder made in it", ref);
      const elsewhere = Object.keys(await listFiles(page, "Cards")).concat(Object.keys(await listFiles(page, "Loose")));
      t.ok(elsewhere.some((f) => /^_vault trash\/Hal Tinker\.png$/.test(f)) && elsewhere.indexOf("Hal Tinker.png") < 0,
        "the Library card went to a trash folder outside it", elsewhere);
      t.ok(await tile("Gil Reader").isVisible(), "the Reference card stays where it is");
      // The steps below count the cards: these two folders leave the vault again.
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      for (const name of ["Refshelf", "Loose"]) {
        const forget = page.getByRole("button", { name: "forget" });
        // Its own row: the innermost box holding both its name and a forget button.
        await page.locator("div").filter({ has: page.getByText(name, { exact: true }) }).filter({ has: forget }).last().getByRole("button", { name: "forget" }).click();
      }
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await page.waitForFunction(() => !Array.from(document.querySelectorAll(".cardTile")).some((e) => /Gil Reader/.test(e.textContent)));
    });

    await step("a card is sent to a folder destination", async () => {
      await page.evaluate(() => { window.__pickFolder = "Frontend"; });
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      await page.getByRole("button", { name: "+ Add folder" }).click();
      await page.getByText("Frontend", { exact: true }).first().waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await page.getByText("Frontend", { exact: true }).first().click({ button: "right" });
      await page.getByText("Send cards here (add as a destination)").click();
      // With one destination the card menu has a single item; with several, a Send to… submenu.
      await tile("Bram Lighthouse").click({ button: "right" });
      await page.getByText("Send to front end", { exact: true }).click();
      await toast(/sent to Frontend/i);
      const sent = Object.keys(await listFiles(page, "Frontend"));
      t.ok(sent.some((f) => /Bram Lighthouse/.test(f)), "Bram Lighthouse arrived in the front end's folder", sent);
    });

    await step("only the newest backups of a card are kept", async () => {
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByLabel("Backups kept per card").selectOption("3");
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await tile("Ada Clockmaker").click();
      await page.getByText("Fields", { exact: true }).click();
      const desc = page.locator("xpath=//label[normalize-space()='Description']/following::textarea[1]");
      for (const n of [2, 3, 4]) {
        await desc.fill("A clockmaker who repairs time itself, take " + n + ".");
        await page.getByRole("button", { name: /Save to card \(\d+\)/ }).click();
        await page.getByRole("button", { name: /Saved/ }).first().waitFor();
        await page.waitForTimeout(300);
      }
      const backups = Object.keys(await listFiles(page, "Cards")).filter((f) => /^_vault backups\/Ada Clockmaker /.test(f));
      t.eq(backups.length, 3, "after 4 saves, 3 backups of Ada Clockmaker remain", backups);
      const parsed = await V.parseCardBytes(await readFile(page, "Cards", "Ada Clockmaker.png"), "Ada Clockmaker.png");
      t.eq(parsed.data.description, "A clockmaker who repairs time itself, take 4.", "and the card itself has the last save");
      // Back to the first description, which the reload step checks for.
      await desc.fill("A clockmaker who repairs time itself.");
      await page.getByRole("button", { name: /Save to card \(\d+\)/ }).click();
      await page.getByRole("button", { name: /Saved/ }).first().waitFor();
    });

    await step("another file is put in a card's place, and the card stays the same card", async () => {
      await tile("Ada Clockmaker").click();
      const before = Buffer.from(await readFile(page, "Cards", "Ada Clockmaker.png"));
      const was = await V.parseCardBytes(before, "Ada Clockmaker.png");
      const backups = async () => Object.keys(await listFiles(page, "Cards")).filter((f) => /^_vault backups\/Ada Clockmaker /.test(f)).length;
      const backupsBefore = await backups();
      const newer = cardPng({ name: "Ada Clockmaker", description: "Edited in the front end.", first_mes: was.data.first_mes }, [10, 120, 200]);
      const choose = (buffer, name) => page.locator(".card-replace input[type=file]").setInputFiles({ name, mimeType: "image/png", buffer });

      await page.getByText("History", { exact: true }).click();
      await choose(newer, "Ada Clockmaker (from the front end).png");
      await page.getByRole("button", { name: "Replace the card's file" }).waitFor();
      const panel = await page.locator(".card-replace").innerText();
      t.ok(/goes in as it is, picture and all/.test(panel) && /Edited in the front end\./.test(panel) && /repairs time itself/.test(panel),
        "choosing a file shows what would change", panel.slice(0, 300));
      t.ok(Buffer.from(await readFile(page, "Cards", "Ada Clockmaker.png")).equals(before), "and nothing is written until you say so");

      await page.getByRole("button", { name: "Replace the card's file" }).click();
      await toast(/^Replaced Ada Clockmaker\.png with Ada Clockmaker \(from the front end\)\.png/);
      t.ok(Buffer.from(await readFile(page, "Cards", "Ada Clockmaker.png")).equals(newer), "the new file is the card's file now, under the card's own name");
      const files = Object.keys(await listFiles(page, "Cards"));
      t.ok(!files.some((f) => /from the front end/.test(f)) && (await backups()) === backupsBefore + 1, "nothing is added beside it, and the file as it was joins the card's backups", files);
      await page.waitForTimeout(1500);
      t.eq(await page.locator(".cardTile").filter({ hasText: "Ada Clockmaker" }).count(), 1, "it's still the one card, not a second one beside it");
      await page.getByText("Fields", { exact: true }).click();
      t.eq(await page.locator("xpath=//label[normalize-space()='Description']/following::textarea[1]").inputValue(), "Edited in the front end.", "and the card shows its new text");

      // Put the card back as it was, the same way, for the steps after this one.
      await page.getByText("History", { exact: true }).click();
      await choose(before, "Ada Clockmaker.png");
      await page.getByRole("button", { name: "Replace the card's file" }).click();
      await toast(/^Replaced Ada Clockmaker\.png with Ada Clockmaker\.png/);
      await page.waitForTimeout(1500);
      t.ok(Buffer.from(await readFile(page, "Cards", "Ada Clockmaker.png")).equals(before), "replacing it again with the old file puts it back exactly");
    });

    await step("Back up now writes another vault-data backup", async () => {
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByRole("button", { name: "Back up now" }).click();
      await toast(/Vault data backed up to Cards\/_vault data/);
      await page.waitForTimeout(1100);
      const files = Object.keys(await listFiles(page, "Cards")).filter((f) => /^_vault data\//.test(f));
      t.ok(files.length >= 1, "a backup is there", files);
      t.ok(await page.getByText(/^Last backup /).isVisible(), "and Settings says when the last one was made");
      // The same message again, before the first has gone: the first one's
      // timer (4.2 s) must not take the second down with it.
      await page.waitForTimeout(1900);
      await page.getByRole("button", { name: "Back up now" }).click();
      await page.waitForTimeout(2500);
      t.ok(await page.getByText(/Vault data backed up to Cards\/_vault data/).first().isVisible(),
        "Back up now again a moment later says so too, for its own full time");
      await page.getByRole("button", { name: "Close", exact: true }).click();
    });

    await step("sending always says what happened", async () => {
      // "File cards away after sending" on, but no folder chosen for it.
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByText("File cards away after sending them").click();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      // The Bram in Cards, not the copy already in Frontend (which stays where it is).
      await page.getByText("Cards", { exact: true }).first().click();
      await page.waitForFunction(() => /\b2 shown\b/.test(document.body.innerText));
      await tile("Bram Lighthouse").click({ button: "right" });
      await page.getByText("Send to front end", { exact: true }).click();
      await toast(/not filed away: no folder is chosen/);
      t.ok(true, "with filing on but no folder, the send says it didn't file the card away");
      await page.getByText("Cards", { exact: true }).first().click();
      await page.waitForFunction(() => /\b3 shown\b/.test(document.body.innerText));
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByText("File cards away after sending them").click();
      await page.getByRole("button", { name: "Close", exact: true }).click();

      // A card that leaves the vault (renamed on disk, then rescanned) leaves the selection too.
      await tile("Ada Clockmaker").click();
      await tile("Bram Lighthouse").click({ modifiers: [SELECT_KEY] });
      await page.getByText("2 selected").waitFor();
      await writeFiles(page, "Cards", [["Bram Renamed.png", Buffer.from(await readFile(page, "Cards", "Bram Lighthouse.png"))]]);
      await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle("Cards")).removeEntry("Bram Lighthouse.png"));
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await page.waitForFunction(() => !/\b2 selected\b/.test(document.body.innerText), null, { timeout: 15000 });
      t.ok(true, "the renamed card drops out of the selection, so Send can't act on it");
    });

    await step("a card already in the front end's folder stays there when sends are filed away", async () => {
      await writeFiles(page, "Frontend", [["Dina Diver.png", cardPng({ name: "Dina Diver", description: "Dives for pearls.", tags: [] }, [30, 60, 150])]]);
      await page.getByRole("button", { name: "Rescan", exact: true }).click();
      await tile("Dina Diver").waitFor({ timeout: 15000 });
      // Filing on, into Cards' top level.
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByText("File cards away after sending them").click();
      const pick = page.locator("select").filter({ has: page.locator("option", { hasText: "Pick a folder…" }) }).last();
      await pick.selectOption(await pick.evaluate((s) => Array.from(s.options).filter((o) => o.parentElement.label === "Cards" && o.textContent === "(top level)")[0].value));
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await tile("Dina Diver").click({ button: "right" });
      await page.getByText("Send to front end", { exact: true }).click();
      await toast(/already there/);
      await page.waitForTimeout(500);
      t.ok(Object.keys(await listFiles(page, "Frontend")).indexOf("Dina Diver.png") >= 0, "Dina Diver is still in the front end's folder");
      t.ok(!Object.keys(await listFiles(page, "Cards")).some((f) => /Dina Diver/.test(f)), "and wasn't filed away out of it");
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByText("File cards away after sending them").click();
      await page.getByRole("button", { name: "Close", exact: true }).click();
    });

    await step("Settings and the AI panel open without errors", async () => {
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByText("Destinations — where", { exact: false }).first().waitFor();
      t.ok(await page.getByText(/RP Card Vault v\d+\.\d+\.\d+/).first().isVisible(), "Settings shows the version");
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await page.getByRole("button", { name: "✦ AI" }).click();
      await page.getByText(/API key|Endpoint|Base URL/i).first().waitFor();
      t.ok(true, "the AI panel opens with no key set");
      t.eq(problems.length, 0, "no errors so far", problems);
      await page.getByRole("button", { name: "Close", exact: true }).click();
    });

    await step("Settings' switches work from the keyboard, and its controls have names", async () => {
      // A switch was a clickable box that Tab never reached, so a keyboard
      // couldn't change any of them; sliders and some lists had no name to read out.
      t.eq(await page.getByRole("slider", { name: "Tile size" }).count(), 1, "the toolbar's tile size slider is named");
      t.eq(await page.getByRole("combobox", { name: "Sort", exact: true }).count(), 1, "so is the sidebar's sort list");
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByText("Destinations — where", { exact: false }).first().waitFor();
      for (const n of ["Default filing", "Trash folder"]) t.eq(await page.getByRole("combobox", { name: n, exact: true }).count(), 1, n + " is named");
      t.eq(await page.getByRole("slider", { name: "Tile size" }).count(), 2, "and Settings' own tile size slider");
      const sw = page.getByRole("switch", { name: "Normalize tag case and separators" });
      t.eq(await sw.count(), 1, "Normalize tag case is a switch");
      const before = await sw.getAttribute("aria-checked");
      t.ok(before === "true" || before === "false", "that says whether it's on", before);
      // Reached with Tab, like any control: from the theme list, the next stops lead to it.
      await page.getByRole("combobox", { name: "Theme" }).focus();
      let reached = false;
      for (let i = 0; i < 12 && !reached; i++) {
        await page.keyboard.press("Tab");
        reached = await sw.evaluate((el) => el === document.activeElement);
      }
      t.ok(reached, "Tab reaches it");
      await page.keyboard.press("Space");
      const state = (v) => page.locator("[role=switch][aria-checked='" + v + "']").filter({ hasText: "Normalize tag case and separators" });
      await state(before === "true" ? "false" : "true").waitFor();
      t.eq(await sw.getAttribute("aria-checked"), before === "true" ? "false" : "true", "Space turns it over");
      await page.keyboard.press("Enter");
      await state(before).waitFor();
      t.eq(await sw.getAttribute("aria-checked"), before, "and Enter turns it back");
      t.ok(await sw.evaluate((el) => el === document.activeElement), "keeping the focus where it was");
      await page.getByRole("button", { name: "Close", exact: true }).click();
    });

    await step("the problem log in Settings collects problems, scrubbed", async () => {
      await page.evaluate(() => {
        setTimeout(() => { throw new Error("test failure for Ada Clockmaker at C:\\Users\\Jeb\\x with sk-abcdefgh12345678"); });
      });
      await page.getByRole("button", { name: "⚙" }).first().click();
      const log = page.locator(".problem-log-text");
      await log.waitFor();
      await page.waitForFunction(() => /test failure/.test(document.querySelector(".problem-log-text").innerText));
      let text = await log.innerText();
      t.ok(/^RP Card Vault problem log/.test(text) && /Vault \d+\.\d+\.\d+ · server \d+\.\d+\.\d+/.test(text), "it starts with the versions");
      t.ok(/error  Page: test failure for \[card\] at C:\\Users\\\[you\]\\x with \[key\]/.test(text),
        "a page error is logged with the card name, user name and key taken out");
      t.ok(!/Ada Clockmaker|Jeb|sk-abc/.test(text), "none of them is left anywhere");
      await page.getByText("Show card and folder names").click();
      text = await log.innerText();
      t.ok(/test failure for Ada Clockmaker/.test(text) && !/Jeb|sk-abc/.test(text), "Show card and folder names shows names, never the rest");
      await page.getByText("Show card and folder names").click();
      await page.getByRole("button", { name: "Clear", exact: true }).click();
      t.ok(/no problems logged/.test(await log.innerText()), "Clear empties it");
      await page.getByRole("button", { name: "Close", exact: true }).click();
      // The error thrown above was on purpose; anything else still counts.
      problems.splice(0, problems.length, ...problems.filter((p) => !/test failure for/.test(p)));
    });

    await step("a flag of your own is made in Settings and put on a card", async () => {
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByRole("button", { name: "+ Add a flag" }).click();
      const row = page.locator(".custom-flag-row").last();
      await row.getByLabel("Icon").fill("🎨");
      await row.getByLabel("Flag name").fill("Needs art");
      await row.getByLabel("Colour").selectOption("pink");
      await row.getByLabel("Note question").fill("What's missing?");
      await row.getByLabel("For the agent").fill("The card has no picture of its own, or only a placeholder.");
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await tile("Bram Lighthouse").click({ button: "right" });
      await page.getByText(/^Flag this card/).hover();
      await page.getByText("Needs art", { exact: true }).last().click();
      const reason = page.getByPlaceholder("What's missing?");
      await reason.waitFor();
      t.ok(true, "the flag dialog asks your flag's own question");
      // Menu items act on mousedown; the click mustn't take focus away from the reason box.
      t.ok(await reason.evaluate((el) => el === document.activeElement), "and the cursor is already in the reason box");
      await page.keyboard.type("Only the default picture.");
      await page.getByRole("button", { name: /Apply “Needs art”/ }).click();
      await page.getByText("Needs art", { exact: false }).first().waitFor();
      const saved = await page.evaluate(async () => {
        const db = await new Promise((res) => { const r = indexedDB.open("rpCardVault"); r.onsuccess = () => res(r.result); });
        const all = await new Promise((res) => { const q = db.transaction("edits").objectStore("edits").getAll(); q.onsuccess = () => res(q.result); });
        return all.map((e) => (e.flags || []).map((f) => f.key + ":" + f.note)).flat();
      });
      // Keys are made when a flag is added and never change, so renaming it is safe.
      t.ok(saved.some((x) => /^u-[a-z0-9-]+:Only the default picture.$/.test(x)), "the card has the flag, with its note", saved);
    });

    await step("an edited creator and version show in search and the card panel before saving, as an edited name does", async () => {
      await tile("Bram Lighthouse").click();
      await page.getByText("Fields", { exact: true }).click();
      const creator = page.getByLabel("Creator", { exact: true }), version = page.getByLabel("Version", { exact: true });
      const was = [await creator.inputValue(), await version.inputValue()];
      await creator.fill("Zed Zebrawright");
      await version.fill("9.9");
      const search = page.getByPlaceholder("Search  /");
      await search.fill("zebrawright");
      let found = false;
      for (let i = 0; i < 20 && !found; i++) { found = (await tile("Bram Lighthouse").count()) > 0; if (!found) await wait(150); }
      t.ok(found, "searching for the new creator finds the card");
      await search.fill("");
      t.ok(await page.getByText("v9.9", { exact: true }).first().isVisible(), "and the card panel shows the new version");
      // Put them back: the steps below expect Bram as he was.
      await tile("Bram Lighthouse").click();
      await page.getByText("Fields", { exact: true }).click();
      await creator.fill(was[0]);
      await version.fill(was[1]);
    });

    await step("the flag dialog links to Your own flags in Settings", async () => {
      await tile("Bram Lighthouse").click({ button: "right" });
      await page.getByText(/^Flag this card/).hover();
      await page.getByText("Needs art", { exact: true }).last().click();
      await page.getByPlaceholder("What's missing?").waitFor();
      await page.getByRole("button", { name: "Make your own flags in Settings" }).click();
      await page.locator(".flag-own-link").waitFor({ state: "detached" });
      const heading = page.locator("#settings-own-flags");
      await heading.waitFor();
      let shown = false;
      for (let i = 0; i < 30 && !shown; i++) {
        shown = await heading.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; });
        if (!shown) await wait(100);
      }
      t.ok(shown, "it closes the flag dialog and opens Settings at Your own flags");
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await heading.waitFor({ state: "detached" });
    });

    await step("a vault archive is exported with a password, and restored into a new folder", async () => {
      await page.evaluate(() => { window.__saveAs = "Out/vault.zip"; });
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByLabel("Archive password", { exact: true }).fill("s3cret");
      await page.getByLabel("Archive password again").fill("s3cret");
      await page.getByRole("button", { name: "Export archive" }).click();
      await toast(/^Archive saved: \d+ files? from \d+ folders?, .*encrypted/);
      const zip = Buffer.from(await readFile(page, "Out", "vault.zip"));
      const read = async (off, len) => new Uint8Array(zip.subarray(off, off + len));
      const entries = await V.readZipDirectory(read, zip.length);
      const names = entries.map((e) => e.name);
      t.ok(names.includes("cards/Cards/Ada Clockmaker.png") && names.includes("vault-data.json") && names.includes("manifest.json"),
        "it holds the cards, the vault data and the manifest", names);
      t.ok(!names.some((n) => /_vault (backups|data)\//.test(n)), "but not the save backups or the vault-data copies (not asked for)");
      t.ok(entries.every((e) => e.name === "README.txt" ? !(e.flags & 1) : e.flags & 1), "everything but the README is encrypted");
      const ada = entries.find((e) => e.name === "cards/Cards/Ada Clockmaker.png");
      t.eq(Buffer.from(await V.readZipEntry(read, zip.length, ada, "s3cret")).toString("hex"),
        Buffer.from(await readFile(page, "Cards", "Ada Clockmaker.png")).toString("hex"), "a card in it is the file on disk, byte for byte");

      await page.getByRole("button", { name: "⚙" }).first().click();
      const pick = () => page.getByLabel("Archive to restore").setInputFiles({ name: "vault.zip", mimeType: "application/zip", buffer: zip });
      await page.getByLabel("Archive password", { exact: true }).fill("wrong");
      await pick();
      await toast(/That password doesn't open this archive/);
      t.ok(true, "a wrong password is caught before anything is written");
      await page.getByLabel("Archive password", { exact: true }).fill("s3cret");
      await pick();
      const picked = page.locator(".archive-picked");
      await picked.waitFor();
      t.ok(/Encrypted/.test(await picked.innerText()), "the right one shows what's inside before restoring", await picked.innerText());
      await page.evaluate(() => { window.__pickFolder = "Restored"; });
      const adas = await page.locator(".cardTile").filter({ hasText: "Ada Clockmaker" }).count();
      await page.getByRole("button", { name: "Choose where to restore…" }).click();
      // One notice once it's all done: a quick scan mustn't swap it for another before you can read it.
      await toast(/^Restored \d+ files? into vault and linked \d+ folders?, and brought back \d+ card records/);
      t.ok(true, "one notice says what was restored and that the vault data is back");
      t.eq(Buffer.from(await readFile(page, "Restored", "vault/Cards/Ada Clockmaker.png")).toString("hex"),
        Buffer.from(await readFile(page, "Cards", "Ada Clockmaker.png")).toString("hex"), "the card is back on disk, in a new folder named after the archive");
      await page.waitForFunction((n) => document.querySelectorAll(".cardTile").length > 0 &&
        Array.from(document.querySelectorAll(".cardTile")).filter((e) => /Ada Clockmaker/.test(e.textContent)).length > n, adas);
      t.ok(true, "the restored folder is linked and scanned (its Ada Clockmaker is in the grid too)");
    });

    // Saved folders are read by key only: their records hold folder handles,
    // and reading one back closes Chromium/Edge 153 (GitHub's Edge).
    const rootKeys = () => page.evaluate(async () => {
      const db = await new Promise((res) => { const r = indexedDB.open("rpCardVault"); r.onsuccess = () => res(r.result); });
      return await new Promise((res) => { const q = db.transaction("roots").objectStore("roots").getAllKeys(); q.onsuccess = () => res(q.result); });
    });
    const cardRecords = () => page.evaluate(async () => {
      const db = await new Promise((res) => { const r = indexedDB.open("rpCardVault"); r.onsuccess = () => res(r.result); });
      return await new Promise((res) => { const q = db.transaction("cards").objectStore("cards").getAll(); q.onsuccess = () => res(q.result.map((c) => ({ rootId: c.rootId, file: c.file }))); });
    });
    // Index records whose folder isn't registered (each shows as a "?" duplicate).
    const orphanCount = async () => {
      const ids = new Set(await rootKeys());
      return (await cardRecords()).filter((c) => !ids.has(c.rootId)).length;
    };

    await step("replacing a folder by the folder above it, mid-scan, leaves nothing behind", async () => {
      const many = [];
      for (let i = 0; i < 300; i++) many.push(["Extra " + i + ".png", cardPng({ name: "Extra " + i, description: "Filler card " + i + "." }, [i % 255, 80, 120])]);
      await writeFiles(page, "Parent/Big", many);
      const before = new Set(await rootKeys());
      // Add the inner folder; its 300 cards start being read...
      await page.evaluate(() => { window.__pickFolder = "Parent/Big"; });
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      await page.getByRole("button", { name: "+ Add folder" }).click();
      await page.getByText(/Added Big/).first().waitFor();
      // ...and straight away the folder above it, which replaces the inner one.
      await page.evaluate(() => { window.__pickFolder = "Parent"; });
      await page.getByRole("button", { name: "+ Add folder" }).click();
      await page.getByText(/Added Parent/).first().waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      // Let both scans run to their end: six seconds on a quick computer, and on a
      // slow one for as long as the outer folder's cards take to reach the index
      // (a scan writes its records when it finishes), then a moment more.
      await page.waitForTimeout(6000);
      for (let i = 0; i < 120 && (await cardRecords()).filter((c) => /^Extra \d+\.png$/.test(c.file)).length < 300; i++) await page.waitForTimeout(500);
      await page.waitForTimeout(1000);
      t.eq(await orphanCount(), 0, "no records are left without a folder (no \"?\" duplicates)");
      const added = (await rootKeys()).filter((k) => !before.has(k));
      t.eq(added.length, 1, "one folder was added in the end, Parent: the inner one's scan didn't write it back", added);
      const extras = (await cardRecords()).filter((c) => /^Extra \d+\.png$/.test(c.file));
      t.ok(extras.length === 300 && extras.every((c) => c.rootId === added[0]), "each of the 300 cards is indexed once, under the folder above", extras.length);
    });

    await step("a card whose file is gone leaves the index, also when it's read again", async () => {
      const extras = async () => (await cardRecords()).filter((c) => /^Extra [01]\.png$/.test(c.file)).map((c) => c.file).sort();
      const gone = async (want) => {
        for (let i = 0; i < 100 && (await extras()).join() !== want.join(); i++) await page.waitForTimeout(200);
        return extras();
      };
      const rescan = async (name) => {
        await page.getByRole("button", { name: "Folders", exact: true }).click();
        await page.getByRole("button", { name }).click();
        await page.getByRole("button", { name: "Close", exact: true }).click();
      };
      const remove = (n) => page.evaluate(async (n) =>
        (await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Parent")).getDirectoryHandle("Big")).removeEntry(n), n);
      t.eq(await extras(), ["Extra 0.png", "Extra 1.png"], "two of the cards are indexed");
      // Extra 1's text isn't cached, so a rescan reads it again; then its file goes.
      await page.evaluate(async () => {
        const db = await new Promise((res) => { const r = indexedDB.open("rpCardVault"); r.onsuccess = () => res(r.result); });
        const keys = await new Promise((res) => { const q = db.transaction("bodies").objectStore("bodies").getAllKeys(); q.onsuccess = () => res(q.result); });
        await new Promise((res) => { const tx = db.transaction("bodies", "readwrite"); tx.objectStore("bodies").delete(keys.find((k) => /:Big\/Extra 1\.png$/.test(k))); tx.oncomplete = res; });
      });
      await remove("Extra 1.png");
      await rescan("Rescan changed");
      t.eq(await gone(["Extra 0.png"]), ["Extra 0.png"], "a card with no cached text is dropped once its file is gone");
      await remove("Extra 0.png");
      await rescan("Full re-parse");
      t.eq(await gone([]), [], "and Full re-parse drops a card whose file is gone, so it doesn't come back after a reload");
    });

    if (!reloadCrashes) await step("ingest doesn't hold on to a folder that's no longer linked", async () => {
      await writeFiles(page, "Ingest/Inbox", [["Fay Ferrier.png", cardPng({ name: "Fay Ferrier", description: "Rows the ferry." }, [150, 90, 30])]]);
      await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle("Ingest")).getDirectoryHandle("Shelf", { create: true }));
      const before = new Set(await rootKeys());
      await page.evaluate(() => { window.__pickFolder = "Ingest"; });
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      await page.getByRole("button", { name: "+ Add folder" }).click();
      await page.getByText(/Added Ingest/).first().waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      const id = (await rootKeys()).find((k) => !before.has(k));
      // Its scan has stored the card and the folder list once Fay is indexed
      // and Ingest (off while a scan runs) can be pressed again. An earlier
      // "Scan complete" notice may still be up, so it can't be waited for.
      const ingestBtn = page.getByRole("button", { name: "Ingest", exact: true });
      for (let i = 0; i < 150; i++) {
        if ((await cardRecords()).some((c) => c.rootId === id && c.file === "Fay Ferrier.png") && await ingestBtn.isEnabled()) break;
        await page.waitForTimeout(200);
      }
      // Last ingest went into a folder since removed (or added again, under a
      // new id); Ingest/Shelf is labelled Library (as is Parent/Big, from above).
      await page.evaluate(async (id) => {
        const db = await new Promise((res) => { const r = indexedDB.open("rpCardVault"); r.onsuccess = () => res(r.result); });
        const get = (k) => new Promise((res) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); });
        const settings = await get("settings"), roles = (await get("folderRoles")) || {};
        await new Promise((res) => {
          const tx = db.transaction("kv", "readwrite");
          tx.objectStore("kv").put(Object.assign({}, settings, { ingestSourceKeys: [id + "::Inbox"], ingestDestKeys: ["gone::Shelf"] }), "settings");
          tx.objectStore("kv").put(Object.assign({}, roles, { [id + "::Shelf"]: "library" }), "folderRoles");
          tx.oncomplete = res;
        });
      }, id);
      await page.reload();
      await page.locator("#root[data-mounted='1']").waitFor({ timeout: 30000 });
      await page.getByText(/\d+ shown/).first().waitFor();
      await ingestBtn.click();
      await page.getByText("1 card in scope").waitFor();
      await page.getByRole("button", { name: "Build plan" }).click();
      await page.getByRole("button", { name: "Copy 1 card" }).click();
      await toast(/Ingest finished — [1-9]\d* copied/);
      t.ok("Shelf/Fay Ferrier.png" in (await listFiles(page, "Ingest")), "the card is copied into the labelled Library folder, not lost to the folder that's gone");
      await page.getByRole("button", { name: "Close", exact: true }).click();
    });

    if (!reloadCrashes) await step("leftover records from before are cleaned up when the vault opens", async () => {
      await page.evaluate(async () => {
        const db = await new Promise((res) => { const r = indexedDB.open("rpCardVault"); r.onsuccess = () => res(r.result); });
        await new Promise((res) => {
          const tx = db.transaction("cards", "readwrite");
          for (const n of ["Ada Clockmaker.png", "Bram Lighthouse.png"]) tx.objectStore("cards").put({ id: "gone:" + n, rootId: "gone", rel: n, dir: "", file: n, name: n.replace(".png", ""), ok: true, fp: "x" + n, tags: [] });
          tx.oncomplete = res;
        });
      });
      t.eq(await orphanCount(), 2, "two records without a folder are planted");
      await page.reload();
      await page.locator("#root[data-mounted='1']").waitFor({ timeout: 30000 });
      await page.getByText(/Cleaned up 2 leftover index entries/).first().waitFor();
      t.ok(true, "the vault says it cleaned them up");
      t.eq(await orphanCount(), 0, "and they're gone from the index");
    });

    if (!reloadCrashes) await step("fixing a folder registered inside another keeps it private from the AI", async () => {
      // A registration of Parent/Big left from before, private and labelled.
      const outerId = (await page.evaluate(async () => {
        const db = await new Promise((res) => { const r = indexedDB.open("rpCardVault"); r.onsuccess = () => res(r.result); });
        const big = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Parent")).getDirectoryHandle("Big");
        const settings = await new Promise((res) => { const q = db.transaction("kv").objectStore("kv").get("settings"); q.onsuccess = () => res(q.result); });
        await new Promise((res) => {
          const tx = db.transaction(["roots", "kv"], "readwrite");
          tx.objectStore("roots").put({ id: "oldbig", name: "Big", role: "archive", handle: big, addedAt: Date.now(), lastScan: 0 });
          tx.objectStore("kv").put(Object.assign({}, settings, { privateFolders: ["oldbig::"] }), "settings");
          tx.oncomplete = res;
        });
      }), (await cardRecords()).find((c) => /^Extra \d+\.png$/.test(c.file)).rootId);
      await page.reload();
      await page.locator("#root[data-mounted='1']").waitFor({ timeout: 30000 });
      await page.getByText(/sits inside/).first().waitFor();
      await page.getByRole("button", { name: "Fix it" }).click();
      await toast(/Dropped the duplicate registration/);
      const kv = await page.evaluate(async () => {
        const db = await new Promise((res) => { const r = indexedDB.open("rpCardVault"); r.onsuccess = () => res(r.result); });
        const get = (k) => new Promise((res) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); });
        return { priv: (await get("settings")).privateFolders, roles: await get("folderRoles") };
      });
      t.ok(kv.priv.indexOf(outerId + "::Big") >= 0, "Parent/Big is still private from the AI", kv.priv);
      t.eq(kv.roles[outerId + "::Big"], "archive", "and keeps its role as a label");
      t.ok(!(await rootKeys()).includes("oldbig"), "the inner registration is gone");
    });

    // This one reloads its own page, which a real Edge 153 answers with its notice.
    if (!reloadCrashes) await step("AI answers follow a card through a save", async () => {
      // A fake model behind the real relay. A request can be held open.
      const calls = [];
      let hold = null;
      let release = () => {};
      const model = http.createServer(async (req, res) => {
        let raw = "";
        for await (const c of req) raw += c;
        if (req.url === "/v1/models") { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ data: [{ id: "mock" }] })); }
        const user = JSON.parse(raw).messages[1].content;
        const name = (/Name: (\w+)/.exec(user) || [])[1];
        calls.push(name);
        if (hold) await hold;
        const text = /JSON only/.test(user) ? '{"tags":["' + name + 'tag"]}' : "The answer about " + name + ".";
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write("data: " + JSON.stringify({ model: "mock", choices: [{ delta: { content: text }, finish_reason: null }] }) + "\n\n");
        res.write("data: " + JSON.stringify({ model: "mock", choices: [{ delta: {}, finish_reason: "stop" }] }) + "\n\n");
        res.end("data: [DONE]\n\n");
      });
      await new Promise((r) => model.listen(0, "127.0.0.1", r));
      const base = "http://127.0.0.1:" + model.address().port + "/v1";
      const ctx2 = await browser.newContext({ viewport: { width: 1400, height: 900 } });
      const p = await ctx2.newPage();
      p.setDefaultTimeout(15000);
      p.on("dialog", (d) => d.accept());
      p.on("pageerror", (e) => problems.push("page error: " + e.message));
      await p.addInitScript(() => { window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Cards", { create: true }); });
      const relayConfig = (o) => p.evaluate((o) => fetch("/__vault/ai/config", { method: "POST", headers: { "Content-Type": "application/json", "X-Vault": "1" }, body: JSON.stringify(o) }).then((r) => r.status), o);
      try {
        await p.goto(url);
        await p.locator("#root[data-mounted='1']").waitFor({ timeout: 60000 });
        await relayConfig({ baseUrl: base, model: "mock" });
        await p.evaluate((set) => new Promise((res, rej) => {
          const r = indexedDB.open("rpCardVault");
          r.onerror = () => rej(r.error);
          r.onsuccess = () => {
            const tx = r.result.transaction("kv", "readwrite");
            tx.objectStore("kv").put(set, "aiSettings");
            tx.oncomplete = () => { r.result.close(); res(); };
          };
        }), { enabled: true, baseUrl: base, model: "mock", writeMode: "propose", contextTokens: 2048, maxTokens: 1000,
          customPrompts: [{ id: "one", label: "Just personality", template: "Say hi.", allFields: false, fields: ["personality"] }] });
        await p.reload();
        await p.locator("#root[data-mounted='1']").waitFor({ timeout: 60000 });
        await writeFiles(p, "Cards", ["Ada", "Bram", "Cora", "Dell"].map((n, i) => [n + ".png", cardPng({ name: n, description: n + " old." }, [40 + i * 30, 60, 120])]));
        await p.getByText("Add a folder").first().click();
        await p.getByText(/Scan complete/).first().waitFor();
        const tile2 = (n) => p.locator(".cardTile").filter({ hasText: n }).first();
        const aiTab = () => p.getByRole("tab", { name: /AI/ }).click();
        const fieldsTab = () => p.getByRole("tab", { name: /^Fields/ }).click();
        const describe = (text) => p.locator("xpath=//label[starts-with(normalize-space(), 'Description')]/following::textarea[1]").fill(text);
        const action = (re) => p.locator("button").filter({ hasText: re }).first().click();
        const saved = async (name) => {
          await p.getByRole("button", { name: /Save to card \(\d+\)/ }).click();
          await p.getByText(new RegExp("Saved into " + name)).first().waitFor();
        };
        const eventually = async (fn) => {
          for (const end = Date.now() + 8000; Date.now() < end; await p.waitForTimeout(50)) {
            if (await fn().catch(() => false)) return true;
          }
          return false;
        };
        const all = (store) => p.evaluate((store) => new Promise((res) => {
          const r = indexedDB.open("rpCardVault");
          r.onsuccess = () => { const g = r.result.transaction(store).objectStore(store).getAll(); g.onsuccess = () => { r.result.close(); res(g.result); }; };
        }), store);

        // What the tab says goes to the model.
        await tile2("Dell").click();
        await aiTab();
        await action(/Just personality/);
        await p.getByText(/^Sent:/).waitFor();
        const sent = await p.getByText(/^Sent:/).innerText();
        t.ok(/personality/.test(sent) && !/description/.test(sent), "your own prompt's line names the field it reads", sent.slice(0, 90));
        await action(/Summarise/);
        await fieldsTab();
        await describe("Long sentence here. ".repeat(600));
        await aiTab();
        await p.getByText(/Trimmed to fit/).waitFor();
        const trimmed = await p.getByText(/Trimmed to fit/).innerText();
        t.ok(!/24,000/.test(trimmed) && /Model context/.test(trimmed), "the trim notice gives the limit the model's context really sets", trimmed.slice(0, 120));

        // A saved card's answer is still there, without leaving the tab.
        await tile2("Ada").click();
        await aiTab();
        await p.locator("button").filter({ hasText: /^Summarise$/ }).last().click();
        await p.getByText("The answer about Ada.").first().waitFor();
        await fieldsTab();
        await describe("Ada new.");
        await aiTab();
        await p.getByText("The answer about Ada.").first().waitFor();
        await saved("Ada");
        t.ok(await eventually(async () => (await p.getByText("The answer about Ada.").count()) > 0 && (await p.getByText(/\d+ cached/).count()) > 0),
          "the cached answer still shows after a save that changes the card's fingerprint");

        // Bulk: one card saved while the model answers for it, one saved before its turn.
        await p.getByRole("button", { name: "Rescan", exact: true }).waitFor();
        await tile2("Ada").click();
        await tile2("Cora").click({ modifiers: [SELECT_KEY] });
        await tile2("Bram").click({ modifiers: [SELECT_KEY] });
        hold = new Promise((r) => { release = r; });
        const sentBefore = calls.length;
        await p.getByRole("button", { name: "✦ Suggest tags", exact: true }).click();
        t.ok(await eventually(async () => calls.length > sentBefore), "the bulk run's first request is out");
        const first = calls[calls.length - 1];
        const later = first === "Bram" ? "Ada" : "Bram";
        for (const n of [first, later]) {
          await tile2(n).click();
          await fieldsTab();
          await describe(n + " saved during the run.");
          await saved(n);
        }
        hold = null;
        release();
        const proposedOnCards = async () => {
          const cards = await all("cards");
          const eds = await all("edits");
          return ["Ada", "Bram", "Cora"].filter((n) => {
            const c = cards.find((x) => x.name === n);
            const e = c && eds.find((x) => x.fingerprint === c.fp);
            return e && e.aiProposal && e.aiProposal.vaultTags.indexOf(n + "tag") >= 0;
          });
        };
        await eventually(async () => (await proposedOnCards()).length === 3);
        t.eq(await proposedOnCards(), ["Ada", "Bram", "Cora"], "every card in the run has its suggestions, saved or not");
        const cardsNow = await all("cards");
        const lost = (await all("aiNotes")).concat(await all("edits")).filter((x) => !cardsNow.some((c) => c.fp === x.fingerprint));
        t.eq(lost.length, 0, "nothing is left under a fingerprint no card has any more");
      } finally {
        release();
        await relayConfig({ baseUrl: "", model: "" }).catch(() => {});
        await ctx2.close();
        model.close();
      }
    });

    await step("a theme is applied, and is there from the first moment after a reload", async () => {
      await page.getByRole("button", { name: "⚙" }).first().click();
      await page.getByLabel("Theme").selectOption("parchment");
      await page.getByLabel("Sort when the vault opens").selectOption("tokensDesc");
      await page.getByRole("button", { name: "Close", exact: true }).click();
      t.eq(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(243, 239, 230)", "Parchment turns the page light");
      t.ok(await page.locator(".app-emblem").isVisible(), "the header shows the app's emblem");
      await page.reload({ waitUntil: "domcontentloaded" });
      const early = await page.evaluate(() => ({
        bg: document.documentElement.style.getPropertyValue("--bg-primary"),
        mounted: document.getElementById("root").getAttribute("data-mounted"),
      }));
      t.ok(early.bg === "#f3efe6", "after a reload it's on the page before the vault has even started", early);
      await page.locator("#root[data-mounted='1']").waitFor({ timeout: 30000 });
      if (!reloadCrashes) {
        await tile("Ada Clockmaker").waitFor();
        t.eq(await page.locator("select").filter({ has: page.locator("option[value='tokensDesc']") }).first().inputValue(), "tokensDesc",
          "the grid opens with the sort chosen in Settings");
        await page.getByRole("button", { name: "⚙" }).first().click();
        await page.getByLabel("Sort when the vault opens").selectOption("name");
        await page.getByLabel("Theme").selectOption("vault");
        await page.getByRole("button", { name: "Close", exact: true }).click();
        t.eq(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(13, 15, 19)", "and back to Vault");
      }
    });

    // The notice must come up before the vault opens any saved data: on a
    // real 153, opening it is what closes the browser.
    const checkNotice = async (p) => {
      await p.locator("#root[data-mounted='1']").waitFor({ timeout: 30000 });
      await p.getByText(/^Update (Edge|Chrome|Brave|Opera|this browser) before opening the vault$/).waitFor();
      t.ok(true, "a notice explains the browser bug instead of opening the vault");
      t.ok(await p.getByText(/^(edge|chrome|opera):\/\/(settings\/help|update)$/).isVisible(), "and says how to update the browser");
      t.eq(await p.locator(".cardTile").count(), 0, "the vault itself isn't opened");
    };

    await step("Dupes doesn't count copies in a Reference folder as ones it can clear", async () => {
      const bytes = cardPng({ name: "Rhea Reference", description: "Kept on the reference shelf." }, [70, 90, 150]);
      await writeFiles(page, "RhLib", [["Rhea Reference.png", bytes]]);
      await writeFiles(page, "RhShelf", [["Rhea Reference.png", bytes]]);
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      for (const name of ["RhLib", "RhShelf"]) {
        await page.evaluate((n) => { window.__pickFolder = n; }, name);
        await page.getByRole("button", { name: "+ Add folder" }).click();
        await page.getByText(name, { exact: true }).first().waitFor();
      }
      await page.getByRole("button", { name: "Close", exact: true }).click();
      for (let i = 0; i < 50 && (await tile("Rhea Reference").count()) < 2; i++) await wait(200);
      const redundantNow = async () => {
        await page.getByRole("button", { name: /^Dupes/ }).click();
        await page.getByRole("button", { name: /^Exact copies \(/ }).click();
        const n = Number(((await page.getByRole("button", { name: /Trash redundant \(/ }).innerText()).match(/\((\d+)\)/) || [])[1]);
        await page.getByRole("button", { name: "Close", exact: true }).click();
        return n;
      };
      const before = await redundantNow();
      await page.locator(".folder-tree, body").first().getByText("RhShelf", { exact: true }).first().click({ button: "right" });
      await page.getByText(/^Role: /).hover();
      await page.getByText("Reference", { exact: true }).last().click();
      await wait(300);
      const after = await redundantNow();
      // The spare copy is now in a Reference folder, which is never written to: it can't be cleared.
      t.eq(after, before - 1, "once its folder is Reference, the spare copy no longer counts toward Trash redundant (" + before + " → " + after + ")");
    });

    await step("a folder whose last subfolder is deleted shows none after a rescan", async () => {
      await writeFiles(page, "Solo/Onlysub", [["Ola Only.png", cardPng({ name: "Ola Only", description: "Lives in the only subfolder." }, [60, 120, 180])]]);
      await page.evaluate(() => { window.__pickFolder = "Solo"; });
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      await page.getByRole("button", { name: "+ Add folder" }).click();
      await page.getByText(/Added Solo/).first().waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      const sub = page.getByText("Onlysub", { exact: true });
      await sub.first().waitFor();
      t.ok(true, "the subfolder shows in the folder tree");
      await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle("Solo")).removeEntry("Onlysub", { recursive: true }));
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      await page.getByRole("button", { name: "Rescan changed" }).click();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      for (let i = 0; i < 50 && (await tile("Ola Only").count()); i++) await wait(200);
      t.eq(await tile("Ola Only").count(), 0, "its card leaves the index");
      for (let i = 0; i < 30 && (await sub.count()); i++) await wait(200);
      t.eq(await sub.count(), 0, "and the deleted subfolder is gone from the folder tree");
    });

    await step("clearing a Version drift group brings the older version's vault tags to the one kept", async () => {
      await writeFiles(page, "Drift", [["Vera old.png", cardPng({ name: "Vera Version", creator: "Ana Author", description: "A cartographer of drowned towns. First draft." }, [120, 40, 160])]]);
      await wait(1100);   // the newer file is the one Dupes keeps
      await writeFiles(page, "Drift", [["Vera new.png", cardPng({ name: "Vera Version", creator: "Ana Author", description: "A cartographer of drowned towns, now with a boat." }, [130, 50, 170])]]);
      await page.evaluate(() => { window.__pickFolder = "Drift"; });
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      await page.getByRole("button", { name: "+ Add folder" }).click();
      await page.getByText(/Added Drift/).first().waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      const openDrift = async () => {
        await page.getByRole("button", { name: /^Dupes/ }).click();
        await page.getByRole("button", { name: /^Version drift \(/ }).click();
      };
      // The older one: give it a vault-only tag, from the group's own row.
      await openDrift();
      await page.locator(".tagRow").filter({ hasText: "Drift / Vera old.png" }).getByRole("button", { name: "open", exact: true }).click();
      await page.getByText(/^Tags & Notes/).click();
      const vaultBox = page.getByPlaceholder("add tag, Enter to commit").nth(1);
      await vaultBox.fill("from-the-draft");
      await vaultBox.press("Enter");
      await openDrift();
      await page.getByRole("button", { name: "trash the other 1" }).click();
      await page.getByText("Before clearing these versions").waitFor();
      const box = page.locator(".version-carry input[type=checkbox]");
      t.ok(await box.isChecked(), "it asks first, with the box to bring them already ticked");
      t.ok(/Bring tags from 1 older version to the one you keep/.test(await page.locator(".version-carry").innerText()), "and says what comes", await page.locator(".version-carry").innerText());
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      const keptTags = () => page.evaluate(async () => {
        const db = await new Promise((res) => { const r = indexedDB.open("rpCardVault"); r.onsuccess = () => res(r.result); });
        const cards = await new Promise((res) => { const q = db.transaction("cards").objectStore("cards").getAll(); q.onsuccess = () => res(q.result); });
        const kept = cards.find((c) => c.file === "Vera new.png");
        const e = kept && await new Promise((res) => { const q = db.transaction("edits").objectStore("edits").get(kept.fp); q.onsuccess = () => res(q.result); });
        return (e && e.vaultTags) || [];
      });
      let tags = [];
      for (let i = 0; i < 50 && tags.indexOf("from-the-draft") < 0; i++) { tags = await keptTags(); if (tags.indexOf("from-the-draft") < 0) await wait(200); }
      t.ok(tags.indexOf("from-the-draft") >= 0, "the version kept now has the older one's vault tag", tags);
      for (let i = 0; i < 50 && (await listFiles(page, "Drift"))["Vera old.png"]; i++) await wait(200);
      t.ok(!(await listFiles(page, "Drift"))["Vera old.png"], "and the older version went to the trash");
      await page.keyboard.press("Escape");
    });

    await step("saving one copy of a card into its file leaves the other copy its vault tags and changes", async () => {
      // The step before leaves Dupes open.
      const closeBtn = page.getByRole("button", { name: "Close", exact: true });
      if (await closeBtn.count()) await closeBtn.first().click();
      const bytes = cardPng({ name: "Tess Twin", description: "One of a pair." }, [150, 110, 60]);
      await writeFiles(page, "Twins/One", [["Tess Twin.png", bytes]]);
      await writeFiles(page, "Twins/Two", [["Tess Twin.png", bytes]]);
      await page.evaluate(() => { window.__pickFolder = "Twins"; });
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      await page.getByRole("button", { name: "+ Add folder" }).click();
      await page.getByText(/Added Twins/).first().waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await page.getByPlaceholder(/^Search/).fill("Tess Twin");
      for (let i = 0; i < 50 && (await tile("Tess Twin").count()) < 2; i++) await wait(200);
      // The copies share one record: a vault tag and an unsaved edit on one are on both.
      await tile("Tess Twin").click();
      await page.getByText(/^Tags & Notes/).click();
      const vaultBox = page.getByPlaceholder("add tag, Enter to commit").nth(1);
      await vaultBox.fill("twin-tag");
      await vaultBox.press("Enter");
      await page.getByText("Fields", { exact: true }).click();
      await page.locator("xpath=//label[normalize-space()='Description']/following::textarea[1]").fill("One of a pair, edited.");
      await page.getByRole("button", { name: /Save to card \(\d+\)/ }).click();
      await page.getByRole("button", { name: /Saved/ }).first().waitFor();
      const state = () => page.evaluate(async () => {
        const db = await new Promise((res) => { const r = indexedDB.open("rpCardVault"); r.onsuccess = () => res(r.result); });
        const all = (s) => new Promise((res) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => res(q.result); });
        const edits = await all("edits");
        return (await all("cards")).filter((c) => c.file === "Tess Twin.png").map((c) => {
          const e = edits.find((x) => x.fingerprint === c.fp);
          return { dir: c.dir, fp: c.fp, tags: (e && e.vaultTags) || [], fields: (e && e.fields) || {} };
        });
      });
      let twins = [];
      for (let i = 0; i < 50; i++) { twins = await state(); if (twins.length === 2 && twins[0].fp !== twins[1].fp) break; await wait(200); }
      await page.waitForTimeout(1500);   // the rescan after the save
      twins = await state();
      const saved = await Promise.all(twins.map(async (c) => (await V.parseCardBytes(await readFile(page, "Twins", c.dir + "/Tess Twin.png"), "Tess Twin.png")).data.description));
      const si = saved.indexOf("One of a pair, edited."), ui = 1 - si;
      t.ok(si >= 0 && saved[ui] === "One of a pair.", "only the copy saved has the edit in its file", saved);
      t.ok(twins[si].tags.indexOf("twin-tag") >= 0 && !twins[si].fields.description, "the saved copy keeps the vault tag, with nothing left to save", JSON.stringify(twins[si]));
      t.ok(twins[ui].tags.indexOf("twin-tag") >= 0, "the other copy keeps the vault tag too", JSON.stringify(twins[ui]));
      t.eq(twins[ui].fields.description, "One of a pair, edited.", "and its edit, still to be saved into its own file");
      await page.keyboard.press("Escape");
      await page.getByPlaceholder(/^Search/).fill("");
    });

    await step("clicking another copy of a card compares the two side by side, the card you're on at the left", async () => {
      const closeBtn = page.getByRole("button", { name: "Close", exact: true });
      if (await closeBtn.count()) await closeBtn.first().click();
      const bytes = cardPng({ name: "Cleo Copy", description: "Said twice, the same way." }, [90, 160, 120]);
      await writeFiles(page, "Cleo/One", [["Cleo Copy.png", bytes]]);
      await writeFiles(page, "Cleo/Two", [["Cleo Copy.png", bytes]]);
      await page.evaluate(() => { window.__pickFolder = "Cleo"; });
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      await page.getByRole("button", { name: "+ Add folder" }).click();
      await page.getByText(/Added Cleo/).first().waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await page.getByPlaceholder(/^Search/).fill("Cleo Copy");
      for (let i = 0; i < 50 && (await tile("Cleo Copy").count()) < 2; i++) await wait(200);
      const paths = ["Cleo / One/Cleo Copy.png", "Cleo / Two/Cleo Copy.png"];
      const side = (label) => page.locator("xpath=//label[normalize-space()='" + label + "']/following::select[1]")
        .evaluate((s) => s.options[s.selectedIndex].text);
      await tile("Cleo Copy").click();
      const otherRow = page.locator(".tagRow").filter({ hasText: /^Cleo \/ (One|Two)\/Cleo Copy\.png/ });
      await otherRow.first().waitFor();
      const otherText = (await otherRow.first().innerText()).trim();
      const other = paths.find((x) => otherText.startsWith(x.slice(0, 10)));
      const here = paths.find((x) => x !== other);
      await otherRow.first().getByText(other, { exact: true }).click();
      await page.getByText("Compare copies").first().waitFor();
      t.eq(await side("Left copy"), here, "the card you're on is on the left");
      t.eq(await side("Right copy"), other, "and the copy you clicked on the right");
      await page.getByRole("button", { name: "Open right", exact: true }).click();
      await wait(300);
      t.eq(await page.getByText("Compare copies").count(), 0, "Open right closes the comparison");
      t.ok(await page.locator(".tagRow").filter({ hasText: here }).count() > 0, "and opens the right-hand copy, which lists the first as its other copy");
      // From Dupes, a copy's row compares it with the one marked KEEP.
      await page.getByRole("button", { name: /^Dupes/ }).click();
      await page.getByRole("button", { name: /^Exact copies \(/ }).click();
      const keepRow = page.locator(".tagRow").filter({ hasText: /KEEP/ }).filter({ hasText: /Cleo \/ (One|Two)\// });
      const keptText = ((await keepRow.innerText()).match(/Cleo \/ (One|Two)/) || [""])[0];
      const kept = paths.find((x) => x.slice(0, 10) === keptText);
      const spare = paths.find((x) => x !== kept);
      await page.getByText(spare, { exact: true }).click();
      await page.getByText("Compare copies").first().waitFor();
      t.eq(await side("Left copy"), kept, "from Dupes, the copy marked KEEP is on the left");
      t.eq(await side("Right copy"), spare, "and the clicked copy on the right");
      await page.getByRole("button", { name: "Close", exact: true }).last().click();
      await page.getByRole("button", { name: "Close", exact: true }).first().click();
      await page.keyboard.press("Escape");
      await page.getByPlaceholder(/^Search/).fill("");
    });

    await step("Deep text finds a card by its edited text, not the text the edit replaced", async () => {
      // The step before leaves Dupes open.
      const closeBtn = page.getByRole("button", { name: "Close", exact: true });
      if (await closeBtn.count()) await closeBtn.first().click();
      await writeFiles(page, "Zeb", [["Zoe Zebra.png", cardPng({ name: "Zoe Zebra", description: "Rides an old mule to market." }, [200, 200, 200])]]);
      await page.evaluate(() => { window.__pickFolder = "Zeb"; });
      await page.getByRole("button", { name: "Folders", exact: true }).click();
      await page.getByRole("button", { name: "+ Add folder" }).click();
      await page.getByText(/Added Zeb/).first().waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      const box = page.getByPlaceholder(/^Search/);
      await box.fill("Zoe Zebra");
      await tile("Zoe Zebra").click();
      await page.getByText("Fields", { exact: true }).click();
      const desc = page.locator("xpath=//label[normalize-space()='Description']/following::textarea[1]");
      await desc.fill("Rides a striped quagga to market.");   // not saved into the file
      await page.keyboard.press("Escape");
      await page.getByText("Deep text").first().click();
      const found = async (word) => {
        await box.fill(word);
        await page.getByText(/deep hits$/).first().waitFor();
        await wait(700);   // past the pause before a deep search, and the search itself
        return tile("Zoe Zebra").count();
      };
      t.eq(await found("quagga"), 1, "a word only in the unsaved description finds the card");
      t.eq(await found("mule"), 0, "a word the edit took out doesn't");
      // Edited back to the file's text, the card is found by it again.
      await box.fill("Zoe Zebra");
      await tile("Zoe Zebra").click();
      await page.getByText("Fields", { exact: true }).click();
      await desc.fill("Rides an old mule to market.");
      await page.keyboard.press("Escape");
      t.eq(await found("mule"), 1, "put back, the old word finds it again");
      await page.getByText("Deep text").first().click();
      await box.fill("");
    });

    if (reloadCrashes) await step("after a reload on a real 153 browser, the notice comes up instead of a crash", async () => {
      await page.reload();
      await checkNotice(page);
      await page.waitForTimeout(3000);
      t.ok(browser.isConnected(), "and " + browserName + " is still running a few seconds later");
    });
    else await step("after a reload everything is still there", async () => {
      await page.reload();
      await page.locator("#root[data-mounted='1']").waitFor({ timeout: 30000 });
      await tile("Ada Clockmaker").waitFor();
      t.ok(await tile("Bram Lighthouse").isVisible(), "the cards are still indexed");
      await tile("Ada Clockmaker").click();
      await page.getByText("Fields", { exact: true }).click();
      t.eq(await page.locator("xpath=//label[normalize-space()='Description']/following::textarea[1]").inputValue(),
        "A clockmaker who repairs time itself.", "the saved description");
    });

    if (!reloadCrashes) await step("on a browser that claims to be 153, the notice comes first", async () => {
      const p = await ctx.newPage();
      p.on("pageerror", (e) => problems.push("page error (153 tab): " + e.message));
      p.on("dialog", (d) => d.accept());
      await p.addInitScript((ua) => {
        Object.defineProperty(Navigator.prototype, "userAgent", { get: () => ua });
        // Count every attempt to open saved data.
        window.__idbOpens = 0;
        const open = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function () { window.__idbOpens++; return open.apply(this, arguments); };
      }, UA_153);
      await p.goto(url);
      await checkNotice(p);
      await p.waitForTimeout(1000);
      t.eq(await p.evaluate(() => window.__idbOpens), 0, "nothing has opened the vault's saved data");
      // This Edge isn't really 153, so going ahead is safe here.
      await p.getByRole("button", { name: "Open the vault anyway" }).click();
      await p.locator(".cardTile").filter({ hasText: "Ada Clockmaker" }).first().waitFor();
      t.ok(await p.evaluate(() => window.__idbOpens) > 0, "Open the vault anyway opens it, with everything there");
      await p.close();
    });

    // A tab of its own, in a profile of its own (no folders saved there), made to
    // look like the browser in question: no folder picker, and its own marks.
    const firstRunAs = async (label, setUp, arg) => {
      const fresh = await browser.newContext();
      const p = await fresh.newPage();
      p.on("pageerror", (e) => problems.push("page error (" + label + " tab): " + e.message));
      p.on("console", (m) => { if (m.type() === "error" && !/code generator has deoptimised/.test(m.text())) problems.push("console (" + label + " tab): " + m.text()); });
      await p.addInitScript(setUp, arg);
      await p.goto(url);
      await p.locator("#root[data-mounted='1']").waitFor({ timeout: 30000 });
      // A real 153 shows its notice first; this profile has no saved folders, so going on is safe.
      const on = p.getByRole("button", { name: "Open the vault anyway" });
      if (await on.count()) await on.click();
      return { p, close: () => fresh.close() };
    };

    await step("Brave with folder access still switched off is told how to switch it on", async () => {
      const { p, close } = await firstRunAs("Brave", () => {
        // What Brave does: it takes the File System Access API out, and says it is Brave.
        Object.defineProperty(window, "showDirectoryPicker", { value: undefined, configurable: true });
        if (!navigator.brave) Object.defineProperty(Navigator.prototype, "brave", { get: () => ({ isBrave: () => Promise.resolve(true) }), configurable: true });
      });
      await p.getByText("Brave blocks folder access by default").waitFor();
      t.ok(true, "it says Brave blocks folder access, rather than showing an empty vault");
      t.ok(await p.getByText("brave://flags", { exact: true }).isVisible() && /File System Access/.test(await p.locator("body").innerText()), "and where to turn it on: brave://flags, the File System Access entry");
      t.ok(await p.getByRole("button", { name: "Import a folder (read-only)" }).isVisible(), "and offers to read a folder without it meanwhile");
      t.eq(await p.getByText("Add a folder").count(), 0, "it doesn't offer a folder picker that isn't there");
      await close();
    });

    await step("a browser with no folder access at all (Firefox, Safari) is told what it can and can't do", async () => {
      const { p, close } = await firstRunAs("Firefox", (ua) => {
        Object.defineProperty(window, "showDirectoryPicker", { value: undefined, configurable: true });
        Object.defineProperty(Navigator.prototype, "userAgent", { get: () => ua });
        try { delete window.chrome; } catch (e) { /* not there */ }
        // When this test runs in Brave itself, the tab still carries Brave's own
        // mark, and the page would rightly say "Brave". A Firefox has none. Set on
        // the navigator object, which wins whether or not Brave's can be removed.
        Object.defineProperty(navigator, "brave", { get: () => undefined, configurable: true });
      }, "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0");
      await p.getByText("Firefox can't file cards automatically").waitFor();
      t.ok(true, "it names the browser and says it can't file cards");
      t.ok(/Chrome or Edge/.test(await p.locator("body").innerText()) && await p.getByRole("button", { name: "Import a folder (read-only)" }).isVisible(),
        "points to a browser that can, and offers to read a folder meanwhile");
      await close();
    });

    console.log("\nthroughout");
    t.eq(problems.length, 0, "no page errors or console errors", problems);
    for (const u of offsite) console.log("  fetched from outside: " + u);
    t.eq(offsite.length, 0,"nothing was fetched from anywhere but the vault (libraries and fonts come from lib/)", offsite);
  } catch (e) {
    console.log("  stopped: " + e.message.split("\n")[0]);
  } finally {
    await cleanup();
  }
  t.done();
}

function skipAll(why) {
  if (process.env.CI) { t.ok(false, "the browser test can't run: " + why); }
  else t.skip("the browser test", why);
  t.done();
}

main().catch((e) => { console.error(e); process.exit(1); });
