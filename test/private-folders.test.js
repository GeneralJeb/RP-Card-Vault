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
  "nowVisibleToAi", "makeTrashTest", "dirKey", "parseDirKey", "isImportRoot"]);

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

t.done();
