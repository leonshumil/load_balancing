// check-fixes 1: one source of truth for the minutes. Each section's gold badge ([data-minutes]) holds its
// minutes; the intro chips ([data-minutes-for]) and the totals ([data-minutes-total]) are filled from the
// badges at load. The numbers written in the HTML (seen before the script runs) must agree with the badges.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { minutesPlan } from "../shared/ui.js";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const all = (re) => [...html.matchAll(re)];
const SECTIONS = ["read", "watch", "tutor", "lab", "questions"];

test("every section has one minutes badge, inside its own section", () => {
  for (const id of SECTIONS) {
    const sec = html.slice(html.indexOf(`<section id="${id}"`), html.indexOf("</section>", html.indexOf(`<section id="${id}"`)));
    assert.match(sec, new RegExp(`data-minutes="${id}">\\d+ min<`), id);
  }
  assert.equal(all(/data-minutes="/g).length, SECTIONS.length);
});

test("the intro chips and both totals agree with the section badges (no hard-coded total elsewhere)", () => {
  const plan = minutesPlan(all(/data-minutes="(\w+)">([^<]*)</g).map((m) => [m[1], m[2]]));
  for (const m of all(/data-minutes-for="(\w+)">([^<]*)</g)) assert.equal(m[2], `${plan.per[m[1]]} min`, `chip ${m[1]}`);
  assert.equal(all(/data-minutes-for="/g).length, SECTIONS.length, "one chip per section");
  const totals = all(/data-minutes-total>(\d+)</g);
  assert.equal(totals.length, 2, "the intro line and the Submit chip");
  for (const m of totals) assert.equal(Number(m[1]), plan.total);
  assert.doesNotMatch(html.replace(/<span data-minutes-total>\d+<\/span>/g, ""), /\b\d+ minutes in total|\d+ min total/);
});
