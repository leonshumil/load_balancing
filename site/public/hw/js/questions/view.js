// Questions: each question (.quiz-q in index.html) has radio options and a Check button.
// Check shows inline feedback: a green CORRECT badge with the explanation (the question is then
// locked) or a red TRY AGAIN badge with the hint (the student can pick again).
// The correct option has `data-correct`; every option's feedback text is its `data-feedback`.
// Results are saved in the store, and the section is done when every question is right.
import * as store from "../../../shared/store.js";
import { STORE_KEY, restore, record, isDone, countDone } from "./model.js";

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

export function initQuestions({ root, progress }) {
  if (!root) return;
  const cards = [...root.querySelectorAll(".quiz-q")];
  const ids = cards.map((c) => c.dataset.question);
  const count = root.querySelector(".quiz-count");
  let state = restore(store.get(STORE_KEY, null));

  function showFeedback(box, kind, badge, text) {
    box.className = `quiz-feedback${kind ? ` is-${kind}` : ""}`;
    box.replaceChildren(el("span", "quiz-badge", badge), el("span", "quiz-feedback-text", text));
    box.hidden = false;
  }

  function lock(card, pick) {
    card.querySelectorAll("input[type=radio]").forEach((i) => { i.disabled = true; });
    pick.closest(".quiz-opt")?.classList.add("is-ok");
    const btn = card.querySelector(".quiz-check");
    btn.disabled = true;
    btn.textContent = "Correct \u2713";
  }

  function update() {
    if (count) count.textContent = `${countDone(state, ids)} of ${ids.length} answered correctly`;
    progress.setDone("questions", isDone(state, ids));
  }

  cards.forEach((card) => {
    const id = card.dataset.question;
    const inputs = [...card.querySelectorAll("input[type=radio]")];
    const box = card.querySelector(".quiz-feedback");
    const btn = card.querySelector(".quiz-check");

    // changing the pick clears the last verdict
    inputs.forEach((i) => i.addEventListener("change", () => {
      card.querySelectorAll(".quiz-opt").forEach((o) => o.classList.remove("is-bad"));
      box.hidden = true;
    }));

    btn.addEventListener("click", () => {
      const pick = inputs.find((i) => i.checked);
      if (!pick) {
        showFeedback(box, "", "PICK ONE", "Choose an answer first, then press Check.");
        return;
      }
      const ok = pick.hasAttribute("data-correct");
      state = record(state, id, ok);
      store.set(STORE_KEY, state);
      card.querySelectorAll(".quiz-opt").forEach((o) => o.classList.remove("is-bad"));
      if (ok) {
        showFeedback(box, "ok", "CORRECT", pick.dataset.feedback ?? "");
        lock(card, pick);
      } else {
        pick.closest(".quiz-opt")?.classList.add("is-bad");
        showFeedback(box, "bad", "TRY AGAIN", pick.dataset.feedback ?? "");
      }
      update();
    });

    // a question answered in an earlier visit comes back solved
    if (state[id]?.done) {
      const right = inputs.find((i) => i.hasAttribute("data-correct"));
      if (right) {
        right.checked = true;
        showFeedback(box, "ok", "CORRECT", right.dataset.feedback ?? "");
        lock(card, right);
      }
    }
  });
  update();
}
