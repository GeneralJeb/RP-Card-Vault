# Changes waiting for the next release

A pull request with a change someone using the vault would notice adds **one
file here** instead of raising the version or editing `CHANGELOG.md`:

- `fix-<short-name>.md` for a fix
- `feature-<short-name>.md` for something new

The file holds that change's `CHANGELOG.md` entries: `- ` bullets, written for
someone using the vault (what was wrong or missing, then what happens now), and
no heading. Each pull request's file has its own name, so pull requests never
conflict over the version or the changelog.

To release, `node tools/release.js` raises the version in its four places
(minor if any file is a feature, otherwise patch), moves these entries under a
new heading at the top of `CHANGELOG.md`, and deletes the files. That goes into
`dev` as its own pull request; merging `dev` into `main` then publishes it.
`node tools/release.js --check` only checks the files here.
