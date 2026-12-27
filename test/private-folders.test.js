/**
 * Private folders that leave the vault's sight: renamed or moved outside it
 * (warned about, not quietly dropped), and cards trashed out of one (still
 * private while they sit in the trash).
 *
 *   node test/private-folders.test.js
 */

const { loadPureRegion } = require("./pure-region");
const t = require("./harness");

const { mod: V } = loadPureRegion(["missingPrivateFolders", "missingPrivateText", "privateFolderChoices", "privateTrashAfterMoves",
  "nowVisibleToAi", "makeTrashTest", "dirKey", "parseDirKey", "isImportRoot",
  "buildRecord", "reuseRecords", "keepIfSameOn", "makePrivateTest", "DUPE_FIELDS", "TAG_COUNT_FIELDS"]);

console.log("\nmissing private folders");
{
  const roots = [
    { id: "r1", name: "Cards", lastScan: 1, dirs: ["Noir", "Sci-Fi", "Sci-Fi/Old"] },
    { id: "r2", name: "Fresh", dirs: [] },
    { id: "imp:x", name: "Imported", mode: "import", lastScan: 1, dirs: [] },
  ];
  const keys = ["r1::noir", "r1::Romance", "r1::Sci-Fi/Old", "r1::", "r2::Gone", "imp:x::A", "nope::B"];
  const out = V.missingPrivateFolders(keys, roots);
  t.eq(out.map((m) => m.key), ["r1::Romance"], "only a folder a finished scan no longer finds is missing");
  t.eq(out[0], { key: "r1::Romance", rootId: "r1", rootName: "Cards", dir: "Romance" }, "it says which folder and where");
  t.ok(/Cards\/Romance/.test(V.missingPrivateText(out[0])) && /no longer private/.test(V.missingPrivateText(out[0])),
    "the warning names the folder and says what it means");
  t.eq(V.missingPrivateFolders(undefined, roots), [], "no private folders, no warnings");
}

console.log("\nkept private in the trash");
{
  const isPrivate = (rootId, dir) => rootId === "r1" && /^Noir(\/|$)/.test(dir || "");
  const inTrash = V.makeTrashTest({ trashKey: "r1::Trash" });
  const mv = (fromId, fromDir, toDir) => ({ from: { id: "r1:" + fromId, rootId: "r1", dir: fromDir },
    to: { id: "r1:" + (toDir ? toDir + "/" : "") + fromId.split("/").pop(), rootId: "r1", dir: toDir } });

  let list = V.privateTrashAfterMoves([], [mv("Noir/a.png", "Noir", "Trash"), mv("Sci-Fi/b.png", "Sci-Fi", "Trash")], isPrivate, inTrash);
  t.eq(list, ["r1:Trash/a.png"], "a card trashed out of a private folder stays private; others don't");
  list = V.privateTrashAfterMoves(list, [mv("Trash/a.png", "Trash", "Trash/Older")], isPrivate, inTrash);
  t.eq(list, ["r1:Trash/Older/a.png"], "moving it within the trash keeps it private");
  list = V.privateTrashAfterMoves(list, [mv("Trash/Older/a.png", "Trash/Older", "Sci-Fi")], isPrivate, inTrash);
  t.eq(list, [], "taking it out of the trash to a public folder ends it");
  list = V.privateTrashAfterMoves([], [mv("Noir/c.png", "Noir", "Noir/Trash")], isPrivate, inTrash);
  t.eq(list, [], "a trash inside a private folder is private anyway: nothing to keep");
  t.eq(V.privateTrashAfterMoves(["r1:x"], [], isPrivate, inTrash), ["r1:x"], "no moves, no change");

  const moves = [mv("Noir/a.png", "Noir", "Sci-Fi"), mv("Noir/b.png", "Noir", "Noir/Sub"), mv("Sci-Fi/c.png", "Sci-Fi", "Noir")];
  const was = (r) => isPrivate(r.rootId, r.dir);
  t.eq(V.nowVisibleToAi(moves, was, was), 1, "only a card moved from private to public counts as now visible");
}

console.log("\nwhere a missing private folder may have gone");
{
  const roots = [
    { id: "r1", name: "Cards", dirs: ["Noir", "Sci-Fi"] },
    { id: "r2", name: "Archive", dirs: ["Old/Noir", "Misc"] },
    { id: "imp:x", name: "Imported", mode: "import", dirs: ["A"] },
    { id: "r3", name: "Empty", dirs: [] },
  ];
  const groups = V.privateFolderChoices(roots, ["r1::Sci-Fi"]);
  t.eq(groups.map((g) => g.rootName), ["Cards", "Archive"], "every linked folder that has folders is offered, not only the one it was in");
  t.eq(groups[1].dirs, ["Old/Noir", "Misc"], "so a folder moved into another linked folder can be picked");
  t.eq(groups[0].dirs, ["Noir"], "folders already kept private aren't offered again");
  t.ok(!groups.some((g) => g.rootId === "imp:x"), "imported folders aren't offered");
}

console.log("\nthe wording says what each thing does");
{
  const fs = require("fs"), path = require("path");
  const html = fs.readFileSync(path.join(__dirname, "..", "RP_Card_Vault.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "..", "README.md"), "utf8");
  t.ok(/>Stop keeping it private</.test(html) && !/>Forget it</.test(html), "the warning's second button says it stops keeping the folder private");
  t.ok(/Settings your front end keeps in the card\. A change here alone doesn't mark the card changed\./.test(html), "History says what Other card data is");
  t.ok(/To keep a folder's cards from the AI, right-click it in the sidebar/.test(html), "the AI panel's privacy notes name private folders");
  const yours = (readme.split("## Your data")[1] || "").split("\n## ")[0];
  t.ok(/Keep private from the AI/.test(yours) && /What was sent/.test(yours), "the README's Your data names private folders and What was sent");
}

console.log("\nrecords reused while typing match a full rebuild, private and trash state included");
{
  // The App's records: a card's record is reused while its card, its edits
  // and the context are the same objects (reuseRecords). Each step below is
  // compared with every record built afresh.
  const card = (id, dir, over) => Object.assign({ id: "r1:" + (dir ? dir + "/" : "") + id + ".png", rootId: "r1", dir, file: id + ".png", rel: (dir ? dir + "/" : "") + id + ".png",
    fp: "fp-" + id, name: id, creator: "", version: "", tags: ["t-" + id], ok: true, sig: "s-" + id }, over || {});
  let cards = [card("ada", "Noir"), card("bram", "Sci-Fi"), card("cora", ""), card("dina", "Trash")];
  let edits = new Map();
  let settings = { trashKey: "r1::Trash", privateFolders: [], privateTrashed: [] };
  let ctx = {}, cache = null, builds = 0;
  const envOf = (st) => ({ inTrash: V.makeTrashTest(st), isPrivate: V.makePrivateTest(st), keptPrivate: new Set(st.privateTrashed || []), sendDest: null, sendDestIndex: null });
  const run = () => {
    const env = envOf(settings);
    const out = V.reuseRecords(cards, (c) => edits.get(c.fp), ctx, cache, (c, e) => { builds++; return V.buildRecord(c, e, env); });
    cache = out.cache;
    return out.records;
  };
  const full = () => { const env = envOf(settings); return cards.map((c) => V.buildRecord(c, edits.get(c.fp), env)); };
  const same = (label) => {
    builds = 0;
    const got = run(), want = full();
    t.eq(JSON.stringify(got), JSON.stringify(want), label + ": the records match a full rebuild");
    return got;
  };
  const edit = (fp, patch) => { edits = new Map(edits); edits.set(fp, Object.assign({}, edits.get(fp) || { fingerprint: fp }, patch)); };
  const by = (recs, id) => recs.find((r) => r.name === id || r.id.indexOf(id) >= 0);

  same("first build");
  edit("fp-ada", { notes: "Keeps a lamp lit." });
  let recs = same("a note typed");
  t.eq(builds, 1, "and only the card typed in was built again");
  edit("fp-bram", { tags: ["t-bram", "sea"], fields: { name: "Bram Keeper", creator: "Kazu" } });
  recs = same("tags, name and creator edited");
  t.ok(by(recs, "Bram Keeper").creator === "Kazu" && by(recs, "Bram Keeper").tags.indexOf("sea") >= 0, "the edits show");

  settings = Object.assign({}, settings, { privateFolders: ["r1::Noir"] }); ctx = {};
  recs = same("a folder made private");
  t.ok(by(recs, "ada").aiPrivate && !by(recs, "bram").aiPrivate, "its card is private at once, and only its card");
  t.eq(builds, cards.length, "a new context rebuilds every record");

  cards = cards.map((c) => (c.name === "ada" ? card("ada", "Trash") : c));
  settings = Object.assign({}, settings, { privateTrashed: ["r1:Trash/ada.png"] }); ctx = {};
  recs = same("a private card trashed");
  t.ok(by(recs, "ada").inTrash && by(recs, "ada").aiPrivate, "it's in the trash and still private");

  cards = cards.map((c) => (c.dir === "Sci-Fi" ? card(c.file.replace(".png", ""), "Space", { fp: c.fp, tags: c.tags }) : c));
  recs = same("a folder renamed");
  t.ok(by(recs, "Bram Keeper").dir === "Space" && by(recs, "Bram Keeper").notes === "", "the moved card's record follows it");

  settings = Object.assign({}, settings, { privateFolders: [] }); ctx = {};
  recs = same("the folder made public again");
  t.ok(by(recs, "ada").aiPrivate, "a card trashed out of it stays private until it leaves the trash");
  t.ok(!by(recs, "cora").aiPrivate && !by(recs, "cora").inTrash, "and the others are neither private nor trashed");

  // What Dupes and the tag counts read: a note leaves them alone, a name or a tag doesn't.
  const before = run();
  edit("fp-cora", { notes: "Grows roses." });
  let after = run();
  t.ok(V.keepIfSameOn(before, after, V.DUPE_FIELDS) === before && V.keepIfSameOn(before, after, V.TAG_COUNT_FIELDS) === before,
    "a note typed leaves Dupes' and the tag counts' input as it was");
  edit("fp-cora", { fields: { name: "Cora Gardener" } });
  const renamed = run();
  t.ok(V.keepIfSameOn(after, renamed, V.DUPE_FIELDS) === renamed, "a new name gives Dupes a new input");
  edit("fp-cora", { tags: ["roses"] });
  t.ok(V.keepIfSameOn(renamed, run(), V.TAG_COUNT_FIELDS) !== renamed, "and a new tag gives the tag counts one");
  t.ok(V.keepIfSameOn(renamed, renamed.slice(0, 2), V.DUPE_FIELDS).length === 2, "a card gone is a new input too");
}

t.done();
