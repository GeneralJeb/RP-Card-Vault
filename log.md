# Log

Newest first. Each run adds one entry: the date, the section checked, GitHub issues seen, what was found (confirmed bugs with their pull requests; suspicions that couldn't be reproduced, and why; or nothing), what was queued, and any proposals round opened.

## 2027-01-01 — section 10, The local server: who may use it, what it serves, starting and stopping

On `dev` at b77eab9 (#128, #129 and #130 merged on 2027-01-01). `serve.js`, `SECURITY.md` and the section's tests haven't changed since section 10 was read in full on 2026-12-19.

**Issues:** #131 (round 6, opened today by the panel), with nothing ticked. No others open. **Own pull requests:** none open (#128, #129 and #130 merged; #129 had `dev` merged in first to resolve the browser-test conflict with #128, and its Mac job then ran and passed).

**Queued bug:** the Dupes mislabel. The merged fixes didn't touch `detectDupes` or `byteSignature`, so it's unchanged. Still deferred.

**Read:** the `shutdown` route and `--restart` handling again (`server.on("error")`, `probeExisting`, `requestShutdown`). The section's three suites pass (127, 92 and 152 checks).

**Checked, not bugs:** `shutdown` sits behind `vaultGuard` like every `/__vault/` route; `--restart` only asks a server that answers as the vault to stand down, once, and waits for the port before listening.

**Findings:** nothing found.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-31 — section 9, The local server: AI relay, destinations and workspace

On `dev` at 6e0505c, unchanged. `serve.js` hasn't changed since section 9 was read in full on 2026-12-18.

**Issues:** none open. Nothing new ticked on the proposal issues. **Own pull requests:**
- #128 and #130: green and conflict-free. A reminder was sent.
- #129: still waiting only on its Mac job (no runner twice); the owner has been told.

**Queued bug:** the Dupes mislabel. `dev` hasn't changed, so it's unchanged. Still deferred.

**Read:** the agent workspace routes again (`wsResolve`, `wsWritable`, `wsNeedVer`, `wsWriteFile`, `wsRoute`'s list, read, write and delete), since the rest of the section is unchanged from the 12-18 reading. The section's three suites pass (114, 92 and 67 checks).

**Checked, not bugs:**
- A path is refused if it's absolute, has `..`, a colon, a Windows device name or a trailing dot or space, or if its nearest existing part resolves outside the folder.
- Only text extensions can be written; a change needs the `ver` it was read at; writes go through a temporary file.

**Findings:** nothing found.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-30 — section 8, The agent chat

On `dev` at 6e0505c, unchanged.

**Issues:** none open. Nothing new ticked on the proposal issues. **Own pull requests:**
- #128 and #130: green and conflict-free, waiting a day or more. A reminder was sent.
- #129: green except the Mac job, cancelled for want of a runner on the first run and on the one re-run (2026-12-30). The owner was told it waits only on that.

**Queued bug:** the Dupes mislabel. `dev` hasn't changed, so it's unchanged. Still deferred.

**Read:**
- `AGENT_TOOL_IMPL`: `list_cards`, `grep_cards`, `read_card`, `list_duplicates`, `inspect_card`, `read_proposals`, `propose_flag_removal`, `edit_card_text`, `rewrite_card_text`;
- `agentMatchCards`, `agentFindCard`, `agentChangeCard`, `agentBulkTagChanges`.

**Checked, not bugs:**
- Private cards are left out of `list_cards`, `grep_cards` and similar groups; `agentFindCard` refuses them by id; a duplicate group shows a private member only as "a private card".
- Every text change goes through the read check (`agentCheckRead`) and lands in Proposed changes; Read-only mode refuses it.
- A bulk tag change that brings card tags back to the file's stores no edit.

**Noted, for the owner (design, not changed):** the same card in a private folder and in an ordinary one shares one edit record (by fingerprint). So the agent, working on the ordinary copy, sees notes typed on the private copy (`inspect_card`), and its proposals show on the private copy too. The card text itself is already outside the private folder, so whether vault notes on it should count as private is the owner's call.

**Findings:** nothing found.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-29 — section 7, AI prompts and the ✦ AI tab

On `dev` at 6e0505c, unchanged.

**Issues:** none open. Nothing new ticked on the proposal issues. **Own pull requests:**
- #128: green and conflict-free, waiting over a day. A reminder was sent.
- #129: every check green but the Mac job, cancelled after 15 minutes with no runner (0 steps). Re-run once; it's queued.

**Queued bug:** the Dupes mislabel. `dev` hasn't changed, so it's unchanged. Still deferred.

**Read:**
- `interpretAiResult`, `proposalOf`, `mergeProposal`, `proposalWithout`, `proposalAcceptPatch` and the stale checks (`proposalFieldIsStale`, `proposalGreetingsIsStale`, `basisIsStale`);
- `buildCardContext`, `buildFieldContext`, `aiBuildRequest`, `aiSentSummary`;
- the page's `runAi` (where an answer lands if the card was saved meanwhile) and the ✦ AI tab's run and re-propose.

**Checked, not bugs:**
- A rewrite answered after the card was saved goes to the card's new fingerprint and shows as out of date (its base is the old text).
- Re-proposing a cached answer keeps its original base, so it can't overwrite newer text.
- `{{tags}}` includes vault-only tags, as the panel's hint says.

**Findings:**
- **Confirmed: accepting tag changes that brought a card's tags back to the file's left a phantom change.** `proposalAcceptPatch` always set `edit.tags`, so taking off a hand-added tag through a suggestion left "Save to card (1)" and a place under Unsaved edits with nothing to write. Reproduced with the page's own functions in Node. Fixed in [#130](https://github.com/GeneralJeb/RP-Card-Vault/pull/130) through `tagsPatch`, as hand edits do. Two new ai-pure checks fail on `dev` and pass with the fix.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-28 — section 6, Tags, flags, saved views and search

On `dev` at 6e0505c, unchanged.

**Issues:** none open. Nothing new ticked on the proposal issues. **Own pull requests:** #128, green and conflict-free since 2026-12-28 01:05 UTC. A reminder was sent.

**Queued bug:** the Dupes mislabel. `dev` hasn't changed, so it's unchanged. Still deferred.

**Read:**
- `6. TAG SYSTEM`: `normTagName`, `resolveTags`, `filterTagList`, `buildTagIndex`, `suggestTagMerges`;
- the tag manager's alias, hide and pin actions;
- `countedCards`, `tagIndex`, `flagCounts` and their reuse since #127 (`TAG_COUNT_FIELDS`, `keepIfSameOn`);
- the grid's filter, saved views (`cleanFilters`, `viewFiltersFor`), `searchBlobFor` and `16. DEEP SEARCH`.

**Checked, not bugs:**
- The tag and flag counts read only `TAG_COUNT_FIELDS` plus `inTrash`, so #127's reuse can't leave them stale.
- An alias cycle (A→B, B→A) would leave both tags apart, but the tag manager can't make one: a tag merged away is no longer listed to merge into.
- A tag filter on a tag later merged away can still be cleared from the active-tags row.

**Findings:**
- **Confirmed: search ignored unsaved text edits.** Deep text read the file's text from the bodies cache, so after a description edit not yet saved, a word you'd added didn't find the card and a word you'd taken out still did. The quick search's `descPreview` was the file's too. Reproduced in a browser. Fixed in [#129](https://github.com/GeneralJeb/RP-Card-Vault/pull/129): `deepSearchText` searches the card with its edited fields, greetings and lorebook; the deep search runs again when text edits change; `descPreview` follows an edited description. The new browser step fails on `dev` (2 checks) and passes with the fix. #128 and #129 add browser steps at the same spot, so the second to merge will need `dev` merged in.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-27 — section 5, Edits, Save to card, backups and history

On `dev` at 6e0505c (#127, round 5, merged on 2026-12-27). The session's container was new, so the `../maintenance` worktree was added again and `npm ci` run.

**Issues:** none open (#121 closed). **Own pull requests:** none open at the start.

**Queued bug:** the Dupes mislabel. #127 didn't touch `detectDupes`, so it's unchanged. Still deferred.

**Read:**
- `effectiveField`, `editAfterSave`, `mergeEditRecords`, `versionCarryPlan`, `editsFollowingCards`, `changedFingerprints`;
- `saveCardToFile`, `replaceCardFileBytes`, `restoreCardBackup`, `cardReplacementBytes`, `keptOnReplace`, `backupsToPrune`;
- the page's `writeCardEdits`, `saveToCard`, `saveManyToCard`, `restoreBackup`, `replaceCard`, and the scan's changed-outside marks.

**Checked, not bugs:**
- Save to card builds from the file as it is now, refuses a file changed since the last read, verifies byte for byte and puts the original back on any mismatch. Pruning runs only after the write is verified.
- Replace and restore back up first and read back what they wrote.

**Findings:**
- **Confirmed: saving one copy of a card took the other copy's record away.** Copies share one edit record by fingerprint. `writeCardEdits` deleted the old fingerprint's record after a save even when another copy still had it, so the unsaved copy lost its notes, favourite, rating, flags, vault tags and pending changes, and its AI answers moved. (`editsFollowingCards` already keeps the record for outside edits.) Reproduced in a browser: two copies, favourited and edited, Save to card on one; no record left for the other. Fixed in [#128](https://github.com/GeneralJeb/RP-Card-Vault/pull/128): the record and answers stay while another card uses them, and the rescan after a save no longer moves the saved card's record again. New browser step fails on `dev` (2 checks) and passes with the fix.
- **Suspected, not reproduced:** `saveCardToFile`'s stale check uses `byteSignature`, which samples files over 320 KB, so a same-length outside edit in an unsampled part of a big card could pass it. The save still builds from the file's current card, so only a field also edited in the vault would be overwritten. Same root as the queued Dupes mislabel; not tried.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-26 — section 4, Folders, moves, trash and renames; round 5 built

On `dev` at 9bb845b (#126 merged on 2026-12-26).

**Issues:** #121 (round 5) has proposals 1–4 ticked, built today in #127. Earlier ticks hadn't saved in the owner's browser. While looking into that, `mark-issues.py`'s status lines turned out to start with their hidden marker, which GitHub showed as raw HTML (asterisks visible). The markers now go at the end of the line, and the issue's line endings are kept (44b760e). **Own pull requests:** none open at the start.

**Queued bug:** the Dupes mislabel. #126 changed only version groups, so it's unchanged. Still deferred.

**Read:**
- `moveCardTo`, `renameCardFile` and `planRename`;
- the Reference-folder checks they make.

**Checked, not bugs:**
- A move reads the original, writes the copy, compares it byte for byte (size, then every byte), and only then removes the original.
- A destination that's the source folder under another spelling (`isSameEntry`) is refused before anything is read.
- A rename works the same way, and a rename onto the file itself is caught.
- Reference and imported folders are refused for both moves and renames.
- Not a bug: a rename that only changes the name's capitals is skipped as "already named that". Windows can't tell those names apart, so it's by design. A missing feature, not a fault.

**Findings:** nothing found.

**Feature built:** round 5 (#121) proposals 1–4, in [#127](https://github.com/GeneralJeb/RP-Card-Vault/pull/127):
1. Typing in a card stays quick: `buildRecord`, `reuseRecords` and `keepIfSameOn`. A note keystroke's list work goes from 34.7 to 0.7 ms at 5,000 cards, and from 64.8 to 2.1 ms at 10,000.
2. Replace keeps the V3 fields the incoming file has no key for.
3. What was sent keeps a header for every request.
4. The launchers have no Python fallback, and the Linux and Mac CI jobs run Node 24.

Proposal 5 wasn't ticked.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-25 — section 3, Duplicates, versions and filing from the inbox

On `dev` at fa358f8, unchanged.

**Issues:** #121 (round 5), with nothing ticked. **Own pull requests:** none open at the start. (#125 is the owner's own "Dev" pull request, closed.)

**Queued bug:** the Dupes mislabel. `dev` hasn't changed, so it's unchanged. Still deferred.

**Read:**
- `detectDupes`, `versionSets`, `sameCardVersions`, `versionGroupKey`, `creatorKnown`, `looseFingerprint` and `makeDupeExcluder`;
- `diffText`, `diffSides` and `similarity`;
- the Dupes dialog's "not duplicates" verdict (`setDupeVerdict`).

**Probes:**
- `diffText` with 3,000 random pairs (with emoji, accents, blank lines and runs of spaces) and a 3,000-word paragraph-mode text: every diff rebuilds both texts exactly, and `similarity` stays within 0 to 1.

**Findings:**
- **Confirmed: a version group marked "Not duplicates" came back when a card of the same name came or went.** `versionGroupKey` keys a group by name and creator when it's every card of that name, and by its texts otherwise. So an unrelated "Alice" arriving changed the key of a marked pair of Alices, and the pair was back on Version drift. Removing a namesake did the same the other way round. Reproduced with `detectDupes` on scanned cards. Two new card-files checks fail on `dev`. Fixed in [#126](https://github.com/GeneralJeb/RP-Card-Vault/pull/126): either key counts, the name-and-creator key only when no other group of the name shares it.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-24 — section 2, Scanning and the index

On `dev` at fa358f8 (#123 and #124 merged on 2026-12-24). The session's container was new, so the `../maintenance` worktree was added again and `npm ci` run.

**Issues:** #121 (round 5), with nothing ticked. **Own pull requests:** none open. #123 and #124 were merged.

**Queued bug:** the Dupes mislabel. #123 and #124 didn't touch Dupes, so it's unchanged. Still deferred.

**Read:**
- `scanRoot` and `scanImportRoot`, `listCardFiles` and `listCardDir`, `reusableRecord` and `withAnimated`;
- what a stopped scan or an unreadable folder keeps;
- `probeStorage` and `probeReads`, with their start-up use.

Tests: `store` (99 checks) and `card-files` (360), both passing.

**Checked, not bugs:**
- A card whose file can't be opened keeps its record if it was read before, and is otherwise listed as unreadable with the reason.
- A stopped scan, or a folder that couldn't be read, keeps the records it didn't reach, so nothing is dropped as "gone".
- An import folder with no files this session keeps its whole index.
- Before loading, start-up reads the stores it relies on. A failed read loads and writes nothing, so it can't be taken for an empty vault.

**Noted, not a bug:** `listCardFiles` stops at 12 levels of folders. A folder 13 levels down shows in the tree (it's recorded before the depth check), but its cards aren't listed, and nothing says why. Libraries that deep are unlikely. It's a guard, not a mistake, and nothing was changed.

**Findings:** nothing found.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-23 — section 1, Card files: reading and writing every format

On `dev` at b1103f5, unchanged. The rotation starts its second round.

**Issues:** #121 (round 5), with nothing ticked. **Own pull requests:**
- #123 is green and conflict-free. Its daily reminder was sent.
- #124 has every check green but macOS, which GitHub cancelled twice with no runner ("not acquired by Runner … capacity constraints"). The one allowed re-run was used on 2026-12-22, and the owner was told. Today's reminder mentions it again.

**Queued bug:** the Dupes mislabel. `dev` hasn't changed, so it's unchanged. Still deferred.

**Read:** in `4. PNG CHUNK READER / WRITER`:
- `readPngChunks`, `limitedBytes`, `inflateRaw` and `extractPngText`;
- `makeChunk`, `makeTextChunk` and `writeCardIntoPng`.

Also `parseCardBytes` (JSON, .charx and PNG, with the choice between ccv3, chara and character). Tests: `card-files` (360 checks), passing.

**Checked, not bugs:**
- A chunk length over 2^31 or past the end of the file stops the walk and marks the file cut off.
- Compressed card chunks are capped at 64 MB unpacked, so a decompression bomb is refused.
- A .charx's card.json is checked against the cap before it's unpacked.
- Chunk names go into a map with no prototype.

**Suspected, not reproduced:** a PNG with two `chara` (or two `ccv3`) chunks is read from the last one. A probe with "First" then "Second" reads "Second". Front ends may read the first. From memory, SillyTavern's parser takes the first match. If so, the vault would show a different card than the front end for such a file. That couldn't be checked against SillyTavern here, so nothing was changed. Save to card writes a single chunk of each, so a saved file is unambiguous.

**Findings:** nothing confirmed.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-22 — section 14, Dialogs, Settings and the app's wiring (scans)

On `dev` at b1103f5, unchanged.

**Issues:** #121 (round 5), with nothing ticked. **Own pull requests:** #123 is green and conflict-free, waiting since 2026-12-21. Today's "Still waiting for you to merge" reminder was sent.

**Queued bug:** the Dupes mislabel. `dev` hasn't changed, so it's unchanged. Still deferred.

**Read:** `17. MAIN APP`, its scan wiring:
- `runScan`, from start to end: the stop object, the merge into state, the folder records, the toast and the backup after it;
- every place a scan starts: 19 call sites, from the toolbar, the folder menu, the RootsModal, saves, restores and moves;
- the jobs that refuse while `scan.running`;
- the Stop button.

**Findings:**
- **Confirmed: Stop didn't stop a scan after "Rescan this folder" was used during it.** The folder menu's item wasn't disabled during a scan, unlike the toolbar's Rescan. A second `runScan` replaces `stopRef.current`, so Stop reached only the second scan, and the first ran to the end.

  Reproduced in Chromium on 2,500 changed JSON cards:

  | | Stop → idle | files read after Stop |
  |---|---|---|
  | control | 0.8 s | 26 |
  | with "Rescan this folder" first (`dev`) | 5.9 s | ~2,400 |
  | fixed | 0.9 s | 18 |

  Fixed in [#124](https://github.com/GeneralJeb/RP-Card-Vault/pull/124). Its new browser step holds file reads and counts the scans waiting: 2 on `dev`, 1 with the fix.

**Suspected, not reproduced:** the quiet rescans after the vault's own writes call `runScan` without that check too:
- Save to card from the panel;
- putting a backup back;
- moves (`runScanRef.current(..., { quiet: true })`).

One started during a scan should take Stop the same way. Most of their buttons are disabled during a scan, and the panel's Save to card wasn't tried. Left as it is.

**Queued:** the Dupes mislabel (unchanged).

The rotation goes back to section 1 next.

## 2026-12-21 — section 13, The grid and the card panel

On `dev` at b1103f5, unchanged.

**Issues:** #121 (round 5), with nothing ticked. **Own pull requests:** #123 is green and conflict-free, and a day has passed since its ready-to-merge notification. A "Still waiting for you to merge" reminder was sent.

**Queued bug:** the Dupes mislabel. `dev` hasn't changed, so it's unchanged. Still deferred.

**Read:**
- `Inspector`: how its body loads and resets when the card changes, the tab reset, the picture viewer, the Raw tab's file read, `setField`, `exportCopy` and `copyOriginal`;
- `InspectorAiTab`'s state, `ListInput` and `OrderInput`;
- the app's keyboard handler, the sidebar's "/" handler, the context menu's and the picture viewer's (capture, `stopImmediatePropagation`).

Tests: `themes` (132 checks) and `ai-ui` (285), both passing. `browser` passed in the full run on this same `dev` on 2026-12-20.

**Checked, not bugs:**
- A different card blanks the panel's body before the new one loads, and the tab goes back to Overview.
- A picture still being read when you move on is dropped, not shown.
- The Raw tab's read ignores an answer for a card no longer shown.
- A lorebook key box commits when focus leaves it, before a click on another card is handled, so its change goes to the right card.
- Card keys (f, s, arrows, Escape) are skipped while typing, while a dialog or menu is up, and with Ctrl, Alt or Cmd held. The picture viewer catches keys first, so none reach the card behind it.
- The inspector opens no dialogs of its own, so there are none that the key handler doesn't know about.

**Findings:** nothing found.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-20 — section 12, Launchers, packaging and CI

On `dev` at b1103f5.

**Issues:** #121 (round 5), with nothing ticked. **Own pull requests:** none open at the start.

**Queued bug:** the Dupes mislabel. `dev` hasn't changed, so it's unchanged. Still deferred.

**Read:**
- `start.sh` and `stop.sh`, with their `vault.local` parsing and the Python fallback's staged copy;
- the vault.local and Node-finding parts of `Start RP Card Vault.bat`;
- the line endings of every launcher, against `.gitattributes`;
- `.github/workflows/test.yml` and `release.yml`'s copy list;
- the version in package.json, serve.js and the page;
- README's "Tested on", and HOW TO RUN.txt.

Tests: `launchers` (152 checks) and `release` (106 checks before the fix), both passing.

**Findings:**
- **Confirmed: HOW TO RUN.txt, which comes with the download, sent readers to files the download doesn't have.** Its "Running the tests" part said to run `npm install` and `npm test` and to "See docs\development.md". The zip has no tests, no package.json and no development notes, and #109's links fix only covered README.md. Reproduced with a new release.test check (every file HOW TO RUN.txt names must be in the zip), which fails on `dev`. Fixed in [#123](https://github.com/GeneralJeb/RP-Card-Vault/pull/123).

**Checked, not bugs:**
- start.sh, stop.sh and the .bat read `vault.local` the same way: trimmed, the first word of the port, and 8790 for anything that isn't a number.
- The Windows files are CRLF and the Unix ones LF, as `.gitattributes` says.
- The version is 1.12.0 in all its places.
- README's "Node.js 20 and 24" while CI runs only 20 was already noted for the owner on 2026-12-11. It's unchanged and not counted again.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-19 — section 11, Vault data: backups, export, import and the archive

On `dev` at b1103f5 (#122 merged).

**Issues:** #115 is closed now. #121 (round 5) still has nothing ticked. **Own pull requests:** none open. #122 was merged on 2026-12-19.

**Queued bug:** the Dupes mislabel. #122 only touched the archive, so it's unchanged. Still deferred.

**Read:**
- automatic vault-data backups: `autoBackupTarget`, `autoBackupDue`, `backupOutweighs`, `vaultDataFilesToPrune` and `backupVaultData`, with its restore offer;
- `applyVaultData`;
- the WinZip AES archive: `winzipAesKeys`, `winzipAesDecrypt`, `readZipEntry` and `safeArchivePath`;
- the problem log (`logProblem`, `formatProblemLog`).

Tests: `archive` (76 checks), `store` (99) and `problem-log` (54), all passing.

**Checked, not bugs:**
- A wrong password is refused twice: by WinZip's 2-byte check, and then by the 10-byte HMAC over the data. So the 1-in-65,536 chance of the short check passing doesn't let a wrong password through.
- A backup that holds far more than the vault does now is never pruned and is offered back. An empty vault writes no new backup until it has something of its own, so the real backups aren't pushed out.
- The problem log is kept in memory only. The server already scrubs keys from its errors.

**Suspected, not reproduced:**
- `safeArchivePath` (archive restore) refuses COM1–9 and LPT1–9 but not COM¹/COM²/COM³ and LPT¹/LPT²/LPT³. Windows also treats those as devices, and serve.js and the page's file-name cleaner (line 1200) both include them. Archives the vault makes never hold such names, because its own cleaner prefixes `_`. A foreign archive could, and what Windows' File System Access would do with such a name can't be tested here (Linux). Nothing was changed.

**Findings:** nothing confirmed.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-18 (evening) — section 10, The local server: who may use it, what it serves, starting and stopping

The schedule's second run of the day: the earlier run finished section 9 after midnight UTC. On `dev` at 865273a, unchanged since that run.

**Issues:** #115 (can be closed) and #121 (nothing ticked). **Own pull requests:** #122 is green and conflict-free. Today's reminder was already sent, so none was sent again.

**Queued bug:** the Dupes mislabel. `dev` hasn't changed, so it's unchanged. Still deferred.

**Read:**
- in serve.js:
  - "Who may use /__vault/" (`vaultGuard`, `handleBridge`, the shutdown route);
  - "What this server hands out" (`STATIC_FILES`, `PAGE_CSP`, `baseHeaders`, the request handler);
  - `browserCommands`, `isVaultStatus`, `probeExisting`, `requestShutdown` and the `--restart` path;
- the page's `vaultFetch` and the script tags' integrity hashes;
- sw.js and SECURITY.md.

Tests: `security` (127 checks), `relay-pure` (92) and `launchers` (152), all passing.

**Checked, not bugs:**
- Host is checked on every request, before routing.
- The relays refuse a foreign Origin, any Sec-Fetch-Site but same-origin or none, and anything but GET or HEAD without `X-Vault: 1`.
- Static files are served by exact name only, so nothing else in the folder is reachable. Error pages never echo the address.
- `--restart` only asks a server that answers `/__vault/status` like the vault to stop, waits up to 4 s, and otherwise says how to stop the old copy.
- SECURITY.md lists "the vault's own Origin" as required, but the code accepts a request with no Origin. That's a simplification: a request with no Origin still needs the `X-Vault` header and a same-origin Sec-Fetch-Site. Not a bug.

**Findings:** nothing new.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-18 — section 9, The local server: AI relay, destinations and workspace

On `dev` at 865273a (1.12.0 plus #118–#120).

**Issues:** #115 (round 4) is fully built, and its status says it can be closed. #121 (round 5) still has nothing ticked. **Own pull requests:** #122 is green and conflict-free, waiting since 2026-12-17. A "Still waiting for you to merge" reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged on `dev`. Still deferred.

**Read:** in serve.js:
- `fetchSameServer` and `destFetch`;
- the destination sign-in and send paths (`destSend`, SillyTavern's CSRF retry);
- `aiTest`, `cleanMessages` and the `ai/chat` stream handler;
- `wsResolve` and the workspace's path rules.

**Checked, not bugs:**
- Redirects use `redirect: "manual"` and are refused when they lead to another server, so keys and cookies can't follow them.
- When the page goes away, the stream handler aborts the upstream request (`res.on("close")`). Idle timeouts cover a server that stalls.
- Every destination send checks `r.ok` and turns a refusal into a sentence, so a failed upload isn't silent.
- Workspace paths are refused for `..`, absolute paths, NUL, colons, Windows device names and trailing dots. The nearest existing part is resolved with `realpath`, so a link can't lead out of the folder.

**Findings:** nothing new.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-17 — section 8, The agent chat (not read); a privacy fix from #121's notes

On `dev` at 1.12.0 plus #118–#120 (865273a).

**Issues:** #115 (round 4) is fully built and merged, and its status says it can be closed. #121 (round 5) is new, with nothing ticked yet. **Own pull requests:** none open at the start.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Confirmed, from #121's notes: an archive made without private folders still took their backups and trashed cards.** `exportArchive` checked privacy against each path as it stands. So `_vault backups/<private folder>/` (Save-to-card backups, with "Include the copies Save to card keeps") and cards kept private in the trash went in. Reproduced with `makePrivateTest` and the export's check: `_vault backups/Noir` and `_vault trash` are archived, while `Noir` isn't. Fixed in [#122](https://github.com/GeneralJeb/RP-Card-Vault/pull/122) with `archivePathPrivate`.

**Section 8 (the agent chat) wasn't read:** the run's time went on the privacy fix. `nextSection` moves to 9, because section 8's private-folder handling was read in full on 2026-12-02. It comes round again with the rotation.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-16 (later) — #118, #119 and #120 merged, with the owner's one-time permission

The owner, away from their computer, gave one-time permission in the session to merge all open pull requests into `dev`. Each was checked green and conflict-free just before its merge. They were merged in order:
- #118, round 4's proposals 2, 4 and 5;
- #119, Dupes' Reference counts;
- #120, edited creator and version.

The combined `dev` (865273a) passes `node test/run-all.js` (all 19 suites) and `tools/release.js --check`. #115's status now says it can be closed. `changes/` holds round 3's and round 4's features and eight fixes, for the next release. This permission doesn't carry over: the routine's "never merge" stands.

## 2026-12-16 — section 7, AI prompts and the ✦ AI tab (in part)

**Read:**
- the card fence: `aiFenceText` and its 20 callers;
- `buildCardContext` and `buildFieldContext`, for where the fence is applied relative to trimming;
- the CI workflow's Node versions against the README, for #115's last panel note.

On `dev` at 1.12.0, unchanged since 2026-12-12.

**Not read this run:** `interpretAiResult`, the parsers, proposals and the answer cache (read in full on 2026-12-01). They come round again with the rotation.

**Issues:** #115 (round 4), nothing new ticked. **Own pull requests:** #118, #119 and #120, all green and conflict-free, waiting a day or more. A reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Looked at, not bugs:**
  - **Card text can't escape its fence.** Every field is trimmed first and fenced after, so a cut can't leave a working `</card>`, and `<card`/`</card` are escaped wherever card text is sent: the AI tab, Tighten and the agent's reads.
  - **#115's note on CI's Node version:** the README's "Tested on" says Node.js 20 and 24, while CI runs only 20 (and these runs use 22). The 24 may be the owner's own testing, which can't be checked from here, so it's noted rather than changed. If the owner wants 24 in CI, it's a one-line matrix change.
- Nothing found.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-15 — section 6, Tags, flags, saved views and search (in part)

**Read:**
- saved views: `cleanFilters`, `sameFilters`, `sanitizeSavedViews`, `savedViewsWith`, `viewFiltersFor`, `suggestViewName`;
- `makeDefaultFilters`;
- `searchBlobFor`;
- the merged `records` in App (what search and the lists read);
- Ingest's run loop and wording, for #115's panel note.

On `dev` at 1.12.0.

**Not read this run:** `buildTagIndex`, `resolveTags` and aliases, deep search, and the sidebar's filter logic in detail (checked 2026-11-30). They come round again with the rotation.

**Issues:** #115 (round 4), nothing new ticked. **Own pull requests:** #118 and #119, both green and conflict-free, waiting a day or more. A reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Confirmed: an edited Creator or Version didn't show until Save to card.** Round 3 (#112) made them editable "as Name does", but `records` only took the name from the edit. Search, the card panel's version pill, the lists and Dupes kept the file's values. Reproduced with a browser step: set Bram's creator and version, then search for the new creator; it isn't found. Fixed in [#120](https://github.com/GeneralJeb/RP-Card-Vault/pull/120). Test-merged with #118 and #119: no conflicts.
- **Looked at, not bugs:**
  - **A saved view keeps every filter field the app has.** `cleanFilters` matches `makeDefaultFilters`, so a view restores what was saved.
  - **The search text includes the edited name, tags, vault tags, flags and notes.**
  - **Ingest's counts (#115's note):** "10 copied" for 5 cards into 2 folders is 10 copies made, so the count is right.
- **Noted, not fixed:** Ingest's red warning (with "Move source to _ingested/") still calls it "the only operation in the app that removes a file from where you put it", though Move to and Trash relocate files too. That's wording only, so it's left for now. Its subtitle ("Nothing is overwritten or deleted") is true: the source is moved after a verified copy, not deleted.
- **Still to check from #115's notes:** CI testing on Node 20.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-14 — section 5, Edits, Save to card, backups and history (in part); one of #115's panel notes fixed

**Read:**
- `backupsToPrune`, probed with awkward names:
  - "Ada (2)", "Ada 2" and a same-named .json are never pruned as Ada.png's;
  - a same-second "(2)" backup counts as later;
  - the backup a save just made is never the one to go;
  - an upper-case .PNG counts, as Windows sees it.
- `DupesModal`'s redundant counts against `resolveDupeGroups`, for the panel note below.

On `dev` at 1.12.0.

**Not read this run:** `editAfterSave`, `mergeEditRecords`, `saveCardToFile`, `restoreCardBackup`, `replaceCardFileBytes` and the changed-outside marks (read 2026-11-29). They come round again with the rotation.

**Issues:** #115 (round 4), with 2, 4 and 5 ticked and built in #118; nothing new ticked. **Own pull requests:** #118, green and conflict-free for a day. A reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Confirmed, from #115's panel notes: Dupes counted Reference-folder copies as ones it could clear.** "Trash redundant (N)", "Delete redundant" and each group's "trash the other N" left out only imported copies. Clearing also skips Reference copies, so it could end with "Nothing to clean up". Reproduced with a browser step: making the spare copy's folder Reference left the count at 8. Fixed in [#119](https://github.com/GeneralJeb/RP-Card-Vault/pull/119) (8 → 7). Test-merged with #118: no conflict.
- **Still to check from the same notes:** Ingest's warning and counts with "Move source to _ingested/", and CI testing on Node 20.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-13 — round 4's proposals 2, 4 and 5 built; section 5 not read

On `dev` at 1.12.0, with #112, #113, #114 and #116 merged on 2026-12-12. The owner closed #111.

**Issues:** #115 (round 4) has proposals 2, 4 and 5 ticked; 1 and 3 aren't. **Own pull requests:** none open at the start.

**Features built:** round 4's proposals 2, 4 and 5 from #115 went into [#118](https://github.com/GeneralJeb/RP-Card-Vault/pull/118), one commit each with its own tests. The notes are in `changes/feature-round-4.md`.
- **Proposal 2:** Find similar cards uses the stored wording signatures (`similarItemsFromRecords`).
- **Proposal 4:** Version drift's clearing offers to bring the older versions' vault-only things to the one kept (`versionCarryPlan` and a dialog). A browser step covers it end to end.
- **Proposal 5:** the cdnjs fallback and the CDN in the page's security policy are gone. Checked in a real browser with a lib file removed: the message shows, and nothing is requested from another host.

**Section 5 (edits, Save to card, backups and history) wasn't read:** this run's time went on the three proposals. `nextSection` stays at 5, so it isn't skipped.

**Noted from #115's panel, for later runs** (reports to check, not yet reproduced):
- Dupes counting Reference-folder copies in "Trash redundant" and "Delete redundant";
- Ingest's warning and counts being out of date with "Move source to _ingested/";
- CI testing on Node 20, which is past its end of life.

**Proposal issues' status lines:** refreshed with `mark-issues.py` at the end of the run (step 5a).

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-12 — section 4, Folders, moves, trash and renames (in part)

**Read:**
- `safeFileName` and its callers: renames, Save as and Copy to, exported JSON, Ingest's creator and first-tag folders, and asset names;
- `planRename`;
- the vault's three Windows device-name checks: `safeFileName`, `safeArchivePath` and `serve.js`'s workspace check.

On `dev` at 1.12.0.

**Not read this run:** `moveCardTo`, `copyIntoRoot`, `deleteCardFile`, `renameCardFile`, `referenceFolderError` and the trash in detail (checked on 2026-11-28). They come round again with the rotation.

**Issues:** #95, #103, #111 and #115 (proposal issues). #115 (round 4) is new, with no ticks; nothing new is ticked elsewhere. **Own pull requests:** #112, #113 and #114, all green and conflict-free, waiting a day or more. A reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Confirmed: names starting with a Windows device name and a dot weren't made safe.** `safeFileName` only caught a name that was exactly `CON`, `AUX` and so on. So "Aux. The Wanderer" or a creator folder "Con.Artist", which Windows reads as the device, couldn't be written there. The archive and workspace checks already had the right rule. Reproduced with `safeFileName` on those names. Fixed in [#116](https://github.com/GeneralJeb/RP-Card-Vault/pull/116), with the superscript COM¹/LPT³ forms as well.
- **Looked at, not bugs:** `planRename` keeps names that don't change before handing out " (2)", and compares case-insensitively per folder.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-11 — section 3, Duplicates, versions and filing from the inbox

**Read:**
- `detectDupes`: the exact, content and version groups and their keys;
- `versionSets` and `versionGroupKey`;
- `byteSignature` and `SIG_WHOLE_MAX`;
- `planIngestChecked`;
- #96's large-card test.

On `dev` at 1.12.0.

**Issues:** #95, #103 and #111 (proposal issues), with nothing newly ticked. **Own pull requests:** #112, #113 and #114, all green and conflict-free, waiting a day or more. A reminder was sent.

**Queued bug, re-checked in its own section:** the Dupes mislabel still holds. Fixing it needs more than one run's bug fix allows (see its `rechecked` note in state.json):
- the record holds nothing that tells two same-size large files apart;
- so the fix is either a full-file hash on records over 320 KB, or Dupes checking large exact groups byte for byte, as thinning already does.

Still deferred; thinning is safe meanwhile.

**Findings:**
- **Looked at, not bugs:**
  - **Version groups only come back when a genuinely new version joins.** They're keyed by the set of fingerprints, so another copy of a version leaves a dismissed group dismissed.
  - **Content groups are keyed by fingerprint, exact groups by signature.** Both are stable across rescans.
  - **Above the text cap, a version group needs a shared fingerprint or a known creator.** Only then are its cards linked.
- Nothing new found.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-10 — section 2, Scanning and the index (in part)

**Read:**
- `runScan`: how a finished scan writes its records, and the folder's subfolder list.
- `scanRoot`'s and the import scan's `dirs`, and the import scan's `needsAttach` path.
- The browser test's folder steps.

On `dev` at 1.12.0.

**Not read this run:** `listCardFiles`, `reusableRecord`, `assignShortIds`, `dbDelCardRecords`, `probeReads` and the start-up load in detail. They come round again with the rotation.

**Issues:** #95, #103 and #111 (proposal issues), with nothing newly ticked. **Own pull requests:** #112 and #113, both green and conflict-free, waiting a day or more. A reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Confirmed: deleting every subfolder of a linked folder left them in the folder tree.** `runScan` kept the old subfolder list whenever a scan found none, so a private subfolder among them also missed its "wasn't found" warning. That was the limit noted in #105. Reproduced with a new browser-test step: a folder with one subfolder; the subfolder is deleted and **Rescan changed** is chosen; the card goes but the subfolder stays listed. Fixed in [#114](https://github.com/GeneralJeb/RP-Card-Vault/pull/114): the old list is kept only when the scan didn't look (`needsAttach`).

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-09 — section 1, Card files (second time round)

**Read:** `parseCardBytes` and the PNG text reading (`readPngChunks`, `extractPngText`, `b64ToUtf8`), and the card-file tests. On `dev` at 1.12.0.

**Probes:** a card in each of the following, through `parseCardBytes`:
- an iTXt chunk, plain and compressed;
- a zTXt chunk;
- base64 broken into lines;
- raw JSON in tEXt, as ASCII, UTF-8 and Latin-1;
- a `Chara` key with a capital letter;
- JSON files with a UTF-8 byte-order mark, and in UTF-16.

**Issues:** #95, #103 and #111 (proposal issues). #111's ticked 2, 3 and 4 are built (#112); 1 and 5 aren't ticked. **Own pull requests:** #112, green and conflict-free for a day. A reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Confirmed: a card stored as raw JSON in a PNG tEXt/zTXt chunk had its non-ASCII text garbled.** The chunk is read as Latin-1, but the tools that write raw JSON write UTF-8, so "Zoë 🌙" read as "ZoÃ« ð", and Save to card would keep it. Fixed in [#113](https://github.com/GeneralJeb/RP-Card-Vault/pull/113) by reading it as UTF-8 when the bytes are valid UTF-8; a spec-correct Latin-1 card still reads right.
- **Looked at, not bugs:**
  - **A capitalised `Chara` key isn't read.** Keys are case-sensitive in PNG, and no known tool writes it.
  - **A UTF-16 JSON card is refused as bad JSON.** Cards are UTF-8 JSON by convention, and the message says it couldn't be read.
  - iTXt, zTXt and base64 with line breaks all read correctly.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-08 — section 14, Dialogs, Settings and the app's wiring (in part); round 3's proposals 2, 3 and 4 built

**Read (in part):**
- How scans start: `runScan` and its callers (Rescan, "Rescan this folder", the quiet rescans after saves, moves and imports), the Stop button, and the jobs that refuse to start mid-scan.
- `FlagModal` and `SettingsModal`'s opening, while building proposal 3.

On `dev` at 1.12.0.

**Not read this run:** the rest of `15. MODALS` and `17. MAIN APP` (keyboard shortcuts, selection, toasts), because this run built three proposals. They come round again with the rotation.

**Issues:** #95, #103 and #111 (proposal issues). On #111, proposals 2, 3 and 4 are ticked; 1 and 5 aren't. **Own pull requests:** none open at the start.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Looked at, not a bug:** `runScan` has no guard against a second scan while one runs ("Rescan this folder" in the folder menu stays available). But each folder's results are written with a functional `setCards` that replaces only that folder's cards, so two overlapping scans can't wipe each other's results. The only effect: Stop then reaches the newest scan only. Nothing changed.
- Nothing else found in what was read.

**Features built:** round 3's proposals 2, 3 and 4 from #111 went into [#112](https://github.com/GeneralJeb/RP-Card-Vault/pull/112), one commit each with its own tests. The notes are in `changes/feature-round-3.md`, with no version change, as the owner decided on 2026-12-06 (#109).
- The stored routine still says to raise the version in pull requests. Updating it was refused by a permission check on 2026-12-06, so this run followed the owner's later decision and `docs/development.md`.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-07 — section 13, The grid and the card panel (in part)

**Read (in part):**
- `14. INSPECTOR`, for what happens when you switch cards:
  - `Inspector` blanks and reloads the body on a new `rec.id`, re-reads it when the file changes (`fp`, `scannedAt`), resets to Overview, closes the viewer, guards picture loads with `showing`, and re-reads the Raw tab;
  - `InspectorAiTab` loads its notes by fingerprint, and leaving the card aborts a running request;
  - `CardHistory` guards its loads with `live` flags and clears a prepared replacement on a new card.
- The AI and History tabs mount only while shown and while the body is loaded, so a switch unmounts them, and a late result can't land on the next card.

On `dev` at 1.12.0: #106, #107, #108 and #109 were merged on 2026-12-06. Since #109, pull requests add a `changes/` file and leave the version and CHANGELOG.md alone. `changes/` holds three fixes waiting for a release, and `node tools/release.js --check` passes.

**Not read this run:** `9. STYLES`, `10. SMALL REUSABLE COMPONENTS`, `11. THUMBNAILS + VIRTUALIZED GRID`, and the inspector's other tabs in detail. They come round again with the rotation.

**Issues:** #95, #103 and #111 (proposal issues). #111 (round 3) has no ticks yet; #95 and #103 are fully built. **Own pull requests:** none open.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:** nothing found in what was read.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-06 — section 12, Launchers, packaging and CI

**Read:**
- `start.sh` (reading `vault.local`, finding Node, the Python fallback's staged copy);
- `stop.sh` (shutdown through the vault's own address only);
- `Start RP Card Vault.command`, `sw.js` and its `LIB_HASH`;
- `.github/workflows/release.yml` (the zip's file list, the notes from CHANGELOG);
- README.md's links;
- `test/release.test.js`, and `test/launchers.test.js`'s parity checks.

The Windows `.bat`/`.vbs` launchers were not re-read line by line: their `vault.local` parity and staging lists are covered by the tests above.

On `dev` at 1.10.2 (unchanged).

**Issues:** #95 and #103 (proposal issues), with no new ticks; everything ticked is built. **Own pull requests:** #104, #105, #106 and #107, all green and conflict-free, waiting a day or more. A reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Confirmed: the release zip's README linked to three files the zip didn't have**: `docs/portable.md` (the user guide for USB drives and untrusted computers), `docs/development.md` and `CONTRIBUTING.md`. Reproduced by running the workflow's copy step into a temporary folder and resolving the README's links. Fixed in [#108](https://github.com/GeneralJeb/RP-Card-Vault/pull/108) (1.10.5): the zip ships `docs/portable.md`, the developer links go to GitHub, and a test checks every README link against the zip.
- **Looked at, not bugs:**
  - `start.sh` and `stop.sh` read `vault.local` identically.
  - The Python fallback stages exactly the served files.
  - `stop.sh` can't stop another program.
  - The `.command` defers to `start.sh`.
  - The service worker never caches `/__vault/`.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-05 — section 11, Vault data: backups, export, import and the archive

**Read:**
- Automatic backups of vault data: `vaultDataBackupNames`, `vaultDataFilesToPrune`, `vaultDataWeight`, `backupOutweighs`, `autoBackupDue`, `autoBackupTarget`, and `backupVaultData` in App.
- The restore offer, `buildVaultExport`, `applyVaultData` and `importVault`.
- The archive's crypto and reading: `aesExpandKey`, `aesCtrLE`, `winzipAesKeys`, `winzipAesEncrypt`, `winzipAesDecrypt`, `readZipEntry`, `safeArchivePath`, `readArchiveManifest`, `planArchiveRestore` and `openVaultArchive`.
- Tests: `test/archive.test.js`.

On `dev` at 1.10.2 (unchanged).

**Issues:** #95 and #103 (proposal issues), with no new ticks; everything ticked is built. **Own pull requests:** #104, #105 and #106, all green and conflict-free, waiting a day or more. A reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Confirmed: an archive entry encrypted with AES-128 or AES-192 was refused as "wrong password".** `readZipEntry` accepts WinZip strengths 1–3, but `winzipAesKeys` always used AES-256 sizes (a 16-byte salt and a 32-byte key). An entry built from the spec at strength 1 (on Node's crypto) failed with the right password. Fixed in [#107](https://github.com/GeneralJeb/RP-Card-Vault/pull/107) (1.10.4).
  - Installing a zip tool (pyzipper) to make a real third-party archive was refused by the session's permission check, so the reproduction uses a spec-built entry instead.
- **Looked at, not bugs:**
  - An emptier backup can't push out a fuller one: an outweighing backup is never pruned, and nothing is written while the vault is empty.
  - A wrong password fails the verifier or the HMAC.
  - Archive paths are checked (`..`, drive paths and device names), and duplicate names that differ only in case are refused.
  - The import keeps folders private.

**Not read this run:** the failed-read screen (`probeReads`) and the problem log in depth; both were covered on 2026-11-26 and 11-27.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-04 — section 10, The local server

**Read:**
- `serve.js`: "Who may use /__vault/" (`vaultGuard`), "What this server hands out" (`STATIC_FILES`, the CSP, the base headers, the static handler), port checks, `--restart` (`probeExisting`, `requestShutdown`, the EADDRINUSE handler), `browserCommands` and `openInBrowser`.
- The page's `vaultFetch` and `SECURITY.md`.

On `dev` at 1.10.2 (unchanged since 567b71e).

**Issues:** #95 and #103 (proposal issues). Every ticked item is already in `built`, so nothing new to build. **Own pull requests:** #104 and #105, both green and conflict-free, waiting a day or more. A reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged. Still deferred.

**Findings:**
- **Confirmed: another program on the vault's port was taken for the vault.** `probeExisting` counted any JSON answer to `/__vault/status` as the vault. With a program answering a JSON 404 on the port, `serve.js` said "already running", opened that program and exited 0, instead of saying the port is taken. Reproduced with a JSON-404 server. Fixed in [#106](https://github.com/GeneralJeb/RP-Card-Vault/pull/106) (1.10.3). Its first CI run failed only the Mac browser test, which timed out after 15 s on an unrelated step ("AI answers follow a card through a save"). That's the known Mac timeout. The one re-run passed.
- **Looked at, not bugs:**
  - The guard allows requests with no Origin or Sec-Fetch-Site. That's for programs like the launchers' probes, since browsers always send Sec-Fetch-Site.
  - `/__vault/shutdown` needs POST and X-Vault.
  - Static files are served by exact name only.
  - SECURITY.md describes the browser case and matches the code.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-03 — section 9, serve.js (in part); round 2's proposal 1 built

**Read (section 9, in part):**
- The AI relay's config and key handling. It forgets the key when the host changes.
- The workspace routes' path checks (`wsResolve`). They're solid.

On `dev` at 1.10.2.

**Not read this run:** destinations and streams, because this run built proposal 1. They come round again with the rotation.

**Issues:** #95 and #103 (proposal issues), with no new ticks. **Own pull requests:** #104, green and conflict-free, waiting more than a day. A reminder was sent.

**Queued bug:** the Dupes mislabel, unchanged (no change to that code). Still deferred.

**Findings:** nothing confirmed in what was read.

**Features built:** round 2's proposal 1, the last one not yet built, went into [#105](https://github.com/GeneralJeb/RP-Card-Vault/pull/105) (1.12.0):
- a lasting warning for a private folder a scan no longer finds, with "Mark the new folder private" and "Forget it", repeated in bulk AI run confirmations;
- trashed private cards stay private until they leave the trash;
- a move notice when cards become visible to the AI.

Every ticked proposal on #95 and #103 is now built.
- **Noted in the PR:** a root whose subfolders are all deleted can keep a stale folder list, which could hide a missing private folder. That's not confirmed as its own bug yet; worth a look when section 2 comes round.
- **Note for later:** #104 (1.11.0) and #105 (1.12.0) both change the version files. Whichever merges second needs `dev` merged in.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-02 — section 8, The agent chat (in part); round 2's proposals built

**Read (section 8, in part):** the agent's private and trash checks, everywhere they appear:
- `agentFindCard`, `agentMatchCards`, the search tools, the duplicates and alike-groups tools;
- the pinned and viewed card lines;
- `agentOpenRoots` and `makePrivateTest`;
- `test/agent-pure.test.js`'s private-card checks.

On `dev` at 1.10.2 (#101 and #102 merged). Every card lookup refuses a private card, and every list leaves private cards out or names them only as "a private card".

**Not read this run:** the rest of `8e. AGENT CHAT` (context fitting, condensing, rate limits, the chat loop), because this run built four proposals. It comes round again with the rotation.

**Issues:** #95 and #103 (proposal issues). On #103 all five proposals are ticked; on #95 only the already-built 1 and 3. **Own pull requests:** none open at the start.

**Queued bug:** the Dupes mislabel, unchanged (no change to that code). Still deferred.

**Findings:** nothing confirmed in what was read.

**Features built:** under the step 5 the owner changed on 2026-12-01 ("build every ticked item, in one pull request"), round 2's proposals 2, 3, 4 and 5 went into [#104](https://github.com/GeneralJeb/RP-Card-Vault/pull/104) (1.11.0), one commit each.
- **Proposal 1 (private folders kept private across renames and trash) was left out.** It's the largest of the five: a lasting warning with two choices, a vault-kept mark for trashed cards, and the move notice. That's new state and UI on a privacy path. With the other four it was more than one pull request should hold, and the panel's own upkeep reviewer had asked for it to be split. It's not in `built`, so the next run builds it on its own. The owner was notified.

**Queued:** the Dupes mislabel (unchanged).

## 2026-12-01 — section 7, AI prompts and the ✦ AI tab

**Read:**
- `8d. AI HARNESS (pure)`: `aiFenceText`, `aiAllocate`, `aiTrimField`, `buildCardContext`, `buildFieldContext`, `aiSentSummary`, `aiPromptFields`, `aiEstimateRequest`, the request hash and the answer cache (`pickAiNote`).
- The ✦ AI tab's notes on what is sent.
- Tests: `test/ai-pure.test.js`, `test/ai-ui.test.js`.

On `dev` at 1.10.0.

**Issues:** #95 only, with no new ticks. **Own pull requests:** #101, green and conflict-free, ready since yesterday. A reminder was sent.

**Queued bug re-checked:** the Dupes mislabel still holds; it stays deferred.

**Findings:**
- **Confirmed: the ✦ AI tab said the alternate greetings are never sent while sending them.** For a prompt that reads them (1.8.4), the tab listed them under "Sent:" and then said "Lorebooks and alternate greetings are counted, never sent." The panel had noted the leftover line in #95, under proposal 2. Reproduced in `test/ai-ui.test.js`. Fixed in [#102](https://github.com/GeneralJeb/RP-Card-Vault/pull/102) (1.10.2).
- **Looked at, fine:**
  - `<card>` and `</card>` in card text are escaped, in any case.
  - Never cut refuses a request whose kept fields alone are over budget.
  - What short fields don't use is handed on to the ones that were cut.
  - A cached answer is current only for the same request hash, which covers the system prompt and the card text, and the same model.

**Queued:** the Dupes mislabel (unchanged).

## 2026-11-30 — section 6, Tags, flags, saved views and search

**Read:**
- `6. TAG SYSTEM`, all of it: `normTagName`, `resolveTags`, `filterTagList`, `buildTagIndex`, `suggestTagMerges`.
- `cleanFilters`, `sanitizeSavedViews`, `savedViewsWith`.
- The trash and private tests (`makeTrashTest`, `makePrivateTest`).
- In `App`: `tagIndex`, `flagCounts`, the deep-search hits, and the grid's filter.
- Tests: `test/store.test.js`, `test/ai-pure.test.js`.

On `dev` at 1.10.0 (#98, #99 and #100 merged).

**Issues:** #95 only. Proposals 1 and 3 are built and merged; nothing else is ticked. **Own pull requests:** none open at the start.

**Queued bug re-checked:** the Dupes mislabel still holds; it stays deferred.

**Findings:**
- **Confirmed: tag and flag counts counted hidden trashed cards.** The grid leaves trashed cards out until Show trash is on, and the code's own note says the counts do too, but `tagIndex` and `flagCounts` were built from every record. A tag on three cards, one of them trashed, said 3 and brought up 2. Fixed in [#101](https://github.com/GeneralJeb/RP-Card-Vault/pull/101) (1.10.1).
- **Noted, not changed:**
  - When a tag is aliased to a spelling no card uses, the sidebar shows the alias's key in lower case rather than a nicer label. That's cosmetic.
  - The comment on `resolveTags` says it drops hidden tags, but it doesn't (`buildTagIndex` does). So Ingest's first-tag filing can file a card under a hidden tag. Whether hiding a tag should also keep it out of filing is the owner's call, not a clear bug.
- **Looked at, fine:**
  - Aliases are followed with a cycle guard, and only the map's own keys count ("constructor" isn't an alias).
  - Deep-search hits from an earlier query don't count for a new one.
  - Saved views are cleaned field by field.

**Queued:** the Dupes mislabel (unchanged).

## 2026-11-29 — section 5, Edits, Save to card, backups and history

**Read:**
- `effectiveField`, `editAfterSave`, `editHolds`, `mergeEditRecords`, `editsFollowingCards`, `changedFingerprints`, `tagsPatch`.
- The backups: `backupStampTime`, `cardBackupsOf`, `listCardBackups`, `readCardBackup`, `backupsToPrune`.
- `replaceCardFileBytes`, `restoreCardBackup`, `stampNow`, and `saveCardToFile`'s write, read-back and checks.
- Tests: `test/card-files.test.js`, `test/store.test.js`.

On `dev` at 1.8.8. #98 and #99 are still open, unmerged.

**Issues:** #95 only. Proposals 1 (built yesterday, #99) and 3 are ticked. **Own pull requests:** #98 and #99, both green and conflict-free, waiting on the owner. A reminder was sent.

**Queued bug re-checked:** the Dupes mislabel still holds; it stays deferred.

**Findings:** nothing confirmed.
- **Looked at, fine:**
  - A save writes a backup first, reads the file back byte for byte, and compares the fields it wrote; on a mismatch it puts the original back.
  - Restore and Replace back up the file as it is now first.
  - Backups are kept per folder, and matched by name and extension in any case.
  - Merging two edit records keeps both sets of notes, tags and flags.
- **Noted, not a bug:** an edit undone while a save of it is still writing would come back after the save. That's a race inside one save, and too unlikely to change anything for.

**Feature built:** round 1, proposal 3, "Show what a bulk AI run will cost before it starts, and what it cost after": [#100](https://github.com/GeneralJeb/RP-Card-Vault/pull/100) (1.10.0). Every ticked proposal on #95 is now built.

**Queued:** the Dupes mislabel (unchanged).

**Afterwards:**
- The owner merged #98, then #99, then #100.
- After each merge, the remaining PRs got `dev` merged in, keeping their own versions, and passed all 18 suites again. The changelog now runs 1.10.0, 1.9.0, 1.8.9.
- `dev`'s first test run after #100 failed on macOS only: in the browser step "AI answers follow a card through a save", a 15 s wait for one Summarise answer timed out. That was before the bulk-run part #100 changed.
- #100's last PR run, on the same tree, had passed that job, and one re-run of the job passed (run 46209056749, attempt 2). `dev` is green.
- That's the second one-off 15 s macOS timeout this week, after #96's. Each was in a different step, and neither reproduced. If they keep coming, the macOS runner is slow enough that the test's 15 s waits are tight there. That would be a test change, for the owner to decide.

## 2026-11-28 — section 4, Folders, moves, trash and renames

**Read:**
- `8b. FOLDER TREE + MOVE`: `referenceFolderError`, `cardFileLock`, `effectiveFolderRole`, `moveCardTo`, `copyIntoRoot`, `deleteCardFile`, `defaultKeeper`, the trash and private-folder tests.
- `safeFileName`, `renameBase`, `planRename`, `renameCardFile`.
- `resolveDupeGroups` in `App`.
- Tests: `test/card-files.test.js`.

On `dev` at 1.8.8 (#96 merged).

**Issues:** #95 only (the panel's round 1). Proposals 1 and 3 are ticked. **Own pull requests:** none open at the start.

**Queued bug re-checked:** the Dupes "Exact copies" mislabel still holds. It stays queued: a fix means reading big files after every rescan, and thinning already checks bytes and says which copies weren't the same.

**Findings:**
- **Confirmed: renaming from a pattern changed a card's own name.** `renameBase` tidied the whole filled-in result, so with `{name}`, "Alien v Predator" was renamed "Alien Predator" and "Kramer v Kramer" became "Kramer Kramer". Fixed in [#98](https://github.com/GeneralJeb/RP-Card-Vault/pull/98) (1.8.9): only what the pattern adds is tidied.
- **Looked at, fine:**
  - Moves and renames copy, compare byte for byte, then remove the original.
  - A move into the same folder under another spelling is a no-op.
  - Reference folders are refused everywhere, their backups included.
  - Rename keeps names unique per folder, whatever their case.
  - `safeFileName` avoids Windows device names and trailing dots.

**Feature built:** round 1, proposal 1, "Strip card text and other hidden data from photos sent to the agent chat": [#99](https://github.com/GeneralJeb/RP-Card-Vault/pull/99) (1.9.0). Proposal 3 (bulk-run cost) is ticked and comes next run.

**Queued:** the Dupes mislabel (unchanged).

## 2026-11-27 — section 3, Duplicates, versions and filing from the inbox

**Read:**
- `8. DUPLICATE DETECTION + INGEST PLANNING`, all of it: `creatorKnown`, `sameCardVersions`, `versionSets`, `versionGroupKey`, `makeDupeExcluder`, `detectDupes`, `verifiedExactCopies`, `planIngest`, `copyIntoRoot`.
- "Cards that read alike": `textShingles`, `minHashSignature`, `similarGroups`.
- `8c. TEXT DIFF`: `diffTokens`, `diffText`.
- `IngestModal`'s plan and run.
- Tests: `test/card-files.test.js`.

On `dev` at 1.8.7 (#94 merged).

**Issues:** #95 only: the feature panel's round 1, recorded in `proposalIssues` by the panel's session. It has no ticks yet, so step 5 had nothing to build. **Own pull requests:** none open at the start.

**Findings:**
- **Confirmed: Ingest skipped a big card's same-size edit as a byte-identical copy.** `byteSignature` reads only the first 256 KB and last 64 KB of a file over 320 KB. I made a 385 KB JSON card with a same-length typo fixed about 300 KB in. It shared the filed card's signature, and `planIngest` called it "Byte-identical copy already filed" and skipped it, as skip is the default. Fixed in [#96](https://github.com/GeneralJeb/RP-Card-Vault/pull/96) (1.8.8): such matches are now compared byte for byte before the plan is shown.
  - SillyTavern-written PNGs weren't hit: the last text chunk's checksum sits in the sampled tail and changes with any edit.
- **Confirmed, queued:** the Dupes view lists the same pair under Exact copies. Thinning is protected by `verifiedExactCopies`, so nothing can be lost, but the view says something untrue. It's in state.json `queued`, with how to reproduce it.
- **Looked at, fine:**
  - Dismissed groups drop out of the duplicate badge.
  - The trash and the vault's backups are left out of both Dupes and Ingest.
  - Version groups follow the 1.8.3 rule.
  - `versionSets` stops comparing wording past 600 cards of one name.
  - `copyIntoRoot` never overwrites a differing file.
  - `diffTokens` caps its table at 25M cells.

**Queued:** the Dupes exact-copies mislabel (above).

**Afterwards:** #96's macOS job failed once, in the browser step "ingest doesn't hold on to a folder that's no longer linked": a 15 s wait timed out, and no screenshot was kept. That step passed on Windows Chrome, Brave and Ubuntu in the same run. The owner merged #96, and the same code then passed every job on `dev`, macOS included (run 45922569344). So it doesn't reproduce: a one-off slowness on that runner, not the change. If the step fails on macOS again, look into it then.

## 2026-11-26 — section 2, Scanning and the index

**Read:** `2. INDEXEDDB LAYER`, all of it (`dbOpen`, `dbPutMany`, `dbDelCardRecords`, `dbHas`, `probeReads`), and `7. FILE SYSTEM ACCESS + SCAN ENGINE`, all of it (`listCardFiles`, `processCardFile`, `pngIsAnimated`, `reusableRecord`, `scanRoot`, `scanImportRoot`). Also `assignShortIds`, and the code in `App` that applies a scan's results: short ids, changed-outside marks, fingerprints followed. On `dev` at 1.8.6 (#93 merged).

**Issues:** none open. **Own pull requests:** none open at the start.

**Findings:**
- **Confirmed: a cut-off PNG gave `__NEED_FULL__` as its reason.** A PNG that ends partway through a chunk, with no card text before the cut, showed that internal marker in the card panel. Reproduced with `processCardFile` on a small and on a large cut-off file. Fixed in [#94](https://github.com/GeneralJeb/RP-Card-Vault/pull/94) (1.8.7).
- **Suspected, not reproduced: deleted subfolders may stay in the folder tree.** After a scan, `App` keeps the folder's old `dirs` when the scan returns none (`res.dirs && res.dirs.length ? res.dirs : root.dirs`). So if every subfolder of a card folder is removed outside the vault, the tree would still show them. That keeping is right for an import folder that wasn't attached again, which returns no `dirs`. The code is in the component, so it needs the browser test to show it, and I didn't build that today. Nothing changed. Worth reproducing in a later run.
- **Looked at, fine:**
  - A folder that can't be read keeps its cards rather than dropping them.
  - A file that is listed but can't be opened keeps its old record.
  - A stopped scan keeps the cards it hadn't reached.
  - Unopened records are never reused.
  - A failed read of the database is caught by `probeReads` before anything is loaded.

**Queued:** nothing.

## 2026-11-25 — section 1, Card files

**Read:** `4. PNG CHUNK READER / WRITER` and `5. CARD NORMALIZATION`, all of them (`readPngChunks`, `extractPngText`, `writeCardIntoPng`, `rewritePngText`, `normalizeCard`, `normalizeLorebook`, `parseCardBytes`, the .charx helpers). Also `cardPackedFiles`, `cardPictures`, `writeCardFile`, `buildV3Payload`, `buildV2Payload` and `mergeLorebookForSave`, and their callers `materializeEdit`, `saveCardToFile` and `cardReplacementBytes`. Tests: `test/card-files.test.js`. On `dev` at 1.8.5.

**Issues:** none open. **Own pull requests:** none open at the start.

**Probes:**
- A V3 PNG with every field, saved with no edits.
- A V2 JSON card whose lorebook is in SillyTavern's form (`entries` as an object; `key`, `keysecondary`, `order`, `disable`).
- A PNG with a RisuAI asset chunk, converted to .charx, then back to PNG and to JSON.

The pictures and asset lists came through every conversion, and the lorebook keeps its own spellings in step.

**Findings:**
- **Confirmed: a .charx lost its picture when a JSON card was put in its place.** The JSON card's asset list (often none) replaced the .charx's own, so the packed icon was no longer named. The dialog said the file keeps its picture. Fixed in [#93](https://github.com/GeneralJeb/RP-Card-Vault/pull/93) (1.8.6).
- **Looked at, not a bug:** an empty alternate greeting (`""`) is dropped on save, because `normalizeCard` filters out empty entries. Nothing a user wrote is lost, so nothing was changed. Lorebook entries also gain default fields on save (`secondary_keys: []`, `constant: false` and the like), which front ends read the same way.

**Queued:** nothing.

## 2026-11-24 — the feature panel moves to its own task

At the owner's request, the feature debate is now a separate scheduled task every five days, keeping its personas privately, so personas.md has left this branch. The daily run no longer holds debates. Proposal issues are now known by their numbers in state.json `proposalIssues`, not by title.

## 2026-11-24 — set up

The daily run was set up at the owner's request, with `dev` at 1.8.5. The first run starts with section 1, Card files. There are no open issues to carry over.
