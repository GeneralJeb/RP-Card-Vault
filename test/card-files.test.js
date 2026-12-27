/**
 * Card files: what the vault writes back into a card, lifted out of the page.
 *
 *   node test/card-files.test.js
 *
 * Organised around not losing what's in a card: saving or exporting must keep
 * everything the original file had, including what the vault doesn't model.
 */

const { loadPureRegion } = require("./pure-region");
const t = require("./harness");

const { mod: V } = loadPureRegion([
  "parseCardBytes", "normalizeCard", "normalizeLorebook", "denormalizeLorebook",
  "mergeLorebookForSave", "rawJsonChunkText", "makeChunk", "solidPng", "rawCharacterBook", "lorebookDigest", "buildV3Payload", "buildV2Payload", "writeCardIntoPng", "saveCardToFile",
  "makeChunk", "safeFileName", "effectiveLorebook", "cleanLorebook", "cleanLoreEntry", "lorebookPatch", "greetingsPatch", "tagsPatch", "editAfterSave", "cardDateMs", "splitKeyList", "isEdited", "pendingEditCount", "solidPng", "newCardPayload", "placeholderColor", "isPng", "listCardFiles", "backupsToPrune",
  "moveCardTo", "copyIntoRoot", "byteSignature", "sameBytes", "verifiedExactCopies", "makeDupeExcluder", "detectDupes", "planIngest", "planIngestChecked", "unzipEntryLimited", "processCardFile", "scanRoot", "scanImportRoot", "IMPORT_PENDING", "SCAN_HEAD_BYTES", "importRootIdMap", "remapRootSettings", "remapDirKeyed", "absorbRegistration",
  "deleteCardFile", "referenceFolderError", "cardFileLock", "setFolderRolesNow", "agentFolderList",
  "pngIsAnimated", "withAnimated", "readPngChunks", "animateModeOf", "cardPictures", "pictureMime",
  "writeCardFile", "cardFormatOf", "pngWithoutCard", "reusableRecord",
  "lorebookChecks", "loreKeyTest", "fillPlaceholders", "placeholdersLeft",
  "renameBase", "planRename", "renameCardFile", "RENAME_PATTERNS",
  "similarityText", "textShingles", "minHashSignature", "signatureSimilarity", "similarGroups", "SIMILAR_MIN", "similarItemsFromRecords", "versionCarryPlan", "versionCarryText", "mergeEditRecords",
  "sameCardVersions", "creatorKnown", "cardTextSignature", "versionSets", "VERSION_MIN",
  "cardChanges", "cardCompareParts", "marksChanged", "cardDataText", "cardBackupsOf", "backupStampTime", "listCardBackups", "readCardBackup", "restoreCardBackup", "prevBodyKey",
  "cardReplacementBytes", "replaceCardFileBytes", "readCardFileNow",
]);

/* A folder tree held in memory, with names matched regardless of case, as on Windows. */
function memFs(rootName) {
  const node = (name, kind) => ({ name, kind, kids: new Map(), bytes: kind === "file" ? new Uint8Array(0) : null });
  const k = (n) => n.toLowerCase();
  const missing = () => Object.assign(new Error("not found"), { name: "NotFoundError" });
  const fileHandle = (n) => ({
    kind: "file", name: n.name, _n: n,
    async isSameEntry(o) { return !!o && o._n === n; },
    async getFile() { return new File([n.bytes], n.name, { lastModified: 1 }); },
    async createWritable() {
      const parts = [];
      return { async write(b) { parts.push(Buffer.from(await new Blob([b]).arrayBuffer())); }, async close() { n.bytes = new Uint8Array(Buffer.concat(parts)); } };
    },
  });
  const dirHandle = (n) => ({
    kind: "directory", name: n.name, _n: n,
    async queryPermission() { return "granted"; },
    async requestPermission() { return "granted"; },
    async isSameEntry(o) { return !!o && o._n === n; },
    async getDirectoryHandle(name, o) {
      let c = n.kids.get(k(name));
      if (!c) { if (!(o && o.create)) throw missing(); c = node(name, "directory"); n.kids.set(k(name), c); }
      return dirHandle(c);
    },
    async getFileHandle(name, o) {
      let c = n.kids.get(k(name));
      if (!c) { if (!(o && o.create)) throw missing(); c = node(name, "file"); n.kids.set(k(name), c); }
      return fileHandle(c);
    },
    async removeEntry(name) { if (!n.kids.delete(k(name))) throw missing(); },
    async *entries() { for (const c of n.kids.values()) yield [c.name, c.kind === "file" ? fileHandle(c) : dirHandle(c)]; },
    async *values() { for (const c of n.kids.values()) yield c.kind === "file" ? fileHandle(c) : dirHandle(c); },
  });
  const top = node(rootName, "directory");
  const walk = (path, create) => {
    let n = top;
    const parts = path.split("/");
    for (const p of parts.slice(0, -1)) {
      let c = n.kids.get(k(p));
      if (!c) { if (!create) return null; c = node(p, "directory"); n.kids.set(k(p), c); }
      n = c;
    }
    return { dir: n, name: parts[parts.length - 1] };
  };
  return {
    handle: dirHandle(top),
    put(path, bytes) { const w = walk(path, true); const f = node(w.name, "file"); f.bytes = bytes; w.dir.kids.set(k(w.name), f); },
    get(path) { const w = walk(path, false); const f = w && w.dir.kids.get(k(w.name)); return f && f.kind === "file" ? f.bytes : null; },
    list(path) { const w = walk(path + "/x", false); return w ? Array.from(w.dir.kids.values()).map((c) => c.name) : []; },
  };
}

const enc = (o) => new TextEncoder().encode(JSON.stringify(o));
// The smallest valid PNG: one pixel. Cards are written into copies of it.
const PNG_1PX = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));

// A card as a SillyTavern user would have it: lorebook entries with ids,
// per-entry extensions, regex and case flags, and book-level extensions.
const ORIGINAL = {
  spec: "chara_card_v3", spec_version: "3.0",
  data: {
    name: "Ada", description: "A clockmaker.", personality: "", scenario: "", first_mes: "You're late.",
    mes_example: "", creator_notes: "", system_prompt: "", post_history_instructions: "",
    tags: ["victorian"], creator: "someone", character_version: "1", alternate_greetings: [], extensions: {},
    character_book: {
      name: "Workshop lore", scan_depth: 4, token_budget: 512, recursive_scanning: false,
      extensions: { st_world: "keep me" },
      entries: [
        { id: 7, keys: ["engine"], secondary_keys: [], content: "The engine hums.", comment: "Engine", enabled: true,
          insertion_order: 100, constant: false, selective: false, case_sensitive: true, use_regex: false, priority: 3,
          extensions: { depth: 4, probability: 80, role: 1, position: 4 } },
        { id: 9, keys: ["/tea|coffee/"], content: "Always tea.", comment: "Tea", enabled: false,
          insertion_order: 50, use_regex: true, extensions: { depth: 2 } },
      ],
    },
  },
};

async function main() {
  console.log("\nsaving keeps the lorebook whole");
  {
    const parsed = await V.parseCardBytes(enc(ORIGINAL), "ada.json");
    t.ok(parsed.ok && parsed.data.lorebook.entries.length === 2, "the card parses, with its two lorebook entries");
    const raw = V.rawCharacterBook(parsed.raw);
    t.ok(raw && raw.extensions && raw.extensions.st_world === "keep me", "the original character_book is found in the file");

    // Before the fix: the vault's own copy alone loses fields.
    const lossy = V.buildV3Payload(parsed.data, null).data.character_book;
    t.ok(!("extensions" in lossy.entries[0]) && !("id" in lossy.entries[0]), "without the original, entry ids and extensions would be lost (the old behaviour)");

    const saved = V.buildV3Payload(parsed.data, null, raw).data.character_book;
    const e0 = saved.entries[0], e1 = saved.entries[1];
    t.eq([e0.id, e0.priority, e0.case_sensitive, e0.extensions], [7, 3, true, { depth: 4, probability: 80, role: 1, position: 4 }],
      "with it, every field the vault doesn't model survives: id, priority, case_sensitive, extensions");
    t.ok(e1.use_regex === true && e1.extensions.depth === 2 && e1.enabled === false, "regex flags and disabled state too");
    t.eq([saved.extensions, saved.name, saved.scan_depth], [{ st_world: "keep me" }, "Workshop lore", 4], "and the book's own fields and extensions");

    // Round trip: what was written reads back the same.
    const again = await V.parseCardBytes(enc(V.buildV3Payload(parsed.data, null, raw)), "ada.json");
    t.eq(V.lorebookDigest(again.data.lorebook), V.lorebookDigest(parsed.data.lorebook), "it reads back with the same entries");
  }

  console.log("\nedited lorebooks merge onto the original");
  {
    const parsed = await V.parseCardBytes(enc(ORIGINAL), "ada.json");
    const raw = V.rawCharacterBook(parsed.raw);
    const lb = JSON.parse(JSON.stringify(parsed.data.lorebook));
    lb.entries[0].content = "The engine sings.";
    lb.entries[0].keys = ["engine", "machine"];
    lb.entries.splice(1, 1);                                   // the tea entry removed
    lb.entries.push({ idx: null, keys: ["ada"], secondaryKeys: [], content: "She is Ada.", comment: "Ada",
      enabled: true, constant: false, selective: false, insertionOrder: 10, position: "" });
    const out = V.mergeLorebookForSave(raw, lb);
    t.ok(out.entries[0].content === "The engine sings." && out.entries[0].keys.join() === "engine,machine" &&
      out.entries[0].extensions.probability === 80 && out.entries[0].id === 7, "an edited entry keeps its id and extensions");
    t.ok(out.entries.length === 2 && !out.entries.some((e) => /tea/.test(e.content)), "a removed entry is gone");
    t.ok(out.entries[1].content === "She is Ada." && out.entries[1].id === 10, "a new entry is added, with the next free id");

    // SillyTavern-style spellings stay in step.
    const st = { entries: { 0: { key: ["old"], keysecondary: ["x"], content: "a", order: 5, disable: false, comment: "c" } } };
    const n = V.normalizeLorebook(st);
    n.entries[0].keys = ["new"]; n.entries[0].enabled = false; n.entries[0].insertionOrder = 9;
    const o = V.mergeLorebookForSave(st, n).entries[0];
    t.eq([o.key, o.keys, o.disable, o.order, o.keysecondary], [["new"], ["new"], true, 9, ["x"]],
      "an entry written with key/order/disable keeps those in step with the edit");
    t.eq(V.mergeLorebookForSave(null, n).entries[0].keys, ["new"], "with no original, it falls back to the vault's own copy");
  }

  console.log("\na PNG card, written and read back");
  {
    const png = PNG_1PX;
    const first = V.writeCardIntoPng(png, ORIGINAL, V.buildV2Payload(ORIGINAL));
    const parsed = await V.parseCardBytes(first, "ada.png");
    t.ok(parsed.ok && parsed.data.lorebook.entries.length === 2, "a PNG card with a lorebook parses");
    // Save it as the vault does: from the file's own bytes.
    const v3 = V.buildV3Payload(parsed.data, null, V.rawCharacterBook(parsed.raw));
    const saved = V.writeCardIntoPng(first, v3, V.buildV2Payload(v3));
    const back = await V.parseCardBytes(saved, "ada.png");
    const e0 = V.rawCharacterBook(back.raw).entries[0];
    t.ok(back.ok && e0.id === 7 && e0.extensions.probability === 80 && e0.case_sensitive === true,
      "saved back into the PNG, the entry keeps its id, extensions and flags");
    t.eq(V.lorebookDigest(back.data.lorebook), V.lorebookDigest(parsed.data.lorebook), "and the same entries");

    // Save to card, end to end, into a folder held in memory.
    const fsys = memFs("Scratch");
    fsys.put("ada.png", first);
    const rec = { id: "r:ada.png", rootId: "r", rel: "ada.png", dir: "", file: "ada.png", ext: "png" };
    const edit = { fields: { description: "A clockmaker who hates being late." } };
    const res = await V.saveCardToFile(rec, parsed.data, edit, [{ id: "r", name: "Scratch", handle: fsys.handle }], { backup: false });
    const onDisk = await V.parseCardBytes(fsys.get("ada.png"), "ada.png");
    const d0 = V.rawCharacterBook(onDisk.raw).entries[0];
    t.ok(res && onDisk.data.description === "A clockmaker who hates being late.", "Save to card writes the edit into the file");
    t.ok(d0.id === 7 && d0.extensions.probability === 80 && d0.case_sensitive === true && V.rawCharacterBook(onDisk.raw).extensions.st_world === "keep me",
      "and the lorebook on disk still has every field it had before");
  }

  console.log("\na card stored as raw JSON in a PNG text chunk");
  {
    const card = { spec: "chara_card_v2", spec_version: "2.0", data: { name: "Zoë 🌙", description: "“quoted” — dash", first_mes: "Hi", extensions: {} } };
    const png = V.solidPng(1, 1, [0, 0, 0, 255]);
    const withText = (body) => {
      const c = V.makeChunk("tEXt", new Uint8Array(Buffer.concat([Buffer.from("chara\0"), body])));
      const i = png.length - 12;
      return new Uint8Array(Buffer.concat([Buffer.from(png.subarray(0, i)), Buffer.from(c), Buffer.from(png.subarray(i))]));
    };
    const utf8 = await V.parseCardBytes(withText(Buffer.from(JSON.stringify(card), "utf8")), "zoe.png");
    t.ok(utf8.ok && utf8.data.name === "Zoë 🌙" && utf8.data.description === "“quoted” — dash",
      "written as UTF-8, its accents, quotes and emoji read back as they were", utf8.ok ? utf8.data.name : utf8.err);
    const latin = Object.assign({}, card, { data: Object.assign({}, card.data, { name: "Zoë", description: "café" }) });
    const l1 = await V.parseCardBytes(withText(Buffer.from(JSON.stringify(latin), "latin1")), "zoe.png");
    t.ok(l1.ok && l1.data.name === "Zoë" && l1.data.description === "café", "written as Latin-1, as the PNG spec says, it still reads right");
    t.eq(V.rawJsonChunkText('{"a":"plain"}'), '{"a":"plain"}', "plain ASCII is left alone");
  }

  console.log("\nSave to card writes an edited creator, version and nickname");
  {
    const fsys = memFs("Scratch");
    const first = V.writeCardIntoPng(PNG_1PX, ORIGINAL, V.buildV2Payload(ORIGINAL));
    fsys.put("ada.png", first);
    const parsed = await V.parseCardBytes(first, "ada.png");
    const rec = { id: "r:ada.png", rootId: "r", rel: "ada.png", dir: "", file: "ada.png", ext: "png" };
    const edit = { fields: { creator: "Someone New", character_version: "2.1", nickname: "Ada-chan" } };
    await V.saveCardToFile(rec, parsed.data, edit, [{ id: "r", name: "Scratch", handle: fsys.handle }], { backup: false });
    const onDisk = await V.parseCardBytes(fsys.get("ada.png"), "ada.png");
    t.eq([onDisk.data.creator, onDisk.data.character_version, onDisk.data.nickname], ["Someone New", "2.1", "Ada-chan"],
      "all three are in the file after Save to card, and read back");
    t.eq(onDisk.data.description, parsed.data.description, "and the rest of the card is as it was");
    const v3 = V.buildV3Payload(parsed.data, edit);
    t.ok(v3.data.nickname === "Ada-chan" && !("nickname" in V.buildV2Payload(v3).data) && V.buildV2Payload(v3).data.creator === "Someone New",
      "a V2 copy keeps the creator but leaves out the nickname, which V2 doesn't have");
    t.eq(V.buildV3Payload(parsed.data, null).data.creator, parsed.data.creator, "with no edit, the file's own creator is kept");
  }

  console.log("\nSave to card keeps the card fields the vault doesn't model");
  {
    const card = JSON.parse(JSON.stringify(ORIGINAL));
    card.data.assets = [{ type: "icon", uri: "ccdefault:", name: "main", ext: "png" }, { type: "emotion", uri: "https://example.com/happy.png", name: "happy", ext: "png" }];
    card.data.creator_notes_multilingual = { fr: "Un horloger." };
    card.data.some_front_end = { keep: true };
    for (const ext of ["png", "json"]) {
      const fsys = memFs("Scratch");
      const bytes = ext === "png" ? V.writeCardIntoPng(PNG_1PX, card, V.buildV2Payload(card)) : enc(card);
      fsys.put("ada." + ext, bytes);
      const parsed = await V.parseCardBytes(bytes, "ada." + ext);
      const rec = { id: "r:ada." + ext, rootId: "r", rel: "ada." + ext, dir: "", file: "ada." + ext, ext };
      await V.saveCardToFile(rec, parsed.data, { fields: { description: "Edited." } }, [{ id: "r", name: "Scratch", handle: fsys.handle }], { backup: false });
      const d = (await V.parseCardBytes(fsys.get("ada." + ext), "ada." + ext)).raw.data;
      t.ok(d.description === "Edited." && (d.assets || []).length === 2 && d.assets[1].name === "happy"
        && (d.creator_notes_multilingual || {}).fr === "Un horloger." && (d.some_front_end || {}).keep === true,
        "a ." + ext + " card keeps its assets, multilingual creator notes and a front end's own field");
    }
    const v1 = V.buildV3Payload({ name: "Old" }, null, null, { name: "Old", char_persona: "stale", fav: true }).data;
    t.ok(!("char_persona" in v1) && !("fav" in v1), "a v1 card's top level isn't copied into the saved card");
    const alias = V.buildV3Payload({ name: "Ada" }, null, null, { spec: "chara_card_v2", data: { name: "Ada", characterBook: { entries: [] }, char_greeting: "old" } }).data;
    t.ok(!("characterBook" in alias) && !("char_greeting" in alias), "other spellings of fields the vault writes aren't carried over");
    t.ok(!("assets" in V.buildV2Payload({ data: { name: "x", assets: [] } }).data), "and the v2 copy leaves the v3-only assets out");
  }

  console.log("\nSave to card puts the original back when the write lands short");
  {
    const fsys = memFs("Scratch");
    const orig = V.writeCardIntoPng(PNG_1PX, ORIGINAL, V.buildV2Payload(ORIGINAL));
    fsys.put("ada.png", orig);
    // The disk takes only the first half of the first write: the v2 copy still reads as the card.
    const getFileHandle = fsys.handle.getFileHandle.bind(fsys.handle);
    let writes = 0;
    fsys.handle.getFileHandle = async (n, o) => {
      const fh = await getFileHandle(n, o);
      const open = fh.createWritable.bind(fh);
      fh.createWritable = async () => {
        const w = await open();
        if (writes++ === 0) {
          const write = w.write.bind(w);
          w.write = async (b) => { const a = new Uint8Array(await new Blob([b]).arrayBuffer()); return write(a.subarray(0, a.length >> 1)); };
        }
        return w;
      };
      return fh;
    };
    const parsed = await V.parseCardBytes(orig, "ada.png");
    const rec = { id: "r:ada.png", rootId: "r", rel: "ada.png", dir: "", file: "ada.png", ext: "png" };
    let err = "";
    try { await V.saveCardToFile(rec, parsed.data, { fields: { personality: "Punctual." } }, [{ id: "r", name: "Scratch", handle: fsys.handle }], { backup: false }); }
    catch (e) { err = e.message; }
    t.ok(/put back/.test(err), "the save fails (" + (err || "no error") + ")");
    t.ok(Buffer.compare(Buffer.from(fsys.get("ada.png")), Buffer.from(orig)) === 0, "and the file on disk is the original again");

    // And when putting it back fails too, with backups off: there's no backup to point to.
    writes = 0;
    const open2 = fsys.handle.getFileHandle;
    fsys.handle.getFileHandle = async (n, o) => {
      const fh = await open2(n, o);
      const create = fh.createWritable;
      fh.createWritable = async () => { if (writes > 0) throw new Error("disk gone"); return create(); };
      return fh;
    };
    err = "";
    try { await V.saveCardToFile(rec, parsed.data, { fields: { personality: "Punctual." } }, [{ id: "r", name: "Scratch", handle: fsys.handle }], { backup: false }); }
    catch (e) { err = e.message; }
    t.ok(/Restore failed/.test(err) && /backups are off/i.test(err) && !/recover from/.test(err),
      "a failed restore with backups off doesn't send you looking for a backup (" + (err || "no error") + ")");
  }

  console.log("\nSave to card never writes over a change made somewhere else");
  {
    const card = (over) => ({ spec: "chara_card_v3", spec_version: "3.0", data: Object.assign({
      name: "Ada", description: "A clockmaker.", personality: "Dry.", scenario: "A workshop.", first_mes: "You're late.",
      mes_example: "", creator_notes: "", system_prompt: "", post_history_instructions: "", tags: ["victorian"], creator: "someone",
      character_version: "1", alternate_greetings: ["Hello again."], extensions: {} }, over || {}) });
    const pngOf = (c) => V.writeCardIntoPng(PNG_1PX, c, V.buildV2Payload(c));
    const info = { rel: "ada.png", dir: "", file: "ada.png", ext: "png" };
    const scanned = async (fsys, root) => V.processCardFile(root, info, await (await root.handle.getFileHandle("ada.png")).getFile());

    // The card is indexed; then the front end rewrites its file; then, with no rescan, a tag is added here and saved.
    const fsys = memFs("Library");
    fsys.put("ada.png", pngOf(card()));
    const root = { id: "r", name: "Library", role: "library", handle: fsys.handle };
    const first = await scanned(fsys, root);
    const outside = pngOf(card({ description: "A clockmaker who lost her hand in the fire.", alternate_greetings: ["Hello again.", "Mind the gears."] }));
    fsys.put("ada.png", outside);
    let err = null;
    try { await V.saveCardToFile(first.rec, first.body.__val, { fields: {}, tags: ["victorian", "inventor"] }, [root], { keep: 5 }); } catch (e) { err = e; }
    t.ok(err && err.code === "stale" && /changed since the vault last read it/.test(err.message), "a file changed since the vault read it is refused, saying so", err && err.message);
    t.ok(V.sameBytes(fsys.get("ada.png"), outside), "and is left exactly as the front end wrote it");
    t.eq(fsys.list("_vault backups").length, 0, "with no backup made for a save that didn't happen");

    // Read again, the same change goes in on top of the front end's.
    const again = await scanned(fsys, root);
    const res = await V.saveCardToFile(again.rec, again.body.__val, { fields: {}, tags: ["victorian", "inventor"] }, [root], { keep: 5 });
    const now = (await V.parseCardBytes(fsys.get("ada.png"), "ada.png")).data;
    t.eq([now.description, now.alternate_greetings.length, now.tags.join()], ["A clockmaker who lost her hand in the fire.", 2, "victorian,inventor"],
      "once the card is read again, the save keeps the front end's change and adds the vault's");
    t.eq(res.sig, await V.byteSignature(new File([fsys.get("ada.png")], "ada.png")), "the save gives back the file's new signature");
    let second = null;
    try { await V.saveCardToFile(Object.assign({}, again.rec, { sig: res.sig }), now, { fields: { scenario: "A workshop at night." } }, [root], { keep: 5 }); } catch (e) { second = e; }
    t.ok(!second, "so a second save straight after the first isn't taken for a change made elsewhere", second && second.message);

    // The index has the card but not its text (it never made it into the cache).
    const bare = memFs("Library");
    bare.put("ada.png", pngOf(card()));
    const bareRoot = { id: "r", name: "Library", role: "library", handle: bare.handle };
    const rec = (await scanned(bare, bareRoot)).rec;
    await V.saveCardToFile(rec, undefined, { fields: { description: "A clockmaker, rewritten." } }, [bareRoot], { backup: false });
    const kept = (await V.parseCardBytes(bare.get("ada.png"), "ada.png")).data;
    t.eq([kept.name, kept.description, kept.first_mes, kept.personality, kept.tags.join(), kept.alternate_greetings.length],
      ["Ada", "A clockmaker, rewritten.", "You're late.", "Dry.", "victorian", 1],
      "a save with no cached text takes every other field from the file, instead of writing them blank");

    // A stale copy of the text in the index can't undo a field either: only what was edited is written.
    const stale = memFs("Library");
    stale.put("ada.png", pngOf(card({ scenario: "A workshop, rebuilt." })));
    const staleRoot = { id: "r", name: "Library", role: "library", handle: stale.handle };
    await V.saveCardToFile({ id: "r:ada.png", rootId: "r", rel: "ada.png", dir: "", file: "ada.png", ext: "png" },
      (await V.parseCardBytes(pngOf(card()), "ada.png")).data, { fields: { personality: "Wry." } }, [staleRoot], { backup: false });
    const merged = (await V.parseCardBytes(stale.get("ada.png"), "ada.png")).data;
    t.eq([merged.scenario, merged.personality], ["A workshop, rebuilt.", "Wry."], "fields the save doesn't change are always the file's own");
  }

  console.log("\na writable folder inside a Reference one can be saved to, backups and all");
  {
    const v3 = V.newCardPayload({ name: "Ada", description: "A clockmaker.", first_mes: "You're late." });
    const fsys = memFs("Shared");
    fsys.put("mine/ada.png", V.writeCardIntoPng(PNG_1PX, v3, V.buildV2Payload(v3)));
    const root = { id: "r", name: "Shared", role: "reference", handle: fsys.handle };
    const roles = { "r::mine": "library" };
    V.setFolderRolesNow(roles);
    try {
      t.eq(V.referenceFolderError(root, "mine", roles), "", "the folder itself may be written to");
      t.eq(V.referenceFolderError(root, "_vault backups/mine", roles), "", "and so may its backups folder");
      t.ok(/Reference/.test(V.referenceFolderError(root, "_vault backups/theirs", roles)) && /Reference/.test(V.referenceFolderError(root, "_vault backups", roles)),
        "the backups of a Reference folder stay off limits");
      const rec = { id: "r:mine/ada.png", rootId: "r", rel: "mine/ada.png", dir: "mine", file: "ada.png", ext: "png" };
      const body = (await V.parseCardBytes(fsys.get("mine/ada.png"), "ada.png")).data;
      const res = await V.saveCardToFile(rec, body, { fields: { description: "A clockmaker, edited." } }, [root], { keep: 5 });
      t.ok(/^Shared\/_vault backups\/mine\/ada \d{8}-\d{6}\.png$/.test(res.backupPath), "Save to card works there, with its backup beside the others", res.backupPath);
      t.eq((await V.parseCardBytes(fsys.get("mine/ada.png"), "ada.png")).data.description, "A clockmaker, edited.", "and the card has the change");
    } finally { V.setFolderRolesNow({}); }
  }

  console.log("\na move checks every byte of the copy");
  {
    const big = new Uint8Array(600 * 1024);
    for (let i = 0; i < big.length; i++) big[i] = i & 255;
    const src = memFs("Inbox"), dst = memFs("Library");
    src.put("big.png", big);
    // A destination that damages the middle of what it's given: past where a sampled signature looks.
    const real = dst.handle.getFileHandle;
    dst.handle.getFileHandle = async function (name, o) {
      const fh = await real.call(this, name, o);
      const open = fh.createWritable;
      fh.createWritable = async function () {
        const w = await open.call(this);
        const close = w.close;
        w.close = async function () { await close.call(this); fh._n.bytes[300 * 1024] ^= 0xff; };
        return w;
      };
      return fh;
    };
    const rec = { id: "s:big.png", rootId: "s", rel: "big.png", dir: "", file: "big.png", name: "big" };
    let err = null;
    try { await V.moveCardTo(rec, { id: "s", name: "Inbox", role: "inbox", handle: src.handle }, { id: "d", name: "Library", role: "library", handle: dst.handle }, ""); } catch (e) { err = e; }
    t.ok(err && /content mismatch/.test(err.message) && /source left untouched/.test(err.message), "a copy damaged in the middle of a big file is caught", err && err.message);
    t.ok(src.get("big.png") && V.sameBytes(src.get("big.png"), big), "and the original stays where it was");
  }

  console.log("\ncards that read alike");
  {
    const base = "Ada is a clockmaker who keeps a narrow workshop by the harbour. She repairs watches for sailors and builds automata in the back room when the tide is out. " +
      "She is dry, patient and exact, and hates being kept waiting. Her left hand is brass from the wrist down, the work of her own bench. " +
      "The town thinks her strange, and she lets it, because strange people are left alone to work. She keeps a ledger of every promise made to her.";
    const sigOf = (text) => V.minHashSignature(V.textShingles(text));
    const card = (id, fp, text) => ({ id, fp, sig: sigOf(text) });
    const rework = base.replace("narrow workshop", "cramped workshop").replace("dry, patient and exact", "dry, patient and precise") + " Lately she has taken an apprentice.";
    const other = "Bram keeps the lighthouse at the end of the northern breakwater. He is slow to speak and quick to notice weather. He has not left the rock in eleven years, " +
      "and the supply boat brings him books that he reads aloud to the lamp. Gulls nest in the gallery and he knows each of them by the way it lands.";

    t.ok(V.signatureSimilarity(sigOf(base), sigOf(base)) === 1, "a text is wholly like itself");
    const alike = V.signatureSimilarity(sigOf(base), sigOf(rework)), unlike = V.signatureSimilarity(sigOf(base), sigOf(other));
    t.ok(alike >= V.SIMILAR_MIN && alike < 1, "a reworked card still shares most of its wording with the original", alike);
    t.ok(unlike < 0.15, "a different card shares next to none", unlike);
    t.eq(V.textShingles("Too short to say anything."), null, "a card with only a few words isn't compared at all");
    t.ok(V.signatureSimilarity(sigOf(base), sigOf(base.toUpperCase().replace(/\./g, " !! "))) === 1, "capitals and punctuation make no difference");
    t.ok(V.signatureSimilarity(sigOf(base), sigOf(base.replace(/Ada/g, "{{char}}").replace(/She/g, "{{char}}"))) > 0.5, "nor much, a name swapped for a placeholder");
    t.eq(V.similarityText({ description: "d", personality: "p", scenario: "s", first_mes: "f", creator_notes: "ignored" }), "d\np\ns\nf", "cards are compared by what they say about the character");

    const groups = V.similarGroups([card("a", "fp-a", base), card("b", "fp-b", rework), card("c", "fp-c", other), card("a2", "fp-a", base)]);
    t.eq(groups.length, 1, "the original and its rework make one group; the unrelated card is in none");
    t.eq(groups[0].ids.slice().sort(), ["a", "a2", "b"], "an exact copy of the original joins it there, through the rework");
    t.ok(groups[0].score >= V.SIMILAR_MIN && groups[0].score <= 1, "with how alike they are", groups[0].score);
    t.eq(V.similarGroups([card("a", "fp-a", base), card("a2", "fp-a", base)]).length, 0, "two copies of one card are duplicates already, not a group of similar cards");
    t.eq(V.similarGroups([card("a", "fp-a", base), card("c", "fp-c", other)]).length, 0, "and unlike cards make no group");
    t.eq(V.similarGroups([]).length, 0, "nor does an empty library");

    // Thousands of cards: found through their signatures, not by comparing each with every other.
    const rnd = (() => { let x = 12345; return () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x; }; })();
    const vocab = Array.from({ length: 4000 }, (_, i) => "w" + i);
    const many = Array.from({ length: 3000 }, (_, i) => card("n" + i, "fp" + i, Array.from({ length: 150 }, () => vocab[rnd() % vocab.length]).join(" ")));
    many.push(card("x1", "fpx1", base), card("x2", "fpx2", rework));
    const t0 = Date.now();
    const found = V.similarGroups(many);
    t.ok(Date.now() - t0 < 5000, "3,000 cards are compared in a moment", (Date.now() - t0) + " ms");
    t.eq(found.map((g) => g.ids.slice().sort().join()), ["x1,x2"], "and the one pair that reads alike is the only group found");
  }

  console.log("\nclearing Version drift brings the older versions' notes, tags, flags and rating");
  {
    const keeper = { fingerprint: "new", notes: "Main notes.", vaultTags: ["Fantasy"], rating: 3, fields: { description: "unsaved" } };
    const older1 = { fingerprint: "old1", notes: "Found on a forum.", vaultTags: ["fantasy", "Favourite pick"], flags: [{ key: "review", note: "check tone", at: 1 }], rating: 5,
      fields: { name: "an unsaved edit" }, tags: ["card tag"], aiProposal: { fields: { description: "x" } }, sent: { st: { sig: "s" } } };
    const older2 = { fingerprint: "old2", notes: "Main notes.", favorite: true };
    const plan = V.versionCarryPlan(keeper, [older1, older2, null, { fingerprint: "old3", fields: { name: "only an edit" } }], 100);
    t.eq(plan.from, 2, "two older versions hold something to bring; one with only an unsaved edit doesn't count");
    t.eq(plan.kinds, ["notes", "tags", "flags", "rating"], "and it says what comes: notes, tags, flags and rating");
    t.eq(plan.patch.vaultTags, ["Fantasy", "Favourite pick"], "vault tags are pooled, without a second \"fantasy\"");
    t.ok(plan.patch.notes.indexOf("Main notes.") === 0 && plan.patch.notes.indexOf("Found on a forum.") > 0 && plan.patch.notes.split("Main notes.").length === 2,
      "notes are joined, the same note not twice", plan.patch.notes);
    t.ok(plan.patch.rating === 5 && plan.patch.favorite === true && plan.patch.flags.length === 1, "the higher rating, either favourite, and the flags come along");
    t.eq(Object.keys(plan.patch).sort(), ["favorite", "flags", "notes", "rating", "vaultTags"],
      "nothing else moves: no unsaved field edits, card tags, proposals or sent marks");
    t.eq(V.versionCarryPlan(keeper, [{ fingerprint: "o", fields: { a: 1 } }, undefined], 1), null, "older versions with nothing of their own: nothing to ask");
    t.eq(V.versionCarryText([plan]), "Bring notes, tags, flags and rating from 2 older versions to the one you keep", "the box's words");
    t.eq(V.versionCarryText([{ kinds: ["notes"], from: 1 }]), "Bring notes from 1 older version to the one you keep", "in the singular too");
  }

  console.log("\nFind similar cards uses the wording signatures kept at scan");
  {
    const base = "Ada is a clockmaker who keeps a narrow workshop by the harbour. She repairs watches for sailors and builds automata in the back room when the tide is out. " +
      "She is dry, patient and exact, and hates being kept waiting. Her left hand is brass from the wrist down, the work of her own bench. " +
      "The town thinks her strange, and she lets it, because strange people are left alone to work. She keeps a ledger of every promise made to her.";
    const rework = base.replace("narrow workshop", "cramped workshop").replace("dry, patient and exact", "dry, patient and precise") + " Lately she has taken an apprentice.";
    const other = "Bram keeps the lighthouse at the end of the northern breakwater. He is slow to speak and quick to notice weather. He has not left the rock in eleven years, " +
      "and the supply boat brings him books that he reads aloud to the lamp. Gulls nest in the gallery and he knows each of them by the way it lands.";
    const scan = async (rel, name, description) => {
      const bytes = new TextEncoder().encode(JSON.stringify(V.newCardPayload({ name, description, first_mes: "Hello." })));
      const out = await V.processCardFile({ id: "r" }, { rel, dir: "", file: rel, ext: "json" }, new File([bytes], rel, { lastModified: 1 }));
      return { rec: out.rec, body: out.body.__val };
    };
    const cards = [await scan("a.json", "Ada", base), await scan("b.json", "Ada (new)", rework), await scan("c.json", "Bram", other), await scan("s.json", "Tiny", "Too short.")];
    // Changed outside the vault and scanned again: its stored signature follows the new text.
    cards[1] = await scan("b.json", "Ada (new)", rework + " She has started to forget faces.");
    const fromText = cards.map((c) => c.body).map((b, i) => ({ id: cards[i].rec.id, fp: cards[i].rec.fp, runs: V.textShingles(V.similarityText(b)) }))
      .filter((x) => x.runs).map((x) => ({ id: x.id, fp: x.fp, sig: V.minHashSignature(x.runs) }));
    const stored = V.similarItemsFromRecords(cards.map((c) => c.rec));
    const groupsOf = (items) => V.similarGroups(items).map((g) => g.ids.slice().sort().join() + "@" + g.score.toFixed(4));
    t.eq(groupsOf(stored.items), groupsOf(fromText), "the stored signatures give the same groups, and scores, as working them out from each card's text");
    t.eq(groupsOf(stored.items).length, 1, "(the original and its rework, changed outside since, make one group)");
    t.ok(stored.short === 1 && stored.needText.length === 0, "a card too short to compare is counted as such, without reading anything");
    const old = Object.assign({}, cards[2].rec); delete old.simSig;
    const mixed = V.similarItemsFromRecords([cards[0].rec, old, Object.assign({}, cards[1].rec, { inTrash: true })], (r) => r.inTrash);
    t.ok(mixed.needText.length === 1 && mixed.needText[0] === old.id && mixed.items.length === 1, "a card indexed before signatures were kept has its text read instead, and a trashed one is left out");
  }

  console.log("\nrenaming card files from a pattern");
  {
    const rec = (file, name, creator, more) => Object.assign({ id: "r:" + file, rootId: "r", dir: "", rel: file, file, ext: file.split(".").pop(), ok: true, name, creator: creator || "", version: "", spec: "v3", tags: [], mtime: 0 }, more || {});
    const ada = rec("download (3).png", "Ada Clockmaker", "someone", { version: "2", tags: ["victorian"] });
    t.eq(V.renameBase("{creator} - {name}", ada), "someone - Ada Clockmaker", "a pattern names a file after its card");
    t.eq(V.renameBase("{name} v{version} [{tag}] ({spec})", ada), "Ada Clockmaker v2 [victorian] (v3)", "with its version, first tag and format");
    const bare = rec("x.png", "Lune", "");
    t.eq([V.renameBase("{creator} - {name}", bare), V.renameBase("{name} ({creator})", bare), V.renameBase("{name} v{version}", bare)], ["Lune", "Lune", "Lune"],
      "a card with no creator or version doesn't come out as \" - Lune\", \"Lune ()\" or \"Lune v\"");
    t.eq([V.renameBase("{name}", rec("x.png", "What? A/B: \"C\"", "")), V.renameBase("{name}", rec("x.png", "CON", "")), V.renameBase("{nonsense}", bare), V.renameBase("", bare)],
      ["What_ A_B_ _C_", "_CON", "{nonsense}", "card"], "characters a file name can't have are replaced, a device name is avoided, and an unknown {word} stays as typed");
    // The tidying of an empty {version} or {creator} is for what the pattern
    // adds around them, never for the card's own words.
    t.eq([V.renameBase("{name}", rec("x.png", "Alien v Predator", "")), V.renameBase("{name} v{version}", rec("x.png", "Kramer v Kramer", "")),
      V.renameBase("{name} ({creator})", rec("x.png", "Ada (the elder)", "")), V.renameBase("{name} - {creator}", rec("x.png", "Lune - Moon - Tide", ""))],
      ["Alien v Predator", "Kramer v Kramer", "Ada (the elder)", "Lune - Moon - Tide"], "a card's own name comes through whole: its \"v\", brackets and dashes too");

    const lib = [ada, rec("Bram.png", "Bram Lighthouse", "tidewriter"), rec("bram2.png", "Bram Lighthouse", "tidewriter"), rec("Cora.json", "Cora", ""), rec("someone - Dora.png", "Dora", "someone"),
      rec("broken.png", "broken", "", { ok: false }), rec("locked.png", "Eve", "x", { rootId: "ref", id: "ref:locked.png" }), rec("tidewriter - bram lighthouse.png", "Other", "z", { id: "r:other" })];
    const plan = V.planRename(lib.slice(0, 7), "{creator} - {name}", lib, (r) => (r.rootId === "ref" ? "reference" : ""));
    const row = (file) => plan.find((p) => p.from === file);
    t.eq([row("download (3).png").to, row("download (3).png").action], ["someone - Ada Clockmaker.png", "rename"], "each card is given its new name, keeping its file type");
    t.eq([row("Bram.png").to, row("bram2.png").to], ["tidewriter - Bram Lighthouse (2).png", "tidewriter - Bram Lighthouse (3).png"],
      "a name another file in the folder already has (in any case), or an earlier card in the plan took, gets a number");
    t.eq([row("Cora.json").to, row("someone - Dora.png").action], ["Cora.json", "same"], "a card already named that is left alone");
    t.ok(row("broken.png").action === "skip" && /not readable/.test(row("broken.png").why) && row("locked.png").action === "skip" && /Reference/.test(row("locked.png").why),
      "a file that isn't a card, or is in a read-only folder, is skipped, saying why");
    t.eq(V.planRename([rec("ada.png", "Ada", "")], "{name}", [], null)[0].action, "same", "a name that differs only in its capitals counts as the same name");

    // The rename itself, on a folder that ignores case.
    const fsys = memFs("Library");
    const bytes = V.solidPng(4, 4, [1, 2, 3]);
    fsys.put("people/download.png", bytes);
    fsys.put("people/taken.png", V.solidPng(4, 4, [9, 9, 9]));
    const root = { id: "r", name: "Library", role: "library", handle: fsys.handle };
    const file = { id: "r:people/download.png", rootId: "r", dir: "people", rel: "people/download.png", file: "download.png", ext: "png", name: "Ada" };
    const done = await V.renameCardFile(file, root, "someone - Ada.png");
    t.ok(!done.skipped && done.name === "someone - Ada.png" && fsys.get("people/download.png") === null && V.sameBytes(fsys.get("people/someone - Ada.png"), bytes),
      "the file is there under its new name, byte for byte, and gone under the old one");
    const second = await V.renameCardFile(Object.assign({}, file, { file: "someone - Ada.png", rel: "people/someone - Ada.png" }), root, "TAKEN.png");
    t.ok(second.name === "TAKEN (2).png" && fsys.get("people/taken.png") && V.sameBytes(fsys.get("people/TAKEN (2).png"), bytes), "a name a different file has is never written over: the renamed file gets a number");
    t.ok((await V.renameCardFile(Object.assign({}, file, { file: "TAKEN (2).png" }), root, "taken (2).png")).skipped, "the same name in other capitals is no rename");
    const refused = async (fn) => { try { await fn(); return ""; } catch (e) { return e.message; } };
    t.ok(/file's type/.test(await refused(() => V.renameCardFile(Object.assign({}, file, { file: "TAKEN (2).png" }), root, "ada.json"))), "a rename can't change the file's type");
    V.setFolderRolesNow({ "r::people": "reference" });
    try { t.ok(/Reference folder/.test(await refused(() => V.renameCardFile(Object.assign({}, file, { file: "TAKEN (2).png" }), root, "ada.png"))), "and nothing is renamed in a Reference folder"); }
    finally { V.setFolderRolesNow({}); }
  }

  console.log("\nlorebook checks");
  {
    const e = (keys, content, more) => Object.assign({ keys, secondaryKeys: [], content, comment: "", enabled: true, constant: false, selective: false, insertionOrder: 0 }, more || {});
    const cardText = "Ada keeps a workshop by the harbour. The Engine hums under the floor.";
    const lb = { tokenBudget: 20, entries: [
      e(["engine"], "The engine is older than the town."),                 // 1: its key is in the card's text
      e(["gull", "tern"], "Seabirds nest in the rafters."),                // 2: no key anywhere: only the chat brings it in
      e([], "Never reachable."),                                           // 3: no keys, not always on
      e([], "Always here.", { constant: true }),                           // 4: always on, so no keys needed
      e(["Engine", "boiler"], "The boiler feeds the engine."),             // 5: shares "engine" with 1
      e(["rafters"], "The rafters are oak."),                              // 6: its key is in entry 2's text
      e(["/har(bour|bor)/i"], "The harbour freezes in winter."),           // 7: a regex key that matches the card
      e(["/un(closed/"], "Broken key."),                                   // 8: a regex that isn't one
      e(["oak"], ""),                                                      // 9: on, but empty
      e(["x"], "Seabirds nest in the rafters."),                           // 10: the same text as 2
      e(["ghost"], "Turned off.", { enabled: false }),                     // 11: off
    ] };
    const res = V.lorebookChecks(lb, cardText);
    const of = (kind) => res.notes.filter((n) => n.kind === kind);
    t.eq(of("nokeys")[0].entries, [3], "an entry with no keys that isn't always on is flagged: nothing can bring it in (an always-on one is fine)");
    t.eq(of("badregex")[0].entries, [8], "so is a key written as a regular expression that isn't a valid one");
    t.eq(of("empty")[0].entries, [9], "and an entry that's on but has no text");
    t.eq(of("duplicate")[0].entries, [2, 10], "two entries with the same text are named together");
    t.eq(of("shared").map((n) => n.entries), [[1, 5]], "a key two entries share is noted, in any case, with both entries");
    t.eq(of("silent")[0].entries, [2, 8, 10], "entries whose keys appear nowhere in the card's text or another entry are listed: only the chat can bring them in");
    t.ok(of("silent")[0].entries.indexOf(1) < 0 && of("silent")[0].entries.indexOf(6) < 0 && of("silent")[0].entries.indexOf(7) < 0,
      "not one whose key is in the card's text, in another entry's text, or matched by its regex");
    t.eq(of("off")[0].entries, [11], "entries turned off are counted, and take no part in the rest");
    t.ok(res.tokens.budget === 20 && res.tokens.always === 3 && res.tokens.all > 20 && of("budget").length === 1 && of("budget")[0].level === "info",
      "the budget note says when everything at once wouldn't fit", res.tokens);
    t.ok(res.notes.every((n) => n.level === "warn" || n.level === "info") && res.notes.filter((n) => n.level === "warn").length === 4, "four of the notes are things to fix; the rest are things to know");
    const self = V.lorebookChecks({ entries: [e(["moon"], "The moon is bright tonight.")] }, "A card about the sea.");
    t.eq(self.notes.filter((n) => n.kind === "silent")[0].entries, [1], "an entry's own text doesn't count: it can't bring itself in");
    const clean = V.lorebookChecks({ entries: [e(["sea"], "The sea is cold."), e([], "Always.", { constant: true })] }, "A card about the sea.");
    t.eq([clean.notes.length, clean.tokens.budget], [0, 0], "a tidy book has nothing to note");
    t.eq(V.lorebookChecks(null, "x").notes.length, 0, "and no book at all is no trouble");
    const big = { entries: Array.from({ length: 2000 }, (_, i) => e(["key" + i], "Entry number " + i + " mentions key" + ((i + 1) % 2000) + ".")) };
    const t0 = Date.now();
    V.lorebookChecks(big, "nothing relevant");
    t.ok(Date.now() - t0 < 4000, "a 2,000-entry book is checked quickly", (Date.now() - t0) + " ms");
    t.ok(V.loreKeyTest("/Gulls?/")("two Gulls", "two gulls") && !V.loreKeyTest("/Gulls?/")("two gulls", "two gulls") && V.loreKeyTest("GULL")("x", "a gull") && V.loreKeyTest("") === null,
      "a plain key matches in any case; a regex key matches as written");
  }

  console.log("\na greeting as a front end shows it");
  {
    const names = { char: "Ada", user: "Jeb" };
    t.eq(V.fillPlaceholders("{{char}} looks at {{user}}. <BOT> nods to <USER>, and {{ Char }} smiles.", names), "Ada looks at Jeb. Ada nods to Jeb, and Ada smiles.",
      "{{char}} and {{user}} become the names, in any case, and so do the older <BOT> and <USER>");
    t.eq(V.fillPlaceholders("One.{{// a note to self}} Two.{{noop}}{{newline}}Three.", names), "One. Two.\nThree.", "comments and placeholders that stand for nothing are taken out; {{newline}} is a line break");
    t.eq(V.fillPlaceholders("  Hello.  {{trim}}  ", names), "Hello.", "{{trim}} trims");
    t.eq(V.fillPlaceholders("A {{random:red,green,blue}} door and a {{pick::oak::elm}} table.", names), "A red door and a oak table.", "a {{random}} or {{pick}} shows its first choice");
    t.eq(V.fillPlaceholders("It is {{time}}, {{char}}.", names), "It is {{time}}, Ada.", "anything else in braces is left as written, for the front end");
    t.eq(V.placeholdersLeft("It is {{time}} on {{date}}; {{time}} again."), ["{{time}}", "{{date}}"], "and those are listed once each");
    t.eq(V.fillPlaceholders("{{user}}", { char: "$& and $1", user: "$`x" }), "$`x", "a name with a dollar sign in it is only a name");
    t.eq([V.fillPlaceholders(null, names), V.fillPlaceholders("{{char}}", null)], ["", "Character"], "no text is no text, and no names are stand-ins");
  }

  console.log("\na card's history: what changed, its backups, and going back to one");
  {
    const card = (over) => V.newCardPayload(Object.assign({ name: "Ada", description: "A clockmaker.", personality: "Dry.", first_mes: "You're late.", tags: ["victorian"] }, over || {}));
    const pngOf = (c) => V.writeCardIntoPng(PNG_1PX, c, V.buildV2Payload(c));
    const bodyOf = async (bytes) => (await V.parseCardBytes(bytes, "ada.png")).data;

    const v1 = await bodyOf(pngOf(card()));
    const v2c = card({ description: "A clockmaker who lost her hand.", tags: ["victorian", "inventor"] });
    v2c.data.alternate_greetings = ["Mind the gears."];
    const v2 = await bodyOf(pngOf(v2c));
    const ch = V.cardChanges(v1, v2);
    t.eq(ch.map((c) => c.label), ["Description", "Tags", "Alternate greetings"], "two versions of a card are compared part by part, and only the parts that differ are listed");
    t.eq([ch[0].before, ch[0].after, ch[1].after], ["A clockmaker.", "A clockmaker who lost her hand.", "victorian, inventor"], "each with its text before and after");
    t.eq(V.cardChanges(v1, await bodyOf(pngOf(card()))).length, 0, "the same card twice differs in nothing");

    // A front end changing only the Character's Note, creator, version or
    // nickname is a change; one rewriting its own keys in the extensions isn't
    // enough on its own to mark the card.
    const withExt = (ext, over) => { const c = card(over); c.data.extensions = ext; return c; };
    const base = await bodyOf(pngOf(withExt({ depth_prompt: { prompt: "Ada never lies.", depth: 4, role: "system" }, fav: false, talkativeness: "0.5" })));
    const noted = await bodyOf(pngOf(withExt({ depth_prompt: { prompt: "Ada lies to strangers.", depth: 4, role: "system" }, fav: false, talkativeness: "0.5" })));
    const n = V.cardChanges(base, noted);
    t.ok(n.length === 1 && n[0].label === "Character's Note" && /lies to strangers/.test(n[0].after) && V.marksChanged(n),
      "a changed Character's Note is a change, shown with its text, and marks the card");
    const meta = await bodyOf(pngOf(withExt({ depth_prompt: { prompt: "Ada never lies.", depth: 4, role: "system" }, fav: false, talkativeness: "0.5" },
      { creator: "someone else" })));
    t.ok(V.cardChanges(base, meta).map((c) => c.label).join() === "Creator" && V.marksChanged(V.cardChanges(base, meta)), "so is a new creator");
    const rewritten = await bodyOf(pngOf(withExt({ talkativeness: 0.5, fav: false, depth_prompt: { role: "system", depth: 4, prompt: "Ada never lies." } })));
    t.eq(V.cardChanges(base, rewritten).length, 0, "the same extensions in another order, with \"0.5\" written as 0.5, are no change at all");
    const favd = await bodyOf(pngOf(withExt({ depth_prompt: { prompt: "Ada never lies.", depth: 4, role: "system" }, fav: true, talkativeness: "0.5" })));
    const f = V.cardChanges(base, favd);
    t.ok(f.length === 1 && f[0].label === "Other card data" && f[0].minor && !V.marksChanged(f),
      "a front end's own key changing shows as Other card data, but doesn't mark the card on its own");
    t.eq(V.cardDataText({ b: ["2", 1], a: { d: 1, c: "x" } }), V.cardDataText({ a: { c: "x", d: 1 }, b: [2, "1"] }), "card data compares with its keys in order and numbers as numbers");
    t.ok(V.cardCompareParts(v1).some((p) => p.key === "lorebook") && V.prevBodyKey("r:a.png") !== "r:a.png", "the lorebook is one of the parts, and the earlier text has a key of its own");

    const names = ["ada 20261101-090000.png", "ada 20261103-101500.png", "ada 20261103-101500 (2).png", "adam 20261102-000000.png", "ada.png", "ada 20261102-120000.json", "ADA 20261104-080000.PNG"];
    t.eq(V.cardBackupsOf(names, "ada.png").map((b) => b.name), ["ADA 20261104-080000.PNG", "ada 20261103-101500 (2).png", "ada 20261103-101500.png", "ada 20261101-090000.png"],
      "a card's backups are picked out by name, newest first: not another card's, and not another format's");
    t.eq(new Date(V.backupStampTime("20261107-090503")).getHours() + ":" + new Date(V.backupStampTime("20261107-090503")).getMinutes(), "9:5", "a backup's stamp is its date and time");
    t.eq(V.backupStampTime("nonsense"), 0, "and nothing, when it isn't one");

    // A card saved twice, then taken back to how it first was.
    const fsys = memFs("Library");
    fsys.put("people/ada.png", pngOf(card()));
    const root = { id: "r", name: "Library", role: "library", handle: fsys.handle };
    const rec = { id: "r:people/ada.png", rootId: "r", rel: "people/ada.png", dir: "people", file: "ada.png", ext: "png", name: "Ada" };
    t.eq(await V.listCardBackups(rec, root), [], "a card never saved has no backups");
    const original = fsys.get("people/ada.png");
    await V.saveCardToFile(rec, v1, { fields: { description: "First edit." } }, [root], { keep: 5 });
    const list1 = await V.listCardBackups(rec, root);
    t.ok(list1.length === 1 && list1[0].size === original.length && list1[0].at > 0, "Save to card leaves a backup, which is listed with its size and time", list1);
    const got = await V.readCardBackup(rec, root, list1[0].name);
    t.ok(got.parsed.ok && got.parsed.data.description === "A clockmaker." && V.sameBytes(got.bytes, original), "the backup holds the card as it was");
    t.eq(V.cardChanges(got.parsed.data, await bodyOf(fsys.get("people/ada.png"))).map((c) => c.label), ["Description"], "and comparing it with the card now shows what the save changed");

    const edited = fsys.get("people/ada.png");
    const res = await V.restoreCardBackup(rec, root, list1[0].name, { backup: true });
    t.ok(!res.same && V.sameBytes(fsys.get("people/ada.png"), original) && res.data.description === "A clockmaker.", "restoring puts the backup's bytes back as the card's file");
    const list2 = await V.listCardBackups(rec, root);
    t.ok(list2.length === 2 && /^Library\/_vault backups\/people\/ada \d{8}-\d{6}( \(2\))?\.png$/.test(res.backupPath), "and first keeps the file as it was, so going back can be undone", res.backupPath);
    t.ok((await Promise.all(list2.map((b) => V.readCardBackup(rec, root, b.name)))).some((b) => V.sameBytes(b.bytes, edited)), "that copy is the edited card");
    t.ok(res.sig === await V.byteSignature(new File([original], "ada.png")), "the restore gives back the file's signature");
    t.ok((await V.restoreCardBackup(rec, root, list1[0].name, {})).same, "restoring what the file already is changes nothing");

    const refused = async (fn) => { try { await fn(); return ""; } catch (e) { return e.message; } };
    t.ok(/isn't a backup of this card/.test(await refused(() => V.restoreCardBackup(rec, root, "../ada.png", {}))) &&
      /isn't a backup of this card/.test(await refused(() => V.readCardBackup(rec, root, "bram 20261101-090000.png"))), "only this card's own backups can be read or put back");
    fsys.put("_vault backups/people/ada 20200101-000000.png", new Uint8Array([1, 2, 3]));
    t.ok(/can't be read as a card/.test(await refused(() => V.restoreCardBackup(rec, root, "ada 20200101-000000.png", {}))) && V.sameBytes(fsys.get("people/ada.png"), original),
      "a backup that isn't a card any more is refused, and the card is left alone");
    V.setFolderRolesNow({ "r::people": "reference" });
    try {
      t.ok(/Reference folder/.test(await refused(() => V.restoreCardBackup(rec, root, list1[0].name, {}))), "and nothing is put back into a Reference folder");
    } finally { V.setFolderRolesNow({}); }
  }

  console.log("\nanother file put in a card's place, keeping the card");
  {
    const pic = (rgb) => V.solidPng(8, 8, rgb);
    const card = (over) => V.newCardPayload(Object.assign({ name: "Ada", description: "A clockmaker.", first_mes: "You're late." }, over || {}));
    const pngOf = (c, rgb) => V.writeCardIntoPng(pic(rgb || [200, 0, 0]), c, V.buildV2Payload(c));
    const jsonOf = (c) => new TextEncoder().encode(JSON.stringify(c));
    const hex = (b) => Buffer.from(b).toString("hex");
    const current = pngOf(card(), [200, 0, 0]);
    const newer = pngOf(card({ description: "A clockmaker who lost her hand." }), [0, 0, 200]);

    let r = await V.cardReplacementBytes(current, "ada.png", newer, "Ada (from SillyTavern).png");
    t.ok(r.how === "as-is" && V.sameBytes(r.bytes, newer) && r.parsed.data.description === "A clockmaker who lost her hand.", "a PNG for a PNG goes in as it is, picture and all");
    r = await V.cardReplacementBytes(current, "ada.png", jsonOf(card({ description: "From a JSON." })), "ada.json");
    t.ok(r.how === "text" && r.parsed.data.description === "From a JSON." && hex(V.pngWithoutCard(r.bytes)) === hex(V.pngWithoutCard(current)),
      "a JSON card brings its text into the PNG, which keeps its own picture");
    {
      // A .charx's picture is a file its card names in its asset list. A JSON
      // card from a front end names none, or names its own (ccdefault:, a web
      // address), so the file's own list has to stay, or the picture is lost.
      global.JSZip = global.JSZip || require("../lib/jszip.min.js");
      const icon = "embeded://assets/icon/images/main.png";
      const z = new JSZip();
      z.file("assets/icon/images/main.png", pic([0, 160, 0]));
      z.file("card.json", JSON.stringify(Object.assign(card(), { data: Object.assign(card().data, { assets: [{ type: "icon", uri: icon, name: "main", ext: "png" }] }) })));
      const charx = await z.generateAsync({ type: "uint8array" });
      const picturesOf = async (b) => (await V.cardPictures(b, "ada.charx")).pictures.map((p) => p.key).join();
      t.eq(await picturesOf(charx), icon, "(the .charx starts with its picture)");
      r = await V.cardReplacementBytes(charx, "ada.charx", jsonOf(card({ description: "From a JSON." })), "ada.json");
      t.ok(r.how === "text" && r.parsed.data.description === "From a JSON." && (await picturesOf(r.bytes)) === icon,
        "a JSON card with no asset list brings its text into a .charx, which keeps its own picture");
      const web = { type: "emotion", uri: "https://example.com/happy.png", name: "happy", ext: "png" };
      const listed = Object.assign(card({ description: "Listed." }), {});
      listed.data.assets = [{ type: "icon", uri: "ccdefault:", name: "main", ext: "png" }, web];
      r = await V.cardReplacementBytes(charx, "ada.charx", jsonOf(listed), "ada.json");
      t.ok((await picturesOf(r.bytes)) === icon && JSON.stringify(r.parsed.raw.data.assets.map((a) => a.uri)) === JSON.stringify([icon, web.uri]),
        "a JSON card's own list keeps the .charx's picture too, and adds what it names on the web");
    }
    {
      // A front end that only knows V2 fields sends the card back without the V3 ones.
      const v3 = card();
      Object.assign(v3.data, { nickname: "Addie", source: ["https://example.com/ada"], group_only_greetings: ["Hello, all of you."], creation_date: 1600000000,
        creator_notes_multilingual: { fr: "Une horlogère." } });
      const full = V.writeCardIntoPng(pic([200, 0, 0]), v3, V.buildV2Payload(v3));
      const v2 = V.buildV2Payload(card({ description: "Back from a V2 front end." }));
      delete v2.data.creation_date;
      const v2png = V.writeCardIntoPng(pic([0, 0, 200]), v2, v2);
      t.ok(!("nickname" in v2.data) && !("source" in v2.data), "(the V2 card has no nickname or source key)");
      r = await V.cardReplacementBytes(full, "ada.png", v2png, "Ada (V2).png");
      const d3 = r.parsed.raw.data;
      t.eq(r.kept, ["Nickname", "Source", "Group-only greetings", "Creation date", "Creator notes in other languages"], "a V2 card for a V3 one keeps the fields it has no key for, named as the Fields tab names them");
      t.ok(r.how === "as-is-kept" && d3.nickname === "Addie" && d3.source[0] === "https://example.com/ada" && d3.group_only_greetings[0] === "Hello, all of you." &&
        d3.creation_date === 1600000000 && d3.creator_notes_multilingual.fr === "Une horlogère." && d3.description === "Back from a V2 front end.",
        "they're written into the new file, beside its own text", JSON.stringify(d3).slice(0, 200));
      t.eq(hex(V.pngWithoutCard(r.bytes)), hex(V.pngWithoutCard(v2png)), "and the new file keeps its own picture: only its card text is written again");
      const emptied = card({ description: "Nickname cleared." });
      emptied.data.nickname = "";
      r = await V.cardReplacementBytes(full, "ada.png", V.writeCardIntoPng(pic([0, 0, 200]), emptied, V.buildV2Payload(emptied)), "ada2.png");
      t.ok(r.kept.indexOf("Nickname") < 0 && r.parsed.raw.data.nickname === "", "a nickname key that's there but empty still clears it: that's the file's choice");
      const whole = card({ description: "Every field there." });
      Object.assign(whole.data, { nickname: "", source: [], group_only_greetings: [], creation_date: 1700000000, creator_notes_multilingual: {} });
      const wholePng = V.writeCardIntoPng(pic([0, 0, 200]), whole, V.buildV2Payload(whole));
      r = await V.cardReplacementBytes(full, "ada.png", wholePng, "same.png");
      t.ok(r.how === "as-is" && V.sameBytes(r.bytes, wholePng) && !r.kept.length, "a file with all those keys, even empty, still goes in as it is, byte for byte");
      r = await V.cardReplacementBytes(full, "ada.png", jsonOf(v2), "ada.json");
      t.ok(r.how === "text" && r.parsed.raw.data.nickname === "Addie" && r.kept.indexOf("Nickname") >= 0, "a V2 JSON card keeps them too");
      global.JSZip = global.JSZip || require("../lib/jszip.min.js");
      const zc = new JSZip();
      zc.file("card.json", JSON.stringify(v3));
      r = await V.cardReplacementBytes(await zc.generateAsync({ type: "uint8array" }), "ada.charx", jsonOf(v2), "ada.json");
      t.ok(r.parsed.raw.data.nickname === "Addie" && r.parsed.raw.data.source[0] === "https://example.com/ada", "and so does a .charx replaced by one");
    }
    r = await V.cardReplacementBytes(jsonOf(card()), "ada.json", newer, "ada.png");
    t.ok(r.how === "converted" && r.left === 1 && JSON.parse(new TextDecoder().decode(r.bytes)).data.description === "A clockmaker who lost her hand.",
      "a PNG for a JSON card is written as JSON, saying its picture couldn't come along");
    const refused = async (fn) => { try { await fn(); return ""; } catch (e) { return e.message; } };
    t.ok(/notes\.txt can't be read as a card/.test(await refused(() => V.cardReplacementBytes(current, "ada.png", new TextEncoder().encode("hello"), "notes.txt"))),
      "a file that isn't a card is refused, naming it");

    const fsys = memFs("Library");
    fsys.put("people/ada.png", current);
    const root = { id: "r", name: "Library", role: "library", handle: fsys.handle };
    const rec = { id: "r:people/ada.png", rootId: "r", rel: "people/ada.png", dir: "people", file: "ada.png", ext: "png", name: "Ada" };
    t.ok(V.sameBytes(await V.readCardFileNow(rec, root), current), "the card's file is read as it is now");
    const res = await V.replaceCardFileBytes(rec, root, newer, { backup: true, from: "Ada (from SillyTavern).png" });
    t.ok(!res.same && V.sameBytes(fsys.get("people/ada.png"), newer), "the new file is written in the card's place, under the card's own name");
    t.ok(!fsys.get("people/Ada (from SillyTavern).png"), "not beside it under its own name");
    const backups = await V.listCardBackups(rec, root);
    t.ok(backups.length === 1 && V.sameBytes((await V.readCardBackup(rec, root, backups[0].name)).bytes, current), "the file as it was is kept with the card's backups, so it can be put back");
    t.eq(res.sig, await V.byteSignature(new File([newer], "ada.png")), "and the replace gives back the new file's signature");
    t.ok((await V.replaceCardFileBytes(rec, root, newer, {})).same, "replacing a file with itself changes nothing");
    const again = await V.scanRoot(root, new Map([[rec.id, Object.assign({}, rec, { sig: "old", size: 1, mtime: 1, scanVersion: 1 })]]), { stop: false }, () => {});
    const after = again.records.find((x) => x.rel === "people/ada.png");
    t.ok(after && after.id === rec.id && after.descPreview === "A clockmaker who lost her hand.", "a rescan reads it as the same card, with its new text");
    V.setFolderRolesNow({ "r::people": "reference" });
    try {
      t.ok(/Reference folder/.test(await refused(() => V.replaceCardFileBytes(rec, root, current, {}))) && V.sameBytes(fsys.get("people/ada.png"), newer),
        "nothing is written into a Reference folder");
    } finally { V.setFolderRolesNow({}); }
  }

  console.log("\nReference folders are never written to");
  {
    const card = (name) => { const v3 = V.newCardPayload({ name }); return V.writeCardIntoPng(PNG_1PX, v3, V.buildV2Payload(v3)); };
    const refFs = memFs("Ref"), libFs = memFs("Lib");
    const ref = { id: "ref", name: "Ref", role: "reference", handle: refFs.handle };
    const lib = { id: "lib", name: "Lib", role: "library", handle: libFs.handle };
    refFs.put("Ada.png", card("Ada"));
    libFs.put("Kept/Bram.png", card("Bram"));
    libFs.put("Cora.png", card("Cora"));
    const rec = (root, dir, file) => ({ id: root.id + ":" + (dir ? dir + "/" : "") + file, rootId: root.id, rel: (dir ? dir + "/" : "") + file, dir, file, ext: "png", name: file });
    const ada = rec(ref, "", "Ada.png"), bram = rec(lib, "Kept", "Bram.png"), cora = rec(lib, "", "Cora.png");
    const refused = async (fn) => { try { await fn(); return ""; } catch (e) { return e.message; } };
    V.setFolderRolesNow({});

    t.ok(/Reference folder/.test(await refused(() => V.saveCardToFile(ada, null, null, [ref]))), "Save to card refuses a card in a Reference folder");
    const adaBefore = Buffer.from(refFs.get("Ada.png"));
    const adaBody = (await V.parseCardBytes(refFs.get("Ada.png"), "Ada.png")).data;
    t.ok(/Reference folder/.test(await refused(() => V.saveCardToFile(ada, adaBody, { fields: { description: "Changed." } }, [ref], { backup: false })))
      && Buffer.compare(Buffer.from(refFs.get("Ada.png")), adaBefore) === 0,
      "with backups off too (no backup copy to refuse first), and the file is unchanged");
    t.ok(/Reference folder/.test(await refused(() => V.deleteCardFile(ada, ref))) && !!refFs.get("Ada.png"), "so does deleting it, and the file stays");
    t.ok(/Reference folder/.test(await refused(() => V.moveCardTo(ada, ref, lib, ""))) && !!refFs.get("Ada.png") && !libFs.get("Ada.png"),
      "and moving it out (the trash is a move), with nothing copied");
    t.ok(/Reference folder/.test(await refused(() => V.moveCardTo(cora, lib, ref, ""))) && !!libFs.get("Cora.png") && !refFs.get("Cora.png"),
      "nothing is moved in either");
    t.ok(/Reference folder/.test(await refused(() => V.copyIntoRoot(ref, [], "New.png", new Blob([card("New")]), "s"))) && !refFs.get("New.png"),
      "or copied in");

    // A folder labelled Reference inside a Library counts too; the rest of the Library doesn't.
    V.setFolderRolesNow({ "lib::Kept": "reference" });
    t.ok(/"Lib\/Kept" is a Reference folder/.test(await refused(() => V.deleteCardFile(bram, lib))) && !!libFs.get("Kept/Bram.png"),
      "a subfolder labelled Reference is protected the same way");
    t.ok(/Reference folder/.test(await refused(() => V.moveCardTo(cora, lib, lib, "Kept/Deeper"))), "and so is any folder inside it");
    const ok = await V.moveCardTo(cora, lib, lib, "Other");
    t.ok(!ok.skipped && !!libFs.get("Other/Cora.png"), "while the rest of the Library works as before");
    t.eq([V.cardFileLock(bram, [lib]), V.cardFileLock(ada, [ref]), V.cardFileLock(cora, [lib]),
      V.cardFileLock({ rootId: "imp", dir: "" }, [{ id: "imp", name: "x", mode: "import" }])],
      ["reference", "reference", "", "imported"], "the vault knows up front which cards are locked, and why");
    t.eq(V.referenceFolderError(lib, "Kept", {}), "", "with the folder labels it's given, not only the current ones");
    t.eq(V.agentFolderList([Object.assign({ dirs: ["Kept", "Other"] }, lib), ref]).map((f) => f.path + ":" + f.writable).join(", "),
      "Lib:true, Lib/Kept:false, Lib/Other:true, Ref:false", "the agent is told the same: which folders it can write to");
    V.setFolderRolesNow({});
  }

  console.log("\nanimated (APNG) cards");
  {
    const zlib = require("zlib");
    const be = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
    const chunk = (type, data) => Buffer.from(V.makeChunk(type, new Uint8Array(data)));
    const pix = (r, g, b) => zlib.deflateSync(Buffer.from([0, r, g, b, 255]));
    const fctl = (seq) => Buffer.concat([be(seq), be(1), be(1), be(0), be(0), Buffer.from([0, 50, 0, 100, 0, 0])]);
    // A 1x1 picture; with frames > 1 it has a second frame, in blue.
    const apng = (frames) => Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", Buffer.concat([be(1), be(1), Buffer.from([8, 6, 0, 0, 0])])),
    ].concat(frames ? [chunk("acTL", Buffer.concat([be(frames), be(0)])), chunk("fcTL", fctl(0))] : [])
      .concat([chunk("IDAT", pix(255, 0, 0))])
      .concat(frames > 1 ? [chunk("fcTL", fctl(1)), chunk("fdAT", Buffer.concat([be(2), pix(0, 0, 255)]))] : [])
      .concat([chunk("IEND", Buffer.alloc(0))]));
    const asFile = (b, n) => new File([b], n || "x.png");
    const v3 = V.newCardPayload({ name: "Animated Ada", description: "x".repeat(200000) });
    const saved = V.writeCardIntoPng(new Uint8Array(apng(2)), v3, V.buildV2Payload(v3));

    t.ok(await V.pngIsAnimated(asFile(apng(2))), "a PNG with two frames is animated");
    t.ok(!(await V.pngIsAnimated(asFile(apng(0)))), "a plain PNG isn't");
    t.ok(!(await V.pngIsAnimated(asFile(apng(1)))), "nor an APNG of a single frame");
    t.ok(await V.pngIsAnimated(asFile(saved)), "and one is still found when hundreds of KB of card text come before the animation");
    t.ok(!(await V.pngIsAnimated(asFile(apng(2).subarray(0, 40)))) && !(await V.pngIsAnimated(asFile(Buffer.from("not a png at all")))),
      "a cut-off file or one that isn't a PNG is just not animated");

    const types = V.readPngChunks(saved, { stopAtIDAT: false }).chunks.map((c) => c.type);
    t.eq(types.join(" "), "IHDR tEXt tEXt acTL fcTL IDAT fcTL fdAT IEND",
      "Save to card keeps every animation chunk, in order, with the card text before them (as APNG allows)");
    const back = await V.parseCardBytes(saved, "Animated Ada.png");
    t.ok(back.ok && back.data.name === "Animated Ada", "and the card reads back");

    const root = { id: "r", name: "Cards", role: "library" };
    const info = { rel: "Ada.png", dir: "", file: "Ada.png", ext: "png" };
    t.eq((await V.processCardFile(root, info, asFile(saved, "Ada.png"))).rec.animated, true, "the scan marks an animated card");
    t.eq((await V.processCardFile(root, info, asFile(apng(0), "Ada.png"))).rec.animated, false, "and a still one as still");
    const old = { id: "r:Ada.png", ext: "png", name: "Ada" };
    t.eq((await V.withAnimated(old, asFile(saved))).animated, true, "a card indexed before this is checked on the next scan, without being read again");
    t.ok((await V.withAnimated({ ext: "json" }, asFile(saved))).animated === undefined, "a .json card isn't looked at");
    t.eq([undefined, "hover", "always", "off", true, false, "nonsense"].map((v) => V.animateModeOf({ animateCards: v })),
      ["hover", "hover", "always", "off", "hover", "off", "hover"], "the play setting: pointing by default; always and never when chosen; the old on/off carried over");
  }

  console.log("\na card's pictures, for its gallery");
  {
    const pic = (rgb) => V.solidPng(8, 8, rgb);
    const b64 = (b) => Buffer.from(b).toString("base64");
    const v3 = V.newCardPayload({ name: "Gallery Gwen" });
    v3.data.assets = [
      { type: "icon", uri: "ccdefault:", name: "main", ext: "png" },
      { type: "emotion", uri: "__asset:0", name: "happy", ext: "png" },
      { type: "background", uri: "data:image/png;base64," + b64(pic([0, 90, 0])), name: "meadow", ext: "png" },
      { type: "background", uri: "https://example.com/sky.png", name: "sky", ext: "png" },
      { type: "voice", uri: "data:audio/mpeg;base64," + b64(Buffer.from("ID3 not a picture at all")), name: "hello", ext: "mp3" },
      { type: "emotion", uri: "__asset:9", name: "missing", ext: "png" },
    ];
    let card = Buffer.from(V.writeCardIntoPng(pic([200, 0, 0]), v3, V.buildV2Payload(v3)));
    // RisuAI-style asset chunks, put before IEND: one the list names, one it doesn't.
    const tEXt = (k, v) => Buffer.from(V.makeChunk("tEXt", new Uint8Array(Buffer.concat([Buffer.from(k, "latin1"), Buffer.from([0]), Buffer.from(v, "latin1")]))));
    card = Buffer.concat([card.subarray(0, card.length - 12), tEXt("chara-ext-asset_:0", b64(pic([0, 0, 200]))), tEXt("chara-ext-asset_7", b64(pic([200, 200, 0]))), card.subarray(card.length - 12)]);

    const got = await V.cardPictures(new Uint8Array(card), "Gallery Gwen.png");
    t.eq(got.pictures.map((p) => p.name + ":" + p.type + ":" + p.mime).join(", "),
      "Card picture:card:image/png, happy:emotion:image/png, meadow:background:image/png, Asset 7::image/png",
      "a PNG card: its own picture, then the pictures it embeds (chunks named in its list or not, data: addresses)");
    t.eq(got.others, 3, "a web address, a sound and a listed chunk that isn't there are counted, not shown");
    t.eq(Buffer.from(got.pictures[1].bytes).toString("hex"), Buffer.from(pic([0, 0, 200])).toString("hex"), "an embedded picture comes out byte for byte");

    global.JSZip = require("../lib/jszip.min.js");
    const zip = new JSZip();
    const cx = V.newCardPayload({ name: "Charx Cora" });
    cx.data.assets = [{ type: "icon", uri: "embeded://assets/icon/images/main.png", name: "main", ext: "png" },
      { type: "emotion", uri: "embedded://assets/emotion/sad.png", name: "sad", ext: "png" }];
    zip.file("card.json", JSON.stringify(cx));
    zip.file("assets/icon/images/main.png", pic([10, 10, 10]));
    zip.file("assets/emotion/sad.png", pic([20, 20, 20]));
    const charx = await V.cardPictures(await zip.generateAsync({ type: "uint8array" }), "Charx Cora.charx");
    t.eq(charx.pictures.map((p) => p.name + ":" + p.type).join(", "), "main:icon, sad:emotion", "a .charx card: the pictures packed inside it (either spelling of embedded)");

    const plain = await V.cardPictures(new Uint8Array(Buffer.from(JSON.stringify(V.newCardPayload({ name: "Json Jo" })))), "Json Jo.json");
    t.eq([plain.pictures.length, plain.others], [0, 0], "a .json card with no assets has none");
    t.eq([[0xff, 0xd8, 0xff, 0xe0], [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], [...Buffer.from("RIFF0000WEBPVP8 ")], [...Buffer.from("plain text here")]]
      .map((b) => V.pictureMime(new Uint8Array(b.concat(Array(12).fill(0))))), ["image/jpeg", "image/gif", "image/webp", ""], "JPEG, GIF and WebP are known by their first bytes; text isn't a picture");
  }

  console.log("\n.charx cards are saved as .charx, and a card can be written in another format");
  {
    const pic = (rgb) => V.solidPng(8, 8, rgb);
    const b64 = (b) => Buffer.from(b).toString("base64");
    const hex = (b) => Buffer.from(b).toString("hex");
    const unzip = async (bytes) => JSZip.loadAsync(bytes);
    const fileBytes = async (zip, path) => { const f = zip.file(path); return f ? f.async("uint8array") : null; };

    // A .charx with its icon, an expression and a file the vault knows nothing about.
    const cx = V.newCardPayload({ name: "Charx Cora", description: "Before." });
    cx.data.assets = [{ type: "icon", uri: "embeded://assets/icon/images/main.png", name: "main", ext: "png" },
      { type: "emotion", uri: "embeded://assets/emotion/images/sad.png", name: "sad", ext: "png" }];
    let zip = new JSZip();
    zip.file("card.json", JSON.stringify(cx));
    zip.file("assets/icon/images/main.png", pic([10, 10, 10]));
    zip.file("assets/emotion/images/sad.png", pic([20, 20, 20]));
    zip.file("module.risum", Buffer.from("a front end's own module"));
    const charxBytes = await zip.generateAsync({ type: "uint8array" });

    const fsys = memFs("Scratch");
    fsys.put("cora.charx", charxBytes);
    const parsed = await V.parseCardBytes(charxBytes, "cora.charx");
    const rec = { id: "r:cora.charx", rootId: "r", rel: "cora.charx", dir: "", file: "cora.charx", ext: "charx" };
    await V.saveCardToFile(rec, parsed.data, { fields: { description: "After." } }, [{ id: "r", name: "Scratch", handle: fsys.handle }], { backup: false });
    const saved = fsys.get("cora.charx");
    const back = await V.parseCardBytes(saved, "cora.charx");
    t.ok(back.ok && back.isCharx && back.data.description === "After.", "Save to card writes the edit into the .charx's card.json");
    zip = await unzip(saved);
    t.ok(hex(await fileBytes(zip, "assets/icon/images/main.png")) === hex(pic([10, 10, 10])) && hex(await fileBytes(zip, "assets/emotion/images/sad.png")) === hex(pic([20, 20, 20]))
      && Buffer.from(await fileBytes(zip, "module.risum")).toString() === "a front end's own module", "and every other file in it is kept as it was");
    t.eq(back.raw.data.assets.map((a) => a.uri), cx.data.assets.map((a) => a.uri), "its asset list too");
    t.eq((await V.cardPictures(saved, "cora.charx")).pictures.length, 2, "so the Gallery still shows both pictures");

    // A PNG card: its own picture, one RisuAI-style chunk, a data: address, a web address and an unnamed chunk.
    const v3 = V.newCardPayload({ name: "Gallery Gwen", description: "Has pictures." });
    v3.data.assets = [
      { type: "icon", uri: "ccdefault:", name: "main", ext: "png" },
      { type: "emotion", uri: "__asset:0", name: "happy", ext: "png" },
      { type: "background", uri: "data:image/png;base64," + b64(pic([0, 90, 0])), name: "meadow", ext: "png" },
      { type: "background", uri: "https://example.com/sky.png", name: "sky", ext: "png" },
    ];
    const tEXt = (k, v) => Buffer.from(V.makeChunk("tEXt", new Uint8Array(Buffer.concat([Buffer.from(k, "latin1"), Buffer.from([0]), Buffer.from(v, "latin1")]))));
    let gwen = Buffer.from(V.writeCardIntoPng(pic([200, 0, 0]), v3, V.buildV2Payload(v3)));
    gwen = new Uint8Array(Buffer.concat([gwen.subarray(0, gwen.length - 12), tEXt("chara-ext-asset_:0", b64(pic([0, 0, 200]))), tEXt("chara-ext-asset_7", b64(pic([1, 2, 3]))), gwen.subarray(gwen.length - 12)]));

    const same = await V.writeCardFile(gwen, "Gwen.png", v3);
    t.ok(same.ext === "png" && hex(same.bytes) === hex(V.writeCardIntoPng(gwen, v3, V.buildV2Payload(v3))), "in its own format a PNG is written as before, chunks and all");
    t.eq(["a.png", "a.APNG", "a.charx", "a.JSON", "a"].map(V.cardFormatOf), ["png", "png", "charx", "json", "png"], "a file's format comes from its extension");

    const asCharx = await V.writeCardFile(gwen, "Gwen.png", v3, "charx");
    zip = await unzip(asCharx.bytes);
    const card = JSON.parse(await zip.file("card.json").async("string"));
    t.eq([asCharx.ext, asCharx.mime, asCharx.left], ["charx", "application/zip", 1], "PNG → CHARX: the one unnamed chunk can't come along, and it says so");
    t.eq(card.data.assets.map((a) => a.uri), ["embeded://assets/icon/images/main.png", "embeded://assets/emotion/images/happy.png",
      v3.data.assets[2].uri, "https://example.com/sky.png"], "its picture and the chunk become files; data: and web addresses stay as they are");
    const icon = await fileBytes(zip, "assets/icon/images/main.png");
    t.ok(hex(icon) === hex(V.pngWithoutCard(pic([200, 0, 0]))) && !(await V.parseCardBytes(icon, "main.png")).ok, "the icon is the picture alone, without the card's text in it");
    t.eq(hex(await fileBytes(zip, "assets/emotion/images/happy.png")), hex(pic([0, 0, 200])), "the expression comes out byte for byte");
    const cxBack = await V.parseCardBytes(asCharx.bytes, "Gwen.charx");
    t.ok(cxBack.ok && cxBack.data.description === "Has pictures.", "and the .charx reads back as the card");

    const toPng = await V.writeCardFile(asCharx.bytes, "Gwen.charx", cxBack.raw, "png");
    const pngBack = await V.parseCardBytes(toPng.bytes, "Gwen.png");
    t.ok(toPng.left === 0 && pngBack.ok && pngBack.spec === "v3", "CHARX → PNG: everything comes along");
    t.eq(pngBack.raw.data.assets.map((a) => a.uri.slice(0, 22)), ["ccdefault:", "__asset:0", "data:image/png;base64,", "https://example.com/sk"], "the icon is the PNG's own picture again, the expression a chunk");
    t.eq(hex(V.pngWithoutCard(toPng.bytes)), hex(V.pngWithoutCard(pic([200, 0, 0]))), "the picture is the card's own");
    t.eq((await V.cardPictures(toPng.bytes, "Gwen.png")).pictures.map((p) => p.name), ["Card picture", "happy", "meadow"], "and its Gallery shows the same pictures");

    const asJson = await V.writeCardFile(gwen, "Gwen.png", v3, "json");
    const jsonBack = JSON.parse(Buffer.from(asJson.bytes).toString());
    t.eq([asJson.ext, asJson.left], ["json", 3], "PNG → JSON: the picture, the expression and the unnamed chunk can't come along, and it says so");
    t.eq(jsonBack.data.assets.map((a) => a.uri.slice(0, 22)), ["ccdefault:", "data:image/png;base64,", "https://example.com/sk"], "what stays in the list is what a JSON card can still use");
    const cxJson = JSON.parse(Buffer.from((await V.writeCardFile(asCharx.bytes, "Gwen.charx", cxBack.raw, "json")).bytes).toString());
    t.eq(cxJson.data.assets[0].uri, "ccdefault:", "CHARX → JSON: the packed icon becomes the app's own picture");

    // JSON → PNG and CHARX: a drawn placeholder picture, nothing to carry.
    const plain = V.newCardPayload({ name: "Json Jo" });
    const plainBytes = new Uint8Array(Buffer.from(JSON.stringify(plain)));
    const jp = await V.writeCardFile(plainBytes, "Jo.json", plain, "png");
    t.ok(jp.left === 0 && V.isPng(jp.bytes) && (await V.parseCardBytes(jp.bytes, "Jo.png")).data.name === "Json Jo", "JSON → PNG: a placeholder picture with the card in it");
    const jc = await V.writeCardFile(plainBytes, "Jo.json", plain, "charx");
    t.ok(jc.left === 0 && (await V.parseCardBytes(jc.bytes, "Jo.charx")).data.name === "Json Jo", "JSON → CHARX: just its card.json");

    // A .charx whose icon is a JPEG, where it can't be made a PNG: a placeholder, and the JPEG kept as a chunk.
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0].concat(Array(40).fill(7)));
    const jx = V.newCardPayload({ name: "Jpeg Jan" });
    jx.data.assets = [{ type: "icon", uri: "embeded://assets/icon/images/main.jpg", name: "main", ext: "jpg" }];
    zip = new JSZip();
    zip.file("card.json", JSON.stringify(jx));
    zip.file("assets/icon/images/main.jpg", jpeg);
    const jxPng = await V.writeCardFile(await zip.generateAsync({ type: "uint8array" }), "Jan.charx", jx, "png", { toPng: async () => null });
    const jxBack = await V.parseCardBytes(jxPng.bytes, "Jan.png");
    t.ok(jxPng.left === 0 && jxBack.raw.data.assets[0].uri === "__asset:0", "CHARX with a JPEG icon → PNG: nothing lost when the JPEG can't be redrawn");
    t.eq(hex((await V.cardPictures(jxPng.bytes, "Jan.png")).pictures[1].bytes), hex(jpeg), "the JPEG is still in the file, byte for byte");

    // The scan: a .charx is read for its picture, once.
    const info = { rel: "cora.charx", dir: "", file: "cora.charx", ext: "charx" };
    const scanned = (await V.processCardFile({ id: "r" }, info, new File([saved], "cora.charx", { lastModified: 5 }))).rec;
    t.ok(scanned.ok && scanned.iconChecked === true, "the scan looks for a .charx's icon");
    const file = { size: scanned.size, lastModified: 5 };
    t.ok(V.reusableRecord(scanned, file) && !V.reusableRecord(Object.assign({}, scanned, { iconChecked: undefined }), file),
      "a .charx indexed before the vault drew its icon is read again");
    t.ok(V.reusableRecord({ ext: "png", size: 1, mtime: 5, scanVersion: 1 }, { size: 1, lastModified: 5 }), "other cards are reused as before");
  }

  console.log("\nmoving and backing up cards, on a folder tree that ignores case");
  {
    const png = PNG_1PX;
    const card = (name) => { const v3 = V.newCardPayload({ name }); return V.writeCardIntoPng(png, v3, V.buildV2Payload(v3)); };
    const fsys = memFs("Cards");
    const root = { id: "r", name: "Cards", role: "library", handle: fsys.handle };
    fsys.put("Fantasy/Ada.png", card("Ada"));
    const ada = { id: "r:Fantasy/Ada.png", rootId: "r", rel: "Fantasy/Ada.png", dir: "Fantasy", file: "Ada.png", ext: "png", name: "Ada" };

    const same = await V.moveCardTo(ada, root, root, "fantasy");
    t.ok(same.skipped && !!fsys.get("Fantasy/Ada.png"),
      "a move into the same folder spelled another way (\"fantasy\") is skipped, and the card is still there");
    const moved = await V.moveCardTo(ada, root, root, "Other");
    t.ok(!moved.skipped && !fsys.get("Fantasy/Ada.png") && !!fsys.get("Other/Ada.png"), "a real move still moves it");

    // Two different cards with the same file name in different folders.
    fsys.put("A/Bram.png", card("Bram the Smith"));
    fsys.put("B/Bram.png", card("Bram the Sailor"));
    const rec = (dir) => ({ id: "r:" + dir + "/Bram.png", rootId: "r", rel: dir + "/Bram.png", dir, file: "Bram.png", ext: "png" });
    const save = async (dir, text) => {
      const parsed = await V.parseCardBytes(fsys.get(dir + "/Bram.png"), "Bram.png");
      return V.saveCardToFile(rec(dir), parsed.data, { fields: { description: text } }, [root], { keep: 1 });
    };
    const a1 = await save("A", "Smith, first edit");
    await save("B", "Sailor, first edit");
    await save("B", "Sailor, second edit");
    t.ok(/_vault backups\/A\/Bram /.test(a1.backupPath), "a card's backup goes in a copy of its own folder path (" + a1.backupPath + ")");
    t.eq([fsys.list("_vault backups/A").length, fsys.list("_vault backups/B").length], [1, 1],
      "saving one card never removes the backups of another with the same file name");
  }

  console.log("\na move whose copy doesn't land intact leaves the original where it was");
  {
    const v3 = V.newCardPayload({ name: "Dora" });
    const bytes = V.writeCardIntoPng(PNG_1PX, v3, V.buildV2Payload(v3));
    const spoilers = [
      ["lands short", (a) => a.subarray(0, a.length - 1)],
      ["lands changed", (a) => { const c = a.slice(); c[c.length - 1] ^= 1; return c; }],
    ];
    for (const [label, spoil] of spoilers) {
      const src = memFs("Src"), dest = memFs("Dest");
      src.put("Dora.png", bytes);
      // The destination disk spoils whatever is written to it.
      const getFileHandle = dest.handle.getFileHandle.bind(dest.handle);
      dest.handle.getFileHandle = async (n, o) => {
        const fh = await getFileHandle(n, o);
        const open = fh.createWritable.bind(fh);
        fh.createWritable = async () => {
          const w = await open();
          const write = w.write.bind(w);
          w.write = async (b) => write(spoil(new Uint8Array(await new Blob([b]).arrayBuffer())));
          return w;
        };
        return fh;
      };
      const rec = { id: "s:Dora.png", rootId: "s", rel: "Dora.png", dir: "", file: "Dora.png", ext: "png", name: "Dora" };
      let err = "";
      try {
        await V.moveCardTo(rec, { id: "s", name: "Src", role: "library", handle: src.handle }, { id: "d", name: "Dest", role: "library", handle: dest.handle }, "");
      } catch (e) { err = e.message; }
      t.ok(/Copy verification failed/.test(err) && !!src.get("Dora.png") && Buffer.compare(Buffer.from(src.get("Dora.png")), Buffer.from(bytes)) === 0,
        "a copy that " + label + " stops the move, and the original is still there (" + (err || "no error") + ")");
    }
  }

  console.log("\na big card that only looks like the one already there is never lost");
  {
    // Two versions of a big-lorebook JSON card, the same size, differing by one
    // entry's order in the middle of the file: byteSignature samples only the
    // head and tail, so it can't tell them apart.
    const big = (order) => {
      const v3 = V.newCardPayload({ name: "Bram" });
      // One fixed date: built a second apart, the two would differ near the start too.
      v3.data.creation_date = v3.data.modification_date = 1700000000;
      v3.data.character_book = { entries: [] };
      for (let i = 0; i < 1200; i++) v3.data.character_book.entries.push({ id: i, keys: ["k" + i], content: "Lore entry " + i + " ".repeat(300), insertion_order: i === 850 ? order : 100, enabled: true });
      return new TextEncoder().encode(JSON.stringify(v3));
    };
    const A = big(100), B = big(250);
    const sig = (b) => V.byteSignature(new File([b], "x"));
    t.ok(A.length === B.length && (await sig(A)) === (await sig(B)) && !V.sameBytes(A, B),
      "the two versions share a sampled signature, though their bytes differ");

    const fsys = memFs("Cards");
    const root = { id: "r", name: "Cards", role: "library", handle: fsys.handle };
    fsys.put("Inbox/Bram.json", A);
    fsys.put("Library/Bram.json", B);
    const rec = { id: "r:Inbox/Bram.json", rootId: "r", rel: "Inbox/Bram.json", dir: "Inbox", file: "Bram.json", ext: "json", name: "Bram" };
    const res = await V.moveCardTo(rec, root, root, "Library");
    const lib = fsys.list("Library").map((n) => fsys.get("Library/" + n));
    t.ok(lib.some((b) => V.sameBytes(b, A)) && lib.some((b) => V.sameBytes(b, B)),
      "moving one onto the other's name keeps both versions (it landed as " + res.name + ")", fsys.list("Library"));

    const same = memFs("Copy");
    same.put("Lib/Bram.json", A);
    const out = await V.copyIntoRoot({ id: "c", name: "Copy", handle: same.handle }, ["Lib"], "Bram.json", new Blob([A]), await sig(A));
    t.ok(out.skipped && same.list("Lib").length === 1, "a truly identical file is still recognised, and not copied twice");

    // Every numbered name taken: the last one tried must not be overwritten.
    const full = memFs("Full");
    full.put("D/x.png", new Uint8Array([1]));
    for (let i = 2; i <= 51; i++) full.put("D/x (" + i + ").png", new Uint8Array([i]));
    let fullErr = "";
    try { await V.copyIntoRoot({ id: "f", name: "Full", handle: full.handle }, ["D"], "x.png", new Blob([B]), await sig(B)); }
    catch (e) { fullErr = e.message; }
    t.ok(!!fullErr && Array.from(full.get("D/x (51).png")).join() === "51" && full.list("D").length === 51,
      "with x.png to x (51).png all taken, the copy is refused and none of them is overwritten (" + (fullErr || "no error") + ")");

    // The duplicate finder's clean-up only removes copies proven to be the keeper's bytes.
    const files = { keep: A, twin: A.slice(), other: B };
    const read = async (r) => { if (!files[r.id]) throw new Error("gone"); return files[r.id]; };
    const chk = await V.verifiedExactCopies({ id: "keep" }, [{ id: "twin" }, { id: "other" }, { id: "missing" }], read);
    t.eq([chk.same.map((r) => r.id), chk.differ.map((r) => r.id)], [["twin"], ["other", "missing"]],
      "an exact-group clean-up only takes the real copy; the different version and an unreadable file stay");
    let threw = false;
    try { await V.verifiedExactCopies({ id: "missing" }, [{ id: "twin" }], read); } catch (e) { threw = true; }
    t.ok(threw, "and when the copy being kept can't be read, nothing in the group is taken");
  }

  console.log("\na card in the vault's own trash folder isn't a duplicate");
  {
    // With no trash folder chosen, "Move to trash" makes "_vault trash".
    const ex = V.makeDupeExcluder({ trashKey: "" }, {});
    const live = { id: "r:Ada.png", rootId: "r", dir: "", rel: "Ada.png", sig: "s", ok: true, fp: "f", lfp: "l", hasName: true, size: 9, name: "Ada" };
    const trashed = Object.assign({}, live, { id: "r:_vault trash/Ada.png", dir: "_vault trash", rel: "_vault trash/Ada.png" });
    t.ok(ex(trashed) && ex(Object.assign({}, trashed, { dir: "_Vault Trash/old" })), "it's ignored by the duplicate finder, in any case and below it");
    const d = V.detectDupes([live, trashed], null, ex);
    t.ok(!d.exact.length && d.excludedCount === 1, "so a trashed copy doesn't make the live card a duplicate");
    const plan = V.planIngest([Object.assign({}, live, { id: "i:Ada.png", rootId: "i" })], [trashed], { ingestSkipDupes: true }, {}, ex);
    t.ok(plan[0].status === "new" && plan[0].action === "copy", "and a card you trashed can be added again", plan[0].status);
  }

  console.log("\ncards that share a name are versions only when they're one card");
  {
    const A = "Luna is a quiet lighthouse keeper on a northern island. She talks to the gulls, keeps a logbook of every ship " +
      "that passes, and distrusts anyone who arrives by sea after dark. Her brother vanished in a storm ten winters ago.";
    const B = "Luna is a loud space pirate captain with a mechanical arm. She runs a smuggling crew out of an asteroid bar, " +
      "owes money to three different cartels, and settles every argument with a card game she always wins.";
    let n = 0;
    const scan = async (creator, description, extra) => (await V.processCardFile({ id: "r" }, { rel: "c" + (++n) + ".json", dir: "", file: "c" + n + ".json", ext: "json" },
      new File([new TextEncoder().encode(JSON.stringify({ spec: "chara_card_v2", spec_version: "2.0",
        data: Object.assign({ name: "Luna", creator, description, first_mes: "*She looks up.* Oh. You again." }, extra || {}) }))], "c" + n + ".json", { lastModified: 1 }))).rec;
    const a = await scan("", A);
    const aEdit = await scan("", A + " She has started leaving a lamp lit in his old room, just in case.");
    const b = await scan("", B);
    t.ok(Array.isArray(a.simSig) && a.simSig.length === 63, "a scanned card keeps a short signature of its wording");
    t.eq((await scan("", "Short.")).simSig, null, "one with too little text to compare has none");
    t.ok(V.signatureSimilarity(a.simSig, aEdit.simSig) >= V.VERSION_MIN && V.signatureSimilarity(a.simSig, b.simSig) < 0.1,
      "an edit shares most of its wording with the card; a namesake shares next to none");

    const groups = (recs, ig) => V.detectDupes(recs, ig || null, null);
    const names = (g) => g.items.map((r) => r.rel).sort().join(" + ");
    t.eq(groups([a, b]).versions.length, 0, "two different Lunas, neither naming a creator, aren't versions of one card any more");
    t.eq(groups([a, aEdit]).versions.map(names), [[a.rel, aEdit.rel].sort().join(" + ")], "a Luna and an edit of it are, creator or none");
    t.eq(groups([await scan("Anonymous", A), b]).versions.length, 0, "a stand-in creator such as Anonymous counts as none");
    t.ok(V.creatorKnown("Kazu") && !V.creatorKnown("  unknown ") && !V.creatorKnown("") && !V.creatorKnown("N/A"), "which ones are stand-ins");

    const kaz1 = await scan("Kazu", A), kaz2 = await scan("kazu ", B);
    const kaz = groups([kaz1, kaz2]).versions;
    t.eq(kaz.map(names), [[kaz1.rel, kaz2.rel].sort().join(" + ")], "the same creator's two Lunas are still versions, whatever their text");
    t.eq(kaz[0].key, kaz1.lfp, "keyed as before, by name and creator");
    t.eq(groups([kaz1, kaz2], { versions: [kaz1.lfp] }).dismissed.length, 1, "so a group you marked as not duplicates stays marked");
    t.eq(groups([await scan("Kazu", A), await scan("Mira", A + " A little more.")]).versions.length, 0, "two named creators who differ are never one card");
    t.eq(groups([kaz1, aEdit]).versions.length, 1, "a copy with its creator stripped joins the original by its wording");

    const bEdit = await scan("", B + " Her ship is called the Lucky Ace.");
    const split = groups([a, aEdit, b, bEdit]).versions;
    t.eq(split.map(names).sort(), [[a.rel, aEdit.rel].sort().join(" + "), [b.rel, bEdit.rel].sort().join(" + ")].sort(), "four Lunas, two characters: two groups, not one");
    t.ok(split[0].key !== split[1].key && split.every((g) => /^v:/.test(g.key)), "each with a key of its own");

    // A "not duplicates" mark stays when a card of the same name comes or goes.
    const pair = groups([a, aEdit]).versions[0];
    t.eq(pair.key, a.lfp, "(two Lunas alone are marked under the name-and-creator key)");
    const withStranger = groups([a, aEdit, b], { versions: [pair.key] });
    t.ok(withStranger.versions.length === 0 && withStranger.dismissed.length === 1 && withStranger.dismissed[0].key === pair.key,
      "a pair marked not duplicates stays marked when an unrelated Luna arrives, under the key it was marked with",
      withStranger.versions.map(names));
    const marked3 = groups([a, aEdit, b]).versions[0];
    t.ok(/^v:/.test(marked3.key), "(beside an unrelated Luna the pair is keyed by its texts)");
    t.eq(groups([a, aEdit], { versions: [marked3.key] }).versions.length, 0, "and a pair marked that way stays marked once the other Luna is gone");
    const twoGroups = groups([a, aEdit, b, bEdit], { versions: [pair.key] });
    t.eq(twoGroups.versions.length, 2, "but a name-and-creator mark doesn't hide two groups it can't tell apart");

    const filed = [a];
    const inbox = (r) => V.planIngest([Object.assign({}, r, { id: "i:" + r.rel, rootId: "i" })], filed, {}, {}, null)[0];
    t.eq(inbox(b).status, "new", "filing from the inbox: a namesake is a new card");
    const v = inbox(aEdit);
    t.ok(v.status === "version" && v.matches[0] === a && /Another version/.test(v.note), "and an edit of a filed card is a version of it");
  }

  console.log("\nfiling from the inbox: a big card edited to the same size isn't taken for the filed one");
  {
    // byteSignature reads a big file's start and end only. A large JSON card
    // edited in a front end, a typo fixed in its middle, keeps its size and
    // its signature, and Ingest called it a byte-identical copy and skipped it.
    const big = (personality) => {
      const v3 = V.newCardPayload({ name: "Mira", description: "A lighthouse keeper.", first_mes: "Hello." });
      v3.data.creation_date = v3.data.modification_date = 1700000000;
      v3.data.personality = "x ".repeat(150000) + personality + " y".repeat(100);
      v3.data.character_book = { entries: Array.from({ length: 40 }, (_, i) => ({ keys: ["k" + i], content: "lore ".repeat(400) + i })) };
      return new TextEncoder().encode(JSON.stringify(v3, null, 2));
    };
    const bytesOf = new Map();
    const rec = async (bytes, rootId, rel) => {
      const r = (await V.processCardFile({ id: rootId }, { rel, dir: "", file: rel, ext: "json" }, new File([bytes], rel, { lastModified: 1 }))).rec;
      bytesOf.set(r.id, bytes);
      return r;
    };
    const filedBytes = big("Stubborn, teh kind who never leaves.");
    const filed = await rec(filedBytes, "lib", "Mira.json");
    const edited = await rec(big("Stubborn, the kind who never leaves."), "inbox", "Mira.json");
    const copy = await rec(filedBytes, "inbox", "Mira copy.json");
    t.ok(edited.sig === filed.sig && edited.size > 320 * 1024, "(the two share a byte signature, being over 320 KB and the same size)");
    const plan = await V.planIngestChecked([edited, copy], [filed], { ingestSkipDupes: true, ingestSubfolder: "flat" }, {}, null, async (r) => bytesOf.get(r.id));
    const of = (r) => plan.find((p) => p.rec === r);
    t.ok(of(edited).status !== "exact" && of(edited).action === "copy", "the edited card isn't called byte-identical, and is filed", of(edited).status + " / " + of(edited).note);
    t.ok(of(copy).status === "exact" && of(copy).action === "skip", "a real copy of the filed card still is, and is skipped");
    const unread = await V.planIngestChecked([copy], [filed], { ingestSkipDupes: true }, {}, null, async () => { throw new Error("gone"); });
    t.ok(unread[0].status !== "exact" && unread[0].action === "copy", "a match that can't be read to check isn't taken as proven");
    const small = await V.planIngestChecked([Object.assign({}, filed, { id: "i:x", rootId: "i", size: 1000 })], [filed], { ingestSkipDupes: true }, {}, null,
      async () => { throw new Error("small files aren't read: their signature covers every byte"); });
    t.eq(small[0].status, "exact", "a file small enough for its signature to cover it whole isn't read again");
  }

  console.log("\na .charx can't unpack past the limit, whatever its header says");
  {
    global.JSZip = require("../lib/jszip.min.js");
    const zip = new JSZip();
    zip.file("card.json", JSON.stringify({ spec: "chara_card_v3", data: { name: "Big", description: "x".repeat(5000) } }));
    const loaded = await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }));
    const entry = loaded.file("card.json");
    let refused = "";
    try { await V.unzipEntryLimited(entry, 1000); } catch (e) { refused = e.message; }
    t.ok(/over/.test(refused), "unpacking stops at the limit, counting what actually comes out (" + refused + ")");
    t.ok((await V.unzipEntryLimited(entry, 100000)).length > 5000, "and under it, the whole file comes back");
    const ok = await V.parseCardBytes(await zip.generateAsync({ type: "uint8array" }), "big.charx");
    t.ok(ok.ok && ok.data.name === "Big", "a normal .charx still reads");
  }

  console.log("\nfolder settings follow the folders");
  {
    const now = [{ id: "new1", name: "Cards" }, { id: "new2", name: "Inbox" }];
    const exported = [{ id: "old1", name: "Cards" }, { id: "old2", name: "Gone" }];
    const map = V.importRootIdMap(exported, now);
    t.eq([map.old1 && map.old1.id, map.old2, map.new2 && map.new2.id], ["new1", undefined, "new2"],
      "an export's folders are matched to the ones added here by name");
    const incoming = { privateFolders: ["old1::Secret", "old2::"], trashKey: "old1::_vault trash", autoBackupKey: "off",
      afterSendKey: "old2::Sent", destinations: [{ id: "d", type: "folder", folderKey: "old1::ST" }, { id: "l", type: "lumiverse" }] };
    const current = { privateFolders: ["new2::Mine"], afterSendKey: "new2::Done" };
    const { patch, lostPrivate } = V.remapRootSettings(incoming, current, map);
    t.eq(patch.privateFolders.slice().sort(), ["new1::Secret", "new2::Mine"], "private folders are carried over and added to the ones here, never put in their place");
    t.eq(lostPrivate, 1, "and one that can't be placed is counted, so the vault can say so");
    t.eq([patch.trashKey, patch.autoBackupKey, patch.afterSendKey, patch.destinations[0].folderKey],
      ["new1::_vault trash", "off", "new2::Done", "new1::ST"], "the trash, backups, filing folder and folder destinations follow too; one with no folder keeps the current setting");
    // A registered folder replaced by the one around it: its keys move under the new one.
    const inner = { r1: { id: "outer", prefix: "Library" } };
    t.eq(V.remapRootSettings({ privateFolders: ["r1::Secret"] }, { privateFolders: ["r1::Secret"] }, inner).patch.privateFolders,
      ["r1::Secret", "outer::Library/Secret"], "a private folder inside a replaced registration stays private under the outer folder");
    t.eq(V.remapDirKeyed({ "r1::A": "inbox", "zz::B": "archive" }, inner), { "outer::Library/A": "inbox" }, "folder labels move with it");
    // The same when a registration sitting inside another is dropped ("Fix it", or adding the folder around it).
    const roots = [{ id: "outer", name: "Parent", role: "library" }, { id: "big", name: "Big", role: "archive" }, { id: "other", name: "Inbox" }];
    const moved = V.absorbRegistration(roots, roots[1], "outer", "Big",
      { privateFolders: ["big::", "other::Mine"], trashKey: "big::Old", ingestSourceKeys: ["other::"] }, { "big::Sub": "inbox" }, { "big::Sub": "exclude" });
    t.eq(moved.patch.privateFolders.slice().sort(), ["big::", "other::Mine", "outer::Big"], "a private registration stays private under the folder around it");
    t.eq([moved.patch.trashKey, moved.patch.ingestSourceKeys], ["outer::Big/Old", ["other::"]], "its trash follows, and other folders' settings are left as they are");
    t.eq([moved.folderRoles["outer::Big"], moved.folderRoles["outer::Big/Sub"], moved.dupeMode["outer::Big/Sub"]], ["archive", "inbox", "exclude"],
      "its role becomes the subfolder's label, and its labels and duplicate rules move with it");
    t.eq(V.absorbRegistration(roots, roots[1], "outer", "Big", {}, { "big::": "inbox" }, {}).folderRoles["outer::Big"], "inbox",
      "a label on the registration's own top folder wins over its role");
  }

  console.log("\nlorebook edits in the vault");
  {
    const parsed = await V.parseCardBytes(enc(ORIGINAL), "ada.json");
    const body = parsed.data, raw = V.rawCharacterBook(parsed.raw);
    t.eq(V.effectiveLorebook(body, null), body.lorebook, "with no edit, the lorebook is the file's");
    const edited = V.cleanLorebook(body.lorebook);
    edited.entries[0].content = "The engine sings.";
    edited.entries.push(V.cleanLoreEntry({ comment: "Ada", keys: "ada, lovelace", content: "She is Ada." }));
    const patch = V.lorebookPatch(body, edited);
    t.ok(patch.lorebook && patch.lorebook.entries.length === 3 && patch.lorebook.entries[2].keys.join() === "ada,lovelace" && patch.lorebook.entries[2].idx === null,
      "an edit becomes edit.lorebook, keys split from text, a new entry marked as new");
    t.eq(V.lorebookPatch(body, V.cleanLorebook(body.lorebook)), { lorebook: null }, "a lorebook edited back to the file's is no edit at all");
    const edit = { lorebook: patch.lorebook };
    t.ok(V.isEdited(edit) && V.pendingEditCount(edit) === 1, "it counts as one unsaved change");
    t.eq(V.effectiveLorebook(body, edit).entries[0].content, "The engine sings.", "and the vault shows it");
    const out = V.buildV3Payload(body, edit, raw).data.character_book;
    t.ok(out.entries[0].content === "The engine sings." && out.entries[0].extensions.probability === 80 && out.entries[0].id === 7,
      "saving writes the edit over the original entry, keeping its extensions and id");
    t.ok(out.entries.length === 3 && out.entries[2].content === "She is Ada." && out.entries[2].id === 10, "and adds the new entry with the next id");
    t.eq(out.extensions, { st_world: "keep me" }, "and keeps the book's own extensions");
    t.eq(V.lorebookPatch({ lorebook: null }, V.cleanLorebook({ entries: [{ content: "First." }] })).lorebook.entries[0].content, "First.",
      "a card without a lorebook can be given one");
    t.eq(V.lorebookPatch({ lorebook: null }, V.cleanLorebook({ entries: [] })), { lorebook: null }, "and one started and emptied again is no edit: no empty book gets written");
    t.eq(V.lorebookPatch({ lorebook: null }, V.cleanLorebook({ name: "Coast", entries: [] })).lorebook.name, "Coast", "unless it has been given a name");
    t.eq(V.lorebookPatch({ lorebook: { name: "B", entries: [{ idx: 0, content: "x" }] } }, V.cleanLorebook({ name: "B", entries: [] })).lorebook.entries, [], "removing every entry of the file's own book is still an edit");
  }

  console.log("\na lorebook entry's position on save");
  {
    const rawBook = { entries: [
      { keys: ["a"], content: "A", position: "before_char", id: 1 },
      { keys: ["b"], content: "B", position: 1, id: 2 },
      { keys: ["c"], content: "C", position: 0, id: 3 },
      { keys: ["d"], content: "D", id: 4 },
    ] };
    const body = V.normalizeLorebook(rawBook);
    const out = (change) => { const lb = V.cleanLorebook(body); change(lb); return V.mergeLorebookForSave(rawBook, lb).entries; };
    t.ok(!("position" in out((b) => { b.entries[0].position = ""; })[0]), "a position emptied in the box goes from the entry");
    t.eq(out((b) => { b.entries[0].position = "after_char"; })[0].position, "after_char", "a changed one is written");
    t.eq(out(() => {})[0].position, "before_char", "an unchanged one stays");
    t.eq(out(() => {})[1].position, 1, "a number stays a number when another part of the book is edited");
    t.eq(out(() => {})[2].position, 0, "zero too");
    t.eq(out((b) => { b.entries[1].position = "after_char"; })[1].position, "after_char", "but can be changed");
    t.ok(!("position" in out(() => {})[3]), "an entry without one doesn't get one");
  }

  console.log("\nthe edit record after a save");
  {
    const saved = { fields: { personality: "New" }, tags: ["a"], greetings: ["g"], lorebook: { entries: [] }, vaultTags: ["v"], flags: [], notes: "n", rating: 2, favorite: false };
    const plain = V.editAfterSave(saved, saved, "fp2");
    t.eq([plain.fingerprint, plain.fields, plain.tags, "greetings" in plain, "lorebook" in plain], ["fp2", {}, null, false, false], "what was saved is no longer an edit");
    t.eq([plain.vaultTags, plain.notes, plain.rating], [["v"], "n", 2], "and the vault's own things stay");
    const during = Object.assign({}, saved, { fields: { personality: "New", scenario: "typed meanwhile" }, favorite: true, notes: "n2" });
    const kept = V.editAfterSave(saved, during, "fp2");
    t.eq(kept.fields, { scenario: "typed meanwhile" }, "a field typed while the save ran stays an edit; the saved one doesn't");
    t.eq([kept.favorite, kept.notes], [true, "n2"], "a favourite or note changed meanwhile is kept");
    const retyped = V.editAfterSave(saved, Object.assign({}, saved, { fields: { personality: "Newer" }, tags: ["a", "b"], greetings: ["g2"], lorebook: { entries: [{}] } }), "fp2");
    t.eq([retyped.fields, retyped.tags, retyped.greetings, retyped.lorebook], [{ personality: "Newer" }, ["a", "b"], ["g2"], { entries: [{}] }], "and so is anything saved that changed again meanwhile");
    t.eq(V.editAfterSave(saved, undefined, "fp2").vaultTags, ["v"], "with no record left it goes by what was saved");
  }

  console.log("\na card's created date");
  {
    t.eq(V.cardDateMs(1700000000), 1700000000000, "seconds");
    t.eq(V.cardDateMs(1700000000.5), 1700000000500, "seconds with a fraction aren't taken for milliseconds");
    t.eq(V.cardDateMs("1700000000"), 1700000000000, "seconds as text");
    t.eq(V.cardDateMs(1700000000000), 1700000000000, "milliseconds");
    t.ok(Number.isNaN(V.cardDateMs("2023-11-14")), "anything else isn't a date (the Overview shows a dash)");
  }

  console.log("\ngreeting edits in the vault");
  {
    const body = { alternate_greetings: ["Hello.", "Hi."] };
    t.eq(V.greetingsPatch(body, ["Hello.", "Hi there."]), { greetings: ["Hello.", "Hi there."] }, "a changed greeting is an edit");
    t.eq(V.greetingsPatch(body, ["Hello.", "Hi."]), { greetings: null }, "greetings typed back to the file's are no edit at all");

    // Lorebook keys: split at commas, but a regex key with a comma in it is one key.
    t.eq(V.splitKeyList("gull, tern ,, seabird "), ["gull", "tern", "seabird"], "keys are split at commas and trimmed");
    t.eq(V.splitKeyList("/\\b(gulls?|terns?){1,2}\\b/i, seabird"), ["/\\b(gulls?|terns?){1,2}\\b/i", "seabird"], "a regex key keeps its comma");
    t.eq(V.splitKeyList("sea, /a{1,2}/gi,/b[,/]c/ , d"), ["sea", "/a{1,2}/gi", "/b[,/]c/", "d"], "anywhere in the list, with a slash or comma in a [class]");
    t.eq(V.splitKeyList("/a\\/b,c/i"), ["/a\\/b,c/i"], "and with an escaped slash");
    t.eq(V.splitKeyList("/unclosed, x"), ["/unclosed", "x"], "a slash that never closes is plain text");
    t.eq(V.splitKeyList("/a,b/ then, c"), ["/a", "b/ then", "c"], "and so is something that isn't only a regex");
    t.eq(V.splitKeyList(""), [], "an empty box is no keys");
    t.eq(V.greetingsPatch(body, ["Hi.", "Hello."]), { greetings: ["Hi.", "Hello."] }, "a new order is an edit");
    t.eq(V.greetingsPatch({ alternate_greetings: [] }, []), { greetings: null }, "none added to none is no edit");
    t.eq(V.greetingsPatch(body, []), { greetings: [] }, "removing them all is an edit");
  }

  console.log("\ncard tag edits in the vault");
  {
    t.eq(V.tagsPatch(["sea", "storm"], ["sea", "storm", "gulls"]), { tags: ["sea", "storm", "gulls"] }, "an added tag is an edit");
    t.eq(V.tagsPatch(["sea", "storm"], ["sea", "storm"]), { tags: null }, "a tag added and taken off again is no edit at all");
    t.eq(V.tagsPatch([], []), { tags: null }, "none added to none is no edit");
    t.eq(V.tagsPatch(undefined, []), { tags: null }, "nor on a card whose file has no tag list");
    t.eq(V.tagsPatch(["sea", "storm"], ["storm", "sea"]), { tags: ["storm", "sea"] }, "a new order is an edit");
    t.eq(V.tagsPatch(["sea"], ["Sea"]), { tags: ["Sea"] }, "and so is a new spelling");
    t.eq(V.tagsPatch(["sea"], []), { tags: [] }, "removing them all is an edit");
  }

  console.log("\nnew cards");
  {
    const zlib = require("zlib");
    const png = V.solidPng(40, 60, [78, 60, 120]);
    // Read it back with Node's own zlib: the encoder's checksums must be right.
    let i = 8, idat = [], ihdr = null;
    while (i < png.length) {
      const n = Buffer.from(png.slice(i, i + 4)).readUInt32BE(0), type = Buffer.from(png.slice(i + 4, i + 8)).toString();
      if (type === "IHDR") ihdr = png.slice(i + 8, i + 8 + n);
      if (type === "IDAT") idat.push(Buffer.from(png.slice(i + 8, i + 8 + n)));
      i += 12 + n;
    }
    const raw = zlib.inflateSync(Buffer.concat(idat));
    t.ok(V.isPng(png) && Buffer.from(ihdr).readUInt32BE(0) === 40 && raw.length === (1 + 40 * 3) * 60 && raw[1] === 78 && raw[3] === 120,
      "the placeholder picture is a real PNG: the right size and colour, readable by a standard decoder");
    const big = V.solidPng(400, 600, [1, 2, 3]);
    t.ok(zlib.inflateSync(Buffer.concat((() => { const out = []; let j = 8; while (j < big.length) { const n = Buffer.from(big.slice(j, j + 4)).readUInt32BE(0);
      if (Buffer.from(big.slice(j + 4, j + 8)).toString() === "IDAT") out.push(Buffer.from(big.slice(j + 8, j + 8 + n))); j += 12 + n; } return out; })())).length === (1 + 400 * 3) * 600,
      "a full-size one (several deflate blocks) too");

    const v3 = V.newCardPayload({ name: "  Ada  ", description: "A clockmaker.", tags: ["victorian", ""] });
    t.ok(v3.spec === "chara_card_v3" && v3.data.name === "Ada" && v3.data.tags.join() === "victorian" && Array.isArray(v3.data.alternate_greetings),
      "a new card has every spec field, the name trimmed and empty tags dropped");
    t.eq(V.newCardPayload({}).data.name, "New card", "a nameless one is called New card");
    const card = await V.parseCardBytes(V.writeCardIntoPng(big, v3, V.buildV2Payload(v3)), "Ada.png");
    t.ok(card.ok && card.data.name === "Ada" && card.data.description === "A clockmaker.", "written into the placeholder picture, it reads back as a card");
    t.ok(V.placeholderColor("Ada").length === 3 && V.placeholderColor("Ada").join() === V.placeholderColor("Ada").join(), "each name always gets the same colour");
  }

  console.log("\nhostile card files");
  {
    const zlib = require("zlib");
    const png = PNG_1PX;
    const withChunk = (type, data) => {
      const iend = png.length - 12;
      return new Uint8Array(Buffer.concat([Buffer.from(png.subarray(0, iend)), Buffer.from(V.makeChunk(type, data)), Buffer.from(png.subarray(iend))]));
    };
    const ztxt = (key, payload) => Buffer.concat([Buffer.from(key + "\0\0", "latin1"), zlib.deflateSync(payload)]);

    // A "decompression bomb": about 80 KB that unpacks to 80 MB.
    const bomb = Buffer.alloc(80 * 1024 * 1024, 0x41);
    let r = await V.parseCardBytes(withChunk("zTXt", ztxt("chara", bomb)), "bomb.png");
    t.ok(!r.ok, "a card chunk that unpacks to over 64 MB is refused, not unpacked", r.err);
    const before = process.memoryUsage().rss;
    r = await V.parseCardBytes(withChunk("zTXt", ztxt("Comment", bomb)), "other.png");
    t.ok(!r.ok && process.memoryUsage().rss - before < 40 * 1024 * 1024, "and a compressed chunk that isn't card data is never unpacked at all");

    // A normal compressed card still reads.
    const card = Buffer.from(Buffer.from(JSON.stringify(ORIGINAL)).toString("base64"), "latin1");
    r = await V.parseCardBytes(withChunk("zTXt", ztxt("chara", card)), "ok.png");
    t.ok(r.ok && r.data.name === "Ada", "a real card in a compressed chunk still reads");

    // Keys that try to reach Object.prototype.
    const evil = JSON.parse('{"spec":"chara_card_v2","data":{"name":"Evil","description":"x","__proto__":{"polluted":true},"constructor":{"prototype":{"polluted2":true}},"tags":["a"],"extensions":{"__proto__":{"polluted3":true}}}}');
    r = await V.parseCardBytes(enc(evil), "evil.json");
    t.ok(r.ok && r.data.name === "Evil" && ({}).polluted === undefined && ({}).polluted2 === undefined && ({}).polluted3 === undefined,
      "a card with __proto__ and constructor keys reads, and changes nothing outside itself");
    r = await V.parseCardBytes(withChunk("tEXt", Buffer.from("__proto__\0x", "latin1")), "proto.png");
    t.ok(!r.ok && ({}).x === undefined, "a PNG chunk named __proto__ is just an odd name");

    // Names a card can't safely have on disk.
    t.eq(["CON", "nul", "Com1", "LPT9", "Ada.", "Ada  ", "a/b:c", "  "].map(V.safeFileName),
      ["_CON", "_nul", "_Com1", "_LPT9", "Ada", "Ada", "a_b_c", "card"], "file names never become Windows devices or lose a trailing dot");
    t.eq(["Aux. The Wanderer", "con.artist", "Nul.Void", "COM¹", "Lpt³.x", "Connie", "Auxiliary", "Com10"].map(V.safeFileName),
      ["_Aux. The Wanderer", "_con.artist", "_Nul.Void", "_COM¹", "_Lpt³.x", "Connie", "Auxiliary", "Com10"],
      "nor does a name that starts with a device name and a dot (Windows reads \"aux.anything\" as AUX), while names that only begin with the letters stay");
  }

  console.log("\nodd card files that should still read");
  {
    // A lorebook with an empty slot (null) in its entries: the card reads, the slot is skipped.
    const holey = { spec: "chara_card_v2", data: { name: "Holey", description: "x",
      character_book: { entries: [null, { keys: ["k"], content: "kept" }, null] } } };
    let r = await V.parseCardBytes(enc(holey), "holey.json");
    t.ok(r.ok && r.data.lorebook.entries.length === 1 && r.data.lorebook.entries[0].content === "kept",
      "a lorebook with null entries still reads, skipping them", r.err);
    t.eq(r.ok && r.data.lorebook.entries[0].idx, 1, "and each entry keeps its place in the file's list, so a save writes over the right one");
    r = await V.parseCardBytes(V.writeCardIntoPng(PNG_1PX, holey, holey), "holey.png");
    t.ok(r.ok && r.data.name === "Holey", "the same in a PNG", r.err);

    // A .charx whose card.json isn't at the top: another file merely ending in card.json isn't it.
    global.JSZip = require("../lib/jszip.min.js");
    const zip = new JSZip();
    zip.file("assets/discard.json", JSON.stringify({ name: "Wrong", description: "not the card" }));
    zip.file("x/card.json", JSON.stringify({ spec: "chara_card_v2", data: { name: "Right", description: "the card" } }));
    r = await V.parseCardBytes(await zip.generateAsync({ type: "uint8array" }), "nested.charx");
    t.eq(r.ok && r.data.name, "Right", "a .charx reads its card.json, not a file like discard.json");
  }

  console.log("\na big card is read in full when only part of it fits the first read");
  {
    // Save to card writes chara (v2) then ccv3 (v3). A card big enough that chara fits
    // in the scan's first read but ccv3 doesn't must still be read as v3, or the
    // v3-only fields vanish from the vault and the next save writes them empty.
    const v3 = V.newCardPayload({ name: "Big", description: "x".repeat(260000), first_mes: "hi" });
    v3.data.group_only_greetings = ["Hello, all of you."];
    v3.data.nickname = "Biggs";
    const png = V.writeCardIntoPng(PNG_1PX, v3, V.buildV2Payload(v3));
    t.ok(png.length > V.SCAN_HEAD_BYTES, "the test card is bigger than the first read (" + png.length + " bytes)");
    const file = new File([png], "Big.png", { lastModified: 1 });
    const out = await V.processCardFile({ id: "r1" }, { rel: "Big.png", dir: "", file: "Big.png", ext: "png" }, file);
    t.eq(out.rec.spec, "v3", "the scan finds the v3 data");
    t.eq([out.body.__val.group_only_greetings, out.body.__val.nickname], [["Hello, all of you."], "Biggs"],
      "and keeps the group-only greetings and nickname");
  }

  console.log("\na cut-off card file says so, in words");
  {
    // A download that stopped short: the picture's data runs past the end of
    // the file, with no card text before the cut. The card panel shows the
    // record's err as the reason, so it has to be words, not an internal marker.
    const png = V.solidPng(40, 40, [5, 5, 5]);
    const cut = png.subarray(0, png.length - 30);
    const small = (await V.processCardFile({ id: "r1" }, { rel: "Cut.png", dir: "", file: "Cut.png", ext: "png" }, new File([cut], "Cut.png", { lastModified: 1 }))).rec;
    t.ok(!small.ok && /cut off/.test(small.err) && !/__/.test(small.err), "a small cut-off PNG is unreadable, and its reason says it's cut off", small.err);
    const big = new Uint8Array(V.SCAN_HEAD_BYTES + 100000);
    big.set(png.subarray(0, 33));
    new DataView(big.buffer).setUint32(33, big.length);   // an IDAT longer than the file
    big.set([73, 68, 65, 84], 37);
    const large = (await V.processCardFile({ id: "r1" }, { rel: "Cut2.png", dir: "", file: "Cut2.png", ext: "png" }, new File([big], "Cut2.png", { lastModified: 1 }))).rec;
    t.ok(!large.ok && /cut off/.test(large.err) && !/__/.test(large.err), "so does one bigger than the scan's first read", large.err);
    const whole = (await V.processCardFile({ id: "r1" }, { rel: "Pic.png", dir: "", file: "Pic.png", ext: "png" }, new File([png], "Pic.png", { lastModified: 1 }))).rec;
    t.ok(/No embedded card data/.test(whole.err), "a whole picture with no card still says it has no card data");
  }

  console.log("\nbackups made by Save to card are never indexed");
  {
    // A folder tree of fake handles, the shape listCardFiles walks.
    const dir = (name, kids) => ({ kind: "directory", name, values: async function* () { for (const k of kids) yield k; } });
    const file = (name) => ({ kind: "file", name });
    const root = dir("Cards", [
      file("Ada.png"),
      dir("_vault backups", [file("Ada 2026-10-02 1200.png"), file("Bram 2026-10-02 1201.png")]),
      dir("_vault trash", [file("Cora.png")]),
      dir("Fantasy", [file("Dain.json"), dir("_vault backups", [file("Dain old.json")])]),
    ]);
    const acc = [], dirs = [];
    await V.listCardFiles(root, "", acc, null, 0, dirs);
    t.eq(acc.map((x) => x.rel).sort().join(", "), "Ada.png, Fantasy/Dain.json, _vault trash/Cora.png",
      "cards, subfolders and the trash are listed; nothing in a _vault backups folder is");
    t.ok(dirs.every((d) => !/_vault backups/.test(d)), "and the backup folder isn't in the folder tree", dirs);

    const data = dir("Cards", [file("Ada.png"), dir("_vault data", [file("rp-card-vault-data 20261002-120000.json")])]);
    const acc2 = [];
    await V.listCardFiles(data, "", acc2, null, 0, []);
    t.eq(acc2.map((x) => x.rel).join(), "Ada.png", "nor anything in _vault data (vault-data backups are .json, which would look like cards)");
  }

  console.log("\na rescan only drops the cards whose files are really gone");
  {
    const cardJson = (n) => new TextEncoder().encode(JSON.stringify({ spec: "chara_card_v2", spec_version: "2.0", data: { name: n, description: "About " + n, first_mes: "Hi." } }));
    // fail: { open: file name whose getFile() throws, list: folder name whose listing throws after one entry,
    //         extra: one more file at the top, missing: a file listed but "not found" when opened }
    const tree = (fail) => {
      fail = fail || {};
      const file = (name) => ({ kind: "file", name, async getFile() {
        if (fail.open === name) throw new Error("The file is in use");
        if (fail.missing === name) throw Object.assign(new Error("A requested file or directory could not be found at the time an operation was processed."), { name: "NotFoundError" });
        return new File([cardJson(name)], name, { lastModified: 1 });
      } });
      const dir = (name, kids) => ({ kind: "directory", name,
        async queryPermission() { return "granted"; }, async requestPermission() { return "granted"; },
        values: async function* () {
          for (let i = 0; i < kids.length; i++) {
            if (fail.list === name && i === 1) throw Object.assign(new Error("A requested file or directory could not be found"), { name: "NotFoundError" });
            yield kids[i];
          }
        } });
      return dir("Cards", [file("Ada.json"), file("Bram.json"), file("Cora.json"),
        dir("Old", [file("Dain.json"), file("Edda.json")])].concat(fail.extra ? [file(fail.extra)] : []));
    };
    const root = (fail) => ({ id: "r1", name: "Cards", role: "library", handle: tree(fail) });
    const go = { stop: false };
    const first = await V.scanRoot(root(), new Map(), go, () => {});
    const all = first.records.map((r) => r.rel).sort().join(", ");
    t.eq(all, "Ada.json, Bram.json, Cora.json, Old/Dain.json, Old/Edda.json", "a first scan finds every card");
    const known = () => new Map(first.records.map((r) => [r.id, r]));

    // Stop pressed while the first card is being read.
    let looks = 0;
    const stopAfterOne = { get stop() { return looks++ > 0; } };
    const stopped = await V.scanRoot(root(), known(), stopAfterOne, () => {});
    t.eq(stopped.removed, [], "stopping a rescan part-way removes nothing");
    t.eq(stopped.records.map((r) => r.rel).sort().join(", "), all, "and the cards it hadn't reached yet stay indexed");

    const locked = await V.scanRoot(root({ open: "Bram.json" }), known(), go, () => {});
    t.ok(locked.records.some((r) => r.rel === "Bram.json") && !locked.removed.length,
      "a card file that can't be opened just now keeps its record", locked.records.map((r) => r.rel).join());

    // Chrome and Edge list a file whose full path is over Windows' 260 characters, then can't open it.
    const long = "I Was Just Walking Home Through Gotham When Supergirl Landed in Front of Me, Said She Spotted Me From the Sky and Couldn't Focus on Anything Else.json";
    const longScan = await V.scanRoot(root({ extra: long, missing: long }), known(), go, () => {});
    const lr = longScan.records.find((r) => r.rel === long);
    t.ok(lr && !lr.ok && lr.unopened, "a card file that's listed but can't be opened is indexed as unreadable, not left out", lr);
    t.ok(lr && /260-character limit/.test(lr.err) && /file name alone is \d+ characters/.test(lr.err) && /Rename it/.test(lr.err),
      "and says why, and what to do", lr && lr.err);
    t.eq(longScan.unopened.map((r) => r.rel), [long], "the scan reports it, so the vault can say so");
    const fresh = await V.scanRoot(root({ open: "Bram.json", extra: long, missing: long }), new Map(), go, () => {});
    const fb = fresh.records.find((r) => r.rel === "Bram.json");
    t.ok(fb && !fb.ok && /^Couldn't open the file: The file is in use/.test(fb.err), "one never read before that can't be opened says the error as it is", fb && fb.err);
    t.ok(fb && lr && fb.fp !== fresh.records.find((r) => r.rel === long).fp, "two unopened cards aren't taken for duplicates of each other");
    const later = await V.scanRoot(root(), new Map(longScan.records.map((r) => [r.id, r])), go, () => {});
    t.ok(!later.records.some((r) => r.rel === long) && later.removed.includes(lr.id), "once it's renamed, the unreadable entry goes");

    // Full re-parse, and cards whose text isn't cached: read again, even when
    // size and date say unchanged, and still removed if their files are gone.
    const knownPlus = () => {
      const m = known();
      const ada = m.get("r1:Ada.json");
      m.set(ada.id, Object.assign({}, ada, { name: "Stale" }));
      m.set("r1:Gone.json", Object.assign({}, ada, { id: "r1:Gone.json", rel: "Gone.json", file: "Gone.json" }));
      return m;
    };
    for (const [how, reparse] of [["all", true], ["by id", new Set(["r1:Ada.json", "r1:Gone.json"])]]) {
      const again = await V.scanRoot(root(), knownPlus(), go, () => {}, reparse);
      t.eq(again.records.find((r) => r.rel === "Ada.json").name, "Ada.json", "a card read again (" + how + ") is read from its file");
      t.eq(again.removed, ["r1:Gone.json"], "and a card read again whose file is gone is removed (" + how + ")");
    }
    t.eq((await V.scanRoot(root(), knownPlus(), go, () => {})).records.find((r) => r.rel === "Ada.json").name, "Stale",
      "a plain rescan still reuses an unchanged card's record");
    looks = 0;
    const stoppedAll = await V.scanRoot(root(), known(), stopAfterOne, () => {}, true);
    t.eq([stoppedAll.removed, stoppedAll.records.length], [[], 5], "stopping a full re-parse keeps the cards it hadn't reached");

    let res, threw = null;
    try { res = await V.scanRoot(root({ list: "Old" }), known(), go, () => {}); } catch (e) { threw = e; }
    t.ok(!threw, "a subfolder that can't be listed doesn't make the scan fail", threw && threw.message);
    t.ok(res && !res.removed.length && res.records.some((r) => r.rel === "Old/Edda.json"),
      "and the cards in it that weren't listed stay indexed", res && JSON.stringify(res.removed));

    threw = null;
    try { res = await V.scanRoot(root({ list: "Cards" }), known(), go, () => {}); } catch (e) { threw = e; }
    t.ok(!threw && res && res.error && !res.removed.length,
      "a folder that can't be listed at all is reported as an error, with nothing removed", threw ? threw.message : res && res.error);

    const file = (n) => ({ rel: n, dir: "", file: n, ext: "json", fileObj: new File([cardJson(n)], n, { lastModified: 2 }) });
    const imp = { id: "imp:cards", name: "cards", mode: "import" };
    looks = 0;
    V.IMPORT_PENDING.set(imp.id, ["Ada.json", "Bram.json", "Cora.json"].map(file));
    const impKnown = new Map((await V.scanImportRoot(imp, new Map(), go, () => {})).records.map((r) => [r.id, r]));
    V.IMPORT_PENDING.set(imp.id, ["Ada.json", "Bram.json", "Cora.json"].map(file));
    const impStopped = await V.scanImportRoot(imp, impKnown, stopAfterOne, () => {});
    t.eq([impStopped.removed, impStopped.records.length], [[], 3], "stopping the scan of an imported folder removes nothing either");
  }

  console.log("\nold backups of a card are pruned, and nothing else");
  {
    const names = [
      "Ada 20261001-090000.png", "Ada 20261002-090000.png", "Ada 20261002-090000 (2).png",
      "Ada 20260901-120000.png", "Ada 20261003-080000.png",
      "Ada 2 20260101-000000.png",            // another card, "Ada 2"
      "Ada 20261001-090000.json",             // another file type
      "Ada notes.txt", "Ada.png", "readme.md", // not backups at all
      "Bram 20250101-000000.png",
    ];
    const gone = V.backupsToPrune(names, "Ada.png", 3);
    t.eq(gone.sort().join(" | "), "Ada 20260901-120000.png | Ada 20261001-090000.png",
      "keeping 3, the two oldest of Ada.png's own backups go (a same-second \" (2)\" counts as newer)");
    t.eq(V.backupsToPrune(names, "Ada.png", 2).sort().join(" | "), "Ada 20260901-120000.png | Ada 20261001-090000.png | Ada 20261002-090000.png",
      "keeping 2, the \" (2)\" is kept over the first copy from that same second");
    t.eq(V.backupsToPrune(["ada 20260101-000000.PNG", "ADA 20260102-000000.png"], "Ada.png", 1).join(), "ada 20260101-000000.PNG",
      "a card renamed only in case still prunes its old backups");
    t.eq(V.backupsToPrune(names, "Ada.png", 0).length, 0, "keep 0 means keep every backup");
    t.eq(V.backupsToPrune(names, "Ada.png", 10).length, 0, "fewer than the limit: nothing goes");
    t.eq(V.backupsToPrune(names, "Ada 2.png", 0).length + V.backupsToPrune(names, "Ada 2.png", 1).length, 0, "\"Ada 2\" has only one");
    t.eq(V.backupsToPrune(["C++ (v2) 20260101-000000.json", "C++ (v2) 20260102-000000.json"], "C++ (v2).json", 1).join(),
      "C++ (v2) 20260101-000000.json", "names with regex characters work");
    t.eq(V.backupsToPrune(names, "Ada.png", 1, "Ada 20260901-120000.png").sort().join(" | "),
      "Ada 20261001-090000.png | Ada 20261002-090000 (2).png | Ada 20261002-090000.png | Ada 20261003-080000.png",
      "the backup named as the newest is kept, whatever its stamp says");
  }

  console.log("\nthe backup a save has just made is never the one pruned");
  {
    // After the clock goes back (the autumn hour change, or a fast clock put
    // right), older backups can carry later stamps than the one just made.
    const fsys = memFs("Cards");
    const root = { id: "r", name: "Cards", handle: fsys.handle };
    const v3 = V.newCardPayload({ name: "Ada" });
    const bytes = V.writeCardIntoPng(PNG_1PX, v3, V.buildV2Payload(v3));
    fsys.put("Ada.png", bytes);
    for (const s of ["20991101-015000", "20991101-015500", "20991101-015800"]) fsys.put("_vault backups/Ada " + s + ".png", new Uint8Array([1]));
    const parsed = await V.parseCardBytes(bytes, "Ada.png");
    const rec = { id: "r:Ada.png", rootId: "r", rel: "Ada.png", dir: "", file: "Ada.png", ext: "png" };
    const res = await V.saveCardToFile(rec, parsed.data, { fields: { description: "Edited." } }, [root], { keep: 3 });
    const made = res.backupPath.split("/").pop();
    const kept = fsys.list("_vault backups");
    t.ok(kept.length === 3 && kept.includes(made) && V.sameBytes(fsys.get("_vault backups/" + made), bytes),
      "keeping 3, the new backup (" + made + ") stays and one of the later-stamped ones goes", kept);
  }

  t.done();
}

main().catch((e) => { console.error("harness error:", e && e.stack || e); process.exit(1); });
