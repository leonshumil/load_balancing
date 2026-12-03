# CONGA homework · Unit 5, Load Balancing

**Data Center Networks & AI (361.2.2460), BGU · Semester A 2026**

A ~52-minute homework that students do alone before class. It's about **CONGA** (Alizadeh et al., *Distributed Congestion-Aware Load Balancing for Datacenters*, SIGCOMM 2014). It picks up where Unit 4 stopped (WCMP, FlowBender) and asks the same question: **who measures, who decides, who acts, and with what information?**

| | |
|---|---|
| **Live** (`main`) | https://leonshumil.github.io/load_balancing/hw/ |
| **Preview** (`dev`) | https://leonshumil.github.io/load_balancing/preview/hw/ |

The footer of every page shows which build you are looking at, e.g. `Build main · 63cb71e · 2026-11-28 11:00 UTC`.

---

## What students do

| # | Section | Time | What it is |
|---|---|---|---|
| 1 | **Read** | 7 min | Six highlighted passages from the paper, including §2.1's five design properties **P1–P5**. Click a card to zoom it; tick *Mark as read*. |
| 2 | **Watch** | 5 min | A short NotebookLM video overview. Its audio is in Hebrew on purpose: it's the one exception to "English only". |
| 3 | **Path to CONGA** | 15 min | Figure 1, fork by fork. An AI tutor asks the student to pick a branch at each fork and argue for it with P1–P5, next to a live tree. If the tutor is off or fails, a guided mode takes over. |
| 4 | **Asymmetry lab** | 12 min | Three steps with predictions first: **Figure 2** (local-only loses to ECMP), **Figure 3** (static weights = WCMP can't fit two traffic matrices), **Why not** (where CONGA's argument is weakest). A **Sandbox** lets students edit any link or demand. |
| 5 | **Questions** | 13 min | Six self-check questions with a Check button, hints and instant feedback. |
| | **Submit** | | Name, email and a question for the class, emailed to the course staff with a short summary of the student's homework. |

Everything a student does is saved in their browser, so a reload loses nothing.

## How it's built

- **No framework, no build step.** Plain HTML, CSS and ES modules. Shared code and the design tokens (dark dashboard, one violet and one gold accent) are in `site/public/shared/`. The homework is in `site/public/hw/`.
- **Pure logic, tested.** Each part has a DOM-free `model.js`/`state.js` with `node:test` tests next to it. Numbers come from the paper, never from memory, and tests name their source (e.g. `CONGA §2.4, Fig 2`).
- **The lab** is a small fluid model of a leaf-spine fabric with per-flow TCP fairness. It reproduces the paper's Figure 2 numbers (ECMP 90, local only 80, CONGA 100).
- **The tutor** is a Supabase Edge Function (`supabase/functions/tutor/`, Deno). It calls an LLM through Groq, answers from retrieved paper passages, and keeps the answer key in code. The model never decides a reveal or a score.
- **Submit** posts to [Web3Forms](https://web3forms.com). Its access key is public by design.
- **Deploys.** `.github/workflows/pages.yml` publishes `site/public/` to GitHub Pages: `main` at `/`, `dev` at `/preview/`. `tools/stamp-build.sh` writes the build stamp and adds `?v=<commit>` to every script and stylesheet, so nobody gets a stale cached page.

```
site/public/
├── hw/            the homework page: index.html, hw.css, main.js
│   └── js/        sections/ · path/ · tutor/ · lab/ · submit/   (model + view + tests)
└── shared/        tokens.css · base.css · ui.css · store.js · progress.js · ui.js · config.js
supabase/          the tutor's edge function, migrations and rollbacks
tools/             build stamp, tutor dev server and smoke test, paper chunking
```

## Run it locally

The pages use ES modules, so serve them over HTTP:

```sh
python3 -m http.server 8000 -d site/public     # or: npx serve site/public
```

Open http://localhost:8000/ (it goes straight to `/hw/`). Desktop browsers only, at 1280px wide or more.

```sh
node --test tools site/public                  # all tests
```

## In-class lesson site (`lesson/`)

The slides we present in class: 8 timed parts in 2 sessions × 50 min (session 1 is parts 1–4, session 2 is parts 5–8), plus an untimed appendix (A, B, C) for questions that go deeper. Each page is one long column: a paper passage, then its figure or video, then the next passage. It runs **on your own computer only**. It lives outside `site/public/`, so GitHub Pages never publishes it, and it has no backend.

Run it from the repo root:

```sh
cd lesson && python3 -m http.server 8001
```

Open http://localhost:8001 and keep the terminal open while you present. Without a server, `xdg-open lesson/index.html` (Linux) or `open lesson/index.html` (macOS) works too.

| Key | Does |
|---|---|
| `→` / `←` | Next / previous part (on the index, `→` opens part 1; on part 8, `→` goes back to the index). In the appendix they move between A, B and C. |
| `I` or `Home` | Back to the index |
| `T` (or click ⏱) / `R` | Start-pause / reset the part timer. It turns gold at 2:00 left and red at 0:00. |
| `V` | Play or pause the page's first video |
| `N` / `B` | Next / back in a step player (mouse over it, or focused) |
| `F` | Full screen |
| Space / PageUp / PageDown | Scroll the page as usual |

**Zoom a passage** to read it with the class: click **⤢ Zoom** on a passage, or click the passage itself. It opens full screen, on its own, in the current theme.

| Key (reader open) | Does |
|---|---|
| `+` / `−` (or **A+** / **A−**) | Bigger / smaller text, in steps of 0.2rem. It starts at 2.4rem. |
| `0` | Back to 2.4rem |
| `→` / `←` | Next / previous passage on this page |
| `Esc` (or **✕**) | Close the reader |

While the reader is open, the page keys above are off. The text size you choose is kept until you close the browser tab.

- The theme toggle in the top bar switches between dark and light, and the choice is remembered. Add `?theme=light` to a URL to force light.
- Click a figure to zoom it, and press Esc to close it.
- An empty media slot shows a dashed box with the file it expects. Drop a file there and reload. The only image still missing is the ASIC picture (`assets/img/conga-asic.png`, appendix A).

| Part | Min | Lead | What's on it |
|---|---|---|---|
| 1 · Why CONGA: the design space | 14 | A | Three question cards for the class, each followed by its reading (§2.1 the five properties, §2.2, §2.3), then Figure 1 as a 13-step player and the figure itself |
| 2 · Figures 2 + 3 | 15 | B | Visual first, then the paper: Figure 2 as a 5-step player (ECMP, local-only, CONGA side by side) → Figure 2 → §2.4 → a question card "Why not just use WCMP?" → Figure 3 as a 6-step player → Figure 3 → §2.4 (cont.) on static weights |
| 3 · Reading: leaf-to-leaf + flowlets | 12 | A | §2.5, §2.6, §2.6.1 (flowlet size) → Figure 5 → an analogy card, "Figure 5 as trains on two tracks" |
| 4 · The smart switch | 9 | A | §3, Figure 6 and an interactive Figure 6 in 5 steps (`assets/js/fig6-visualizer.js`) |
| 5 · Evaluation | 15 | B | A legend of the four schemes, then Figure 8, Figure 10, Figure 11 (link failure) and Figure 13 (Incast), each after its passage |
| 6 · Price of Anarchy | 13 | A | The Nash equilibrium clip, a definition card, our Figure 17 animation as a 9-step player, §6.1 and Figure 17, the two fixes the paper suggests and a "Fixes and their cost" table you can zoom |
| 7 · Load balancing for AI training | 10 | B | McClure et al. 2026, with an interactive player (`assets/js/ai-lb-visualizer.js`) |
| 8 · Discussion + takeaways | 12 | A+B | Three questions with **Reveal Answer**, then the takeaways in two columns |
| **Appendix A** · ASIC implementation | – | – | §4, the ASIC picture, then §3.2 the DRE with its animation. The ASIC picture is a solid black 16:9 box until `assets/img/conga-asic.png` exists. |
| **Appendix B** · More evaluation | – | – | §5 schemes, §5.1 testbed, Figures 7, 9 and 12 |
| **Appendix C** · Figure 2 + 3 animations | – | – | The two animations taken out of part 2 |

The appendix has no timer. Its top bar says "Appendix A/B/C", and it's reached from the index, not with `→`.

- The **analogy card** on part 3 (violet tint, left edge, numbered list) explains Figure 5 with trains on two tracks. It's always open and zooms like a passage. Its text comes word for word from `fig5-analogy.md`.
- Figures 2, 3 and 5 are shown at the full content width; click to zoom.
- **Step player** (part 1, Figure 1 in 13 steps; part 2, Figure 2 in 5 and Figure 3 in 6; part 6, the Nash trap in 9): one short clip per step. **▶ Next** (or `N`, or a click on the video) plays the next step once and holds its last frame; **◀ Back** (`B`) replays the previous step; **↺ Restart** goes back to step 1. `N` and `B` work while the mouse is over the player or it has focus; `←` / `→` still change part. To use it elsewhere, add `<figure class="step-player" data-steps="9" data-src-pattern="assets/video/poa-steps/step{nn}.mp4" data-caption="…"></figure>` (`{nn}` = 01, 02 …).

- **Videos** (`assets/video/`): `fig1-steps/step01–13` (part 1), `fig2-steps/step01–05` and `fig3-steps/step01–06` (part 2), `nash-equilibrium` and `poa-steps/step01–09` (part 6), `dre` (appendix A), `fig2-local-vs-global` and `fig3-traffic-matrix` (appendix C). None autoplays; press `V` or click play. The Nash clip is a scene from *A Beautiful Mind*, with English subtitles (`assets/js/subtitles.js`). `lesson-video.mp4`, a copy of the homework's video (`site/public/hw/conga-summary.mp4`), `fig1-design-tree.mp4` and `fig17-poa.mp4`, the one-piece Figure 1 and Figure 17 animations, are not used by any page right now.
- The pages are plain HTML. `lesson/assets/js/lesson.js` holds the list of parts (`PAGES`: titles, leads, minutes) and of appendix pages (`APPENDIX`), and builds the top bar and the agenda from them. Passages are copied word for word from our reading doc (the CONGA paper; part 8 quotes McClure et al. 2026).

```
lesson/
├── index.html                 agenda, built from PAGES
├── p1-why-conga.html … p8-discussion.html   the 8 timed parts
├── a1-asic.html · a2-more-evaluation.html · a3-animations.html   the appendix
└── assets/  css/ · js/ lesson.js, fig6-visualizer.js, ai-lb-visualizer.js, subtitles.js · img/ · video/
```

## Working together

Two of us build this. The code is in this public repo. The step specs, notes and papers are in a private repo, `leonshumil/load_balancing-docs`, which you clone into `docs/` (this repo ignores it).

```sh
git clone https://github.com/leonshumil/load_balancing.git && cd load_balancing
git checkout dev
git clone https://github.com/leonshumil/load_balancing-docs.git docs
```

`CLAUDE.md` points Claude Code at `docs/claude/`. Name the step file you want built, e.g. `docs/claude/07-submit-results.md`.

Each piece of work follows `docs/claude/git-safety.md`:

1. Pull `dev`, push a safety tag `safe/pre-<step>-<date>`, and branch `feat/<step>`.
2. Make small commits, with tests first, and push the branch.
3. After review, merge into `dev` with `--no-ff`. The preview updates in about a minute.
4. When we both agree, merge `dev` into `main`, which is the live site.

To undo, use `git revert` (never force-push or reset `dev`/`main`). For a whole merge: `git revert -m 1 <merge-sha>`.
