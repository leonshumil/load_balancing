import test from "node:test";
import assert from "node:assert/strict";
import { restore, record, isDone, countDone, summarize } from "./model.js";

test("record: a right answer on the first Check counts as first try", () => {
  const s = record({}, "q1", true);
  assert.deepEqual(s.q1, { tries: 1, done: true, firstTry: true });
});

test("record: a wrong answer keeps the question open; the next right one is not first try", () => {
  let s = record({}, "q2", false);
  assert.deepEqual(s.q2, { tries: 1, done: false, firstTry: false });
  s = record(s, "q2", true);
  assert.deepEqual(s.q2, { tries: 2, done: true, firstTry: false });
});

test("record: a done question no longer changes, and the old state is not mutated", () => {
  const a = record({}, "q1", true);
  assert.equal(record(a, "q1", false), a);
  const before = JSON.stringify(a);
  record(a, "q3", false);
  assert.equal(JSON.stringify(a), before);
});

test("isDone / countDone: all ids right, and at least one id", () => {
  const ids = ["q1", "q2"];
  let s = record({}, "q1", true);
  assert.equal(isDone(s, ids), false);
  assert.equal(countDone(s, ids), 1);
  s = record(s, "q2", true);
  assert.equal(isDone(s, ids), true);
  assert.equal(isDone(s, []), false);
});

test("restore: junk becomes an empty state; bad entries are dropped", () => {
  assert.deepEqual(restore(null), {});
  assert.deepEqual(restore([1, 2]), {});
  assert.deepEqual(restore("x"), {});
  const s = restore({ q1: { tries: 1, done: true, firstTry: true }, nope: { tries: 1 }, q2: { tries: "3", done: true }, q3: { tries: 2, done: true, firstTry: true } });
  assert.deepEqual(s.q1, { tries: 1, done: true, firstTry: true });
  assert.equal(s.nope, undefined);
  assert.deepEqual(s.q2, { tries: 0, done: false, firstTry: false });
  assert.equal(s.q3.firstTry, false, "firstTry needs exactly one try");
});

test("summarize: null until a question was tried, then right-on-first-try out of the total", () => {
  assert.equal(summarize(null), null);
  assert.equal(summarize({}), null);
  let s = record({}, "q1", true);
  s = record(s, "q2", false);
  s = record(s, "q2", true);
  assert.deepEqual(summarize(s, 6), { firstTry: 1, total: 6 });
});
