// Questions (self-check quiz): what is remembered about each question (pure; the DOM side is in view.js).
// The questions, options and feedback texts are plain HTML in index.html (#questions); the one
// correct option of each question has the attribute `data-correct`.
//
// Saved state, per question id ("q1"...): { tries, done, firstTry }
//   tries     how many times Check was pressed with an answer picked
//   done      the question was answered correctly (it is then locked)
//   firstTry  it was answered correctly on the very first Check

export const STORE_KEY = "hw:questions";
/** How many questions the page has (used by the Submit summary). Update it with the HTML. */
export const TOTAL = 6;

const ID = /^q\d+$/;

/** A stored state, checked: only known-looking ids, sane numbers, firstTry only when done. */
export function restore(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw)) {
    if (!ID.test(id) || !v || typeof v !== "object") continue;
    const tries = Number.isInteger(v.tries) && v.tries > 0 ? v.tries : 0;
    const done = v.done === true && tries > 0;
    out[id] = { tries, done, firstTry: done && v.firstTry === true && tries === 1 };
  }
  return out;
}

/** Records one Check. A question that is already done does not change. Returns a new state. */
export function record(state, id, correct) {
  const prev = state[id] ?? { tries: 0, done: false, firstTry: false };
  if (prev.done) return state;
  const tries = prev.tries + 1;
  return { ...state, [id]: { tries, done: correct === true, firstTry: correct === true && tries === 1 } };
}

/** The section is done when every question on the page was answered correctly. */
export const isDone = (state, ids) => ids.length > 0 && ids.every((id) => state[id]?.done === true);

export const countDone = (state, ids) => ids.filter((id) => state[id]?.done === true).length;

/** For the Submit summary: null until a question was tried, then how many were right first time. */
export function summarize(raw, total = TOTAL) {
  const s = restore(raw);
  const all = Object.values(s);
  if (!all.some((v) => v.tries > 0)) return null;
  return { firstTry: all.filter((v) => v.firstTry).length, total };
}
