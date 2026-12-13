- **Find similar cards is much faster.** It now compares the wording
  signatures the vault already keeps for each card, instead of reading every
  card's text again: on 10,000 cards, a fraction of a second rather than
  several seconds. The groups it finds are the same. The agent's similar-cards
  search gets the same speed-up.
- **Clearing Version drift keeps your notes.** Notes, vault tags, flags and
  ratings are kept with each version's own text, so a newer version started
  without them, and clearing the group left them on the version that went.
  Trash or delete in **Dupes → Version drift** now first lists what the older
  versions hold and offers to bring it to the one you keep (ticked; untick to
  leave it). Tags and flags are pooled, notes joined, and the higher rating
  kept. Unsaved edits stay with their own version.
