// Hearth & Home Budget — transaction notes & receipts: the note on
// a transaction is the receipt when the paper one is gone, and the
// year-end checklist (v30) found 104 of the year's 113 transactions
// carry no note at all. This file is the shared definition of that
// count — the Transactions page and the Year-end page both read it,
// so the two pages can never disagree — plus the one-line edit that
// writes a note onto a transaction and saves it with the rest of the
// state (notes ride along in the backup file, because they live on
// the transaction itself). Lazy-loaded: it only loads when a page
// that needs the count asks for it, so it never touches the first
// load. The Transactions page itself counts inline in views.js to
// keep the first load lean; the numbers there are this file's maths.
export const NOTE_MAX = 140;

export function hasNote(tx) {
  return !!tx && String(tx.note || '').trim().length > 0;
}

// How many of the year's transactions carry a note, how many do
// not, and which year — read straight off state.transactions, so
// adding a note moves the count at once. The year defaults to the
// month being viewed, so the count always belongs to the year on
// screen.
export function noteStats(state, year) {
  const y = String(year || (state.currentMonth || '').slice(0, 4) || '2026');
  const list = (state.transactions || []).filter((t) => String(t.date || '').slice(0, 4) === y);
  const noted = list.filter(hasNote).length;
  return { year: y, total: list.length, noted, missing: list.length - noted };
}

// The year's transactions without a note, newest first — the list
// the "Missing a note" filter shows, so the household can work
// through the untagged ones before the year's figures go to the
// tax return.
export function missingNoteTransactions(state, year) {
  const y = String(year || (state.currentMonth || '').slice(0, 4) || '2026');
  return (state.transactions || [])
    .filter((t) => String(t.date || '').slice(0, 4) === y && !hasNote(t))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

// Write a note onto one transaction. Trims it to NOTE_MAX
// characters, marks the sample as edited, and returns the saved
// note — or null when there is no such transaction. The caller
// persists; this only touches the record. An empty note clears the
// old one, so a wrong note can be taken off as easily as put on.
export function setTxNote(state, id, note) {
  const tx = (state.transactions || []).find((t) => t.id === id);
  if (!tx) return null;
  tx.note = String(note || '').trim().slice(0, NOTE_MAX);
  state.sample = false;
  return tx.note;
}
