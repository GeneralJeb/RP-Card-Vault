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
- **Replace with another file keeps the card fields the incoming file
  doesn't have.** A card that went through a front end knowing only the
  older V2 fields used to come back without its nickname, source links,
  group-only greetings, creation date and creator notes in other languages.
  Now the card keeps its own value for any of those the incoming file has no
  key for at all, and Replace's preview says so ("Kept from this card:
  Nickname, Source"). A key that's there but empty still clears the field.
  When something is kept, the incoming file keeps its picture and only its
  card text is written again. It goes through the same backup and
  read-back check as before.
- **Typing in a card stays quick in a big library.** Every character typed
  in a card's Notes or a Fields box used to rebuild the whole library's
  lists: every card's search record, the tag counts and Dupes. Now only the
  card typed in is rebuilt. Dupes and the tag counts are rebuilt only when
  something they read changed, which a note doesn't. Measured on a
  synthetic library, a note keystroke's list work went from about 35 ms to
  under 1 ms at 5,000 cards, and from 65 ms to about 2 ms at 10,000.
