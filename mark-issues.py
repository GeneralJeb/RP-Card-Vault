# Marks each ticked proposal on the panel's proposal issues with its status (built in #N, merged,
# released in x.y.z, or not built yet) and puts a status line at the top saying when the issue
# can be closed. Asked for by the owner on 2026-12-12. Only lines carrying the <!--vault-status-->
# or <!--vault-status-top--> markers are ever written or replaced; nothing else in an issue changes.
# Run from the repository checkout: python3 ../maintenance/mark-issues.py [--apply]
import json, subprocess, re, sys
DRY = "--apply" not in sys.argv
R = "repos/GeneralJeb/RP-Card-Vault"
def gh(*a): return subprocess.check_output(["gh", "api", *a]).decode()
def git(*a): return subprocess.run(["git", *a], capture_output=True, text=True).stdout.strip()
s = json.load(open("../maintenance/state.json"))
built = {}
for b in s["built"]: built.setdefault((b["round"], b["item"]), b["pr"])
prs = {}
def pr_status(n):
    if n not in prs:
        p = json.loads(gh(f"{R}/pulls/{n}"))
        rel = ""
        if p.get("merged") and p.get("merge_commit_sha"):
            tags = [t for t in git("tag", "--contains", p["merge_commit_sha"], "--sort=v:refname").split("\n") if t]
            rel = tags[0][1:] if tags else ""
        prs[n] = (bool(p.get("merged")), p["state"], rel)
    return prs[n]
TAG = "<!--vault-status-->"
TOP = "<!--vault-status-top-->"
for pi in s["proposalIssues"]:
    n = pi["number"]
    iss = json.loads(gh(f"{R}/issues/{n}"))
    body = iss["body"].replace("\r\n", "\n"); closed = iss["state"] == "closed"
    lines = [l for l in body.split("\n") if TAG not in l and TOP not in l]
    # drop a blank line left right after a removed top line
    if lines and lines[0] == "" : lines = lines[1:]
    out, ticked, waiting, merged_unrel, done = [], 0, 0, 0, 0
    for l in lines:
        out.append(l)
        m = re.match(r"^\s*- \[([ xX])\] \*\*(\d+)\.", l)
        if not m or m.group(1) == " ": continue
        ticked += 1
        item = int(m.group(2)); b = built.get((pi["round"], item))
        if not b:
            waiting += 1
            out.append(f"  {TAG} ⏳ **Ticked, not built yet.** The next daily check builds it.")
            continue
        merged, state, rel = pr_status(b)
        if rel:
            done += 1; out.append(f"  {TAG} ✅ **Built in #{b} · merged · released in {rel}**")
        elif merged:
            merged_unrel += 1; out.append(f"  {TAG} ✅ **Built in #{b} · merged** · in the next release")
        else:
            waiting += 1; out.append(f"  {TAG} 🔨 **Built in #{b}, waiting for you to merge it**")
    if waiting:
        top = f"{TOP}**Don't close this issue yet:** {waiting} of the {ticked} ticked proposals {'isn' if waiting == 1 else 'aren'}'t built and merged into `dev` yet (the line under each says where it's up to). This line will tell you when you can close it."
    elif merged_unrel:
        top = (f"{TOP}**Done:** every ticked proposal is built and merged into `dev`, and goes out in the next release." if closed else
               f"{TOP}**You can close this issue:** every ticked proposal is built and merged into `dev`, and goes out in the next release. Close it once you've finished ticking; anything left unticked is then taken as declined.")
    elif ticked:
        top = f"{TOP}" + ("**Done:** every ticked proposal is built, merged and released." if closed else "**You can close this issue:** every ticked proposal is built, merged and released.")
    else:
        top = f"{TOP}**Nothing ticked yet.** Tick the proposals you want built; the next daily check builds them."
    new = top + "\n\n" + "\n".join(out)
    print(f"===== #{n}: {top[len(TOP):]}")
    for l in out:
        if TAG in l: print("   ", l.strip())
    if not DRY and new != body:
        subprocess.run(["gh", "api", "-X", "PATCH", f"{R}/issues/{n}", "-f", f"body={new}", "--jq", ".number"], check=True)
