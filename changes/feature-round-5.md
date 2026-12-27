- **What was sent keeps a line for every request of the session.** The
  latest 50 requests are kept word for word as before. Older ones now keep
  their header (the time, what they were for, the model, the host and the
  size), marked "(text not kept)", instead of disappearing. After a bulk run
  over thousands of cards you can still check whether a given card went out.
  The list is drawn 100 at a time, so it opens quickly.
- **The launchers no longer fall back to Python.** Without Node,
  `start.sh` and `Start RP Card Vault.bat` used to serve the page with
  Python's plain web server. None of the protections in SECURITY.md applied
  there: the page's security policy, its headers and the address check. The
  AI and uploads didn't work, and the Stop launchers couldn't stop it. Now
  they say where to get Node (or how to use a portable one), and that the
  page still opens straight from its file with fewer features.
- **The Linux and Mac test machines run Node 24,** and Windows stays on 20,
  the oldest supported. The README's "tested on Node 20 and 24" is now
  checked.
