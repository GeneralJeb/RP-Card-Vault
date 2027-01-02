/**
 * Comparing copies of a card: which copy goes on which side, and scrolling
 * the grid to a card you go to from Dupes or a comparison.
 *
 *   node test/dupe-compare.test.js
 */

const { loadPureRegion } = require("./pure-region");
const t = require("./harness");

const { mod: V } = loadPureRegion(["comparePairFor", "gridScrollToReveal"]);

const items = [
  { id: "a", mtime: 100 },
  { id: "b", mtime: 300 },
  { id: "c", mtime: 200 },
];

console.log("\nwhich copy goes on which side");
t.eq(JSON.stringify(V.comparePairFor(items, "a", "c")), JSON.stringify({ leftId: "a", rightId: "c" }),
  "the card compared from is on the left, the copy picked on the right");
t.eq(JSON.stringify(V.comparePairFor(items, "c", "a")), JSON.stringify({ leftId: "c", rightId: "a" }),
  "the other way round, the other way round");
t.eq(JSON.stringify(V.comparePairFor(items, "a", "a")), JSON.stringify({ leftId: "a", rightId: "b" }),
  "picking the card itself puts the newest other copy on the right");
t.eq(JSON.stringify(V.comparePairFor(items, "b")), JSON.stringify({ leftId: "b", rightId: "c" }),
  "with nothing picked, the newest of the others");
t.eq(JSON.stringify(V.comparePairFor(items, "gone", "b")), JSON.stringify({ leftId: "a", rightId: "b" }),
  "a card no longer in the group falls back to the group's first on the left");
t.eq(V.comparePairFor([{ id: "a", mtime: 1 }], "a", "a"), null, "a group of one has nothing to compare");

console.log("\nscrolling the grid to a card");
// 4 columns, rows 100px tall, 12px padding, a 450px-high grid scrolled to the top.
t.eq(V.gridScrollToReveal(2, 4, 100, 0, 450, 12), null, "a card already on screen doesn't move the grid");
t.eq(V.gridScrollToReveal(40, 4, 100, 0, 450, 12), 1012 - 175, "a card far below comes to about the middle (row 10)");
t.eq(V.gridScrollToReveal(0, 4, 100, 2000, 450, 12), 0, "a card above scrolls back up, never past the top");
t.eq(V.gridScrollToReveal(-1, 4, 100, 0, 450, 12), null, "a card the filters hide leaves the grid where it is");

t.done();
