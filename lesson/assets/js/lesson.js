/* Lesson site script. A classic script (not an ES module), so pages also work
   when opened straight from disk (file://).
   L1 PAGES + top bar + agenda · L4 media slots, zoom, keys, timer · L6 theme toggle, scroll progress. */

/* Single source of truth for the 8 timed parts (L11: 50 + 50 min) and the untimed appendix. */
var PAGES = [
  { id: "p1", file: "p1-why-conga.html",             title: "Why CONGA: the design space",                   session: 1, lead: "A",   min: 14 },
  { id: "p2", file: "p2-why-local-isnt-enough.html", title: "Figures 2 + 3: why local isn't enough",         session: 1, lead: "B",   min: 15 },
  { id: "p3", file: "p3-reading-design.html",        title: "Reading: leaf-to-leaf + flowlets (§2.5, §2.6)", session: 1, lead: "A",   min: 12 },
  { id: "p4", file: "p4-smart-switch.html",          title: "The smart switch: design (§3)",                 session: 1, lead: "A",   min: 9 },
  { id: "p5", file: "p5-evaluation.html",            title: "Evaluation",                                    session: 2, lead: "B",   min: 15 },
  { id: "p6", file: "p6-price-of-anarchy.html",      title: "Price of Anarchy",                              session: 2, lead: "A",   min: 13 },
  { id: "p7", file: "p7-ai-training.html",           title: "Related: load balancing for AI training",       session: 2, lead: "B",   min: 10 },
  { id: "p8", file: "p8-discussion.html",            title: "Discussion + takeaways",                        session: 2, lead: "A+B", min: 12 }
];
/* Appendix: not timed, not in the main ← → flow; ← → move between a1..a3. */
var APPENDIX = [
  { id: "a1", file: "a1-asic.html",            letter: "A", title: "Appendix A: ASIC implementation (§4)" },
  { id: "a2", file: "a2-more-evaluation.html", letter: "B", title: "Appendix B: more evaluation" },
  { id: "a3", file: "a3-animations.html",      letter: "C", title: "Appendix C: Figure 2 + 3 animations" }
];

(function () {
  "use strict";

  var THEME_KEY = "lesson-theme";

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else if (k === "text") node.textContent = attrs[k];
        else if (k === "html") node.innerHTML = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }

  function pageIndex(id) {
    for (var i = 0; i < PAGES.length; i++) if (PAGES[i].id === id) return i;
    return -1;
  }

  /* where this page sits: { list, i, p, appendix } (main parts or appendix), or null on the index */
  function locate(id) {
    var i = pageIndex(id);
    if (i >= 0) return { list: PAGES, i: i, p: PAGES[i], appendix: false };
    for (var j = 0; j < APPENDIX.length; j++) if (APPENDIX[j].id === id) return { list: APPENDIX, i: j, p: APPENDIX[j], appendix: true };
    return null;
  }
  /* ← / → targets: the neighbour in the same list; the ends go back to the index
     (p1 ← and a1 ← as before; p8 → and a3 → per L11) */
  function prevFile(at) { return at.i > 0 ? at.list[at.i - 1].file : "index.html"; }
  function nextFile(at) { return at.i < at.list.length - 1 ? at.list[at.i + 1].file : "index.html"; }

  // A = violet, B = lavender, A+B = outlined (gold stays for minutes, as in the homework)
  function leadBadge(lead) {
    var cls = lead === "A" ? "badge badge-violet" : lead === "B" ? "badge badge-lavender" : "badge badge-outline";
    return el("span", { class: cls, text: "Lead " + lead });
  }

  function navLink(label, href, rel) {
    var a = el("a", { class: "btn", text: label });
    if (href) {
      a.href = href;
      if (rel) a.rel = rel;
    } else {
      a.classList.add("is-gone");
      a.setAttribute("aria-hidden", "true");
      a.tabIndex = -1;
    }
    return a;
  }

  /* ---------- theme (L6): dark default; saved in localStorage; ?theme= wins (set in <head>) ---------- */
  var SUN = '<svg viewBox="0 0 24 24" class="icon-sun" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" class="icon-moon" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  function themeToggle() {
    var b = el("button", { class: "btn btn-icon theme-toggle", type: "button", html: SUN + MOON });
    function label() {
      var to = currentTheme() === "dark" ? "light" : "dark";
      b.setAttribute("aria-label", "Switch to " + to + " theme");
      b.title = "Switch to " + to + " theme";
    }
    b.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* storage blocked: theme still switches */ }
      label();
    });
    label();
    return b;
  }

  /* ---------- part timer (L4): paused at start; T/click start-pause; R reset; amber <= 2:00; red <= 0 ---------- */
  var timer = null;

  function fmt(sec) {
    var neg = sec < 0;
    var s = Math.abs(sec);
    return (neg ? "-" : "") + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  function makeTimer(minutes) {
    var btn = el("button", { class: "badge timer", type: "button", title: "Start / pause (T) · reset (R)", "aria-pressed": "false" });
    var t = { btn: btn, total: minutes * 60, left: minutes * 60, id: null };
    t.paint = function () {
      btn.textContent = "⏱ " + fmt(t.left);
      btn.classList.toggle("is-running", t.id !== null);
      btn.classList.toggle("is-warn", t.left <= 120 && t.left > 0);
      btn.classList.toggle("is-over", t.left <= 0);
      btn.setAttribute("aria-pressed", t.id !== null ? "true" : "false");
    };
    t.toggle = function () {
      if (t.id !== null) {
        clearInterval(t.id);
        t.id = null;
      } else {
        t.id = setInterval(function () { t.left -= 1; t.paint(); }, 1000);
      }
      t.paint();
    };
    t.reset = function () {
      if (t.id !== null) clearInterval(t.id);
      t.id = null;
      t.left = t.total;
      t.paint();
    };
    btn.addEventListener("click", t.toggle);
    t.paint();
    return t;
  }

  /* ---------- top bar: "S1 · Part 4/8 · Lead B · ⏱ 9:00" (appendix: "Appendix A") | theme ← prev index next → ---------- */
  function renderTopbar() {
    var host = document.getElementById("topbar");
    var at = locate(document.body.getAttribute("data-page"));
    if (!host || !at) return;
    var p = at.p, i = at.i;
    var prev = at.i > 0 ? at.list[at.i - 1].file : null;   // p1 / a1: no prev button (← still goes to the index)
    var next = nextFile(at);                                 // p8 / a3: next → the index
    var sep = function () { return el("span", { class: "sep", "aria-hidden": "true", text: "·" }); };
    timer = at.appendix ? null : makeTimer(p.min);

    host.className = "topbar";
    host.replaceChildren(
      el("div", { class: "topbar-meta" }, at.appendix
        ? [el("span", { text: "Appendix " + p.letter })]
        : [
          el("span", { text: "S" + p.session }), sep(),
          el("span", { text: "Part " + (i + 1) + "/" + PAGES.length }), sep(),
          leadBadge(p.lead), sep(),
          timer.btn
        ]),
      el("nav", { class: "topbar-nav", "aria-label": at.appendix ? "Appendix pages" : "Lesson parts" }, [
        themeToggle(),
        navLink("← prev", prev, "prev"),
        navLink("index", "index.html"),
        navLink("next →", next, "next")
      ]),
      el("div", { class: "scroll-progress", "aria-hidden": "true" })
    );

    document.title = (at.appendix ? "" : "Part " + (i + 1) + " · ") + p.title + " · CONGA lesson";
    var h1 = document.querySelector(".title-block h1");
    if (h1 && h1.textContent.trim() !== p.title) {
      console.warn("lesson.js: <h1> differs from PAGES title for " + p.id + ":", h1.textContent.trim(), "vs", p.title);
    }

    // sticky offsets (p3 chips, anchor jumps) follow the real bar height
    var setH = function () {
      document.documentElement.style.setProperty("--topbar-h", host.getBoundingClientRect().height + "px");
    };
    setH();
    window.addEventListener("resize", setH);

    // 3px scroll progress under the bar
    var bar = host.querySelector(".scroll-progress");
    var onScroll = function () {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = "scaleX(" + (max > 0 ? Math.min(1, window.scrollY / max) : 0) + ")";
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
  }

  /* ---------- index: one column per session (totals from PAGES), then the appendix across both ---------- */
  function renderIndex() {
    var host = document.getElementById("sessions");
    var tools = document.getElementById("theme-slot");
    if (tools) tools.replaceChildren(themeToggle());
    if (!host) return;
    var sessions = [1, 2].map(function (s) {
      var parts = PAGES.filter(function (p) { return p.session === s; });
      var planned = parts.reduce(function (sum, p) { return sum + p.min; }, 0);
      return el("section", { class: "session", "aria-labelledby": "session-" + s }, [
        el("div", { class: "session-head" }, [
          el("h2", { id: "session-" + s, text: "Session " + s + " (" + planned + " min)" }),
          el("span", { class: "session-sum", text: parts.length + " parts · " + planned + " min planned" })
        ]),
        el("ol", { class: "part-list" }, parts.map(function (p) {
          return el("li", null, [
            el("a", { class: "part-card", href: p.file }, [
              el("span", { class: "part-num", text: String(pageIndex(p.id) + 1) }),
              el("span", { class: "part-title", text: p.title }),
              leadBadge(p.lead),
              el("span", { class: "badge badge-gold", text: p.min + " min" })
            ])
          ]);
        }))
      ]);
    });
    var appendix = el("section", { class: "session session-appendix", "aria-labelledby": "session-appendix" }, [
      el("div", { class: "session-head" }, [
        el("h2", { id: "session-appendix", text: "Appendix" }),
        el("span", { class: "session-sum", text: "not timed · not in the → flow" })
      ]),
      el("ol", { class: "part-list" }, APPENDIX.map(function (p) {
        return el("li", null, [
          el("a", { class: "part-card", href: p.file }, [
            el("span", { class: "part-num", text: p.letter }),
            el("span", { class: "part-title", text: p.title.replace(/^Appendix [A-Z]: (.)/, function (m, c) { return c.toUpperCase(); }) })
          ])
        ]);
      }))
    ]);
    host.replaceChildren.apply(host, sessions.concat(appendix));
  }

  /* ---------- media slots (L4) ---------- */
  function showMissing(fig, src, caption) {
    fig.classList.remove("is-filled");
    fig.classList.add("is-missing");
    fig.replaceChildren(el("div", { class: "slot-missing" }, [
      el("span", { text: (caption ? caption + " · " : "") + "file not added yet" }),
      el("span", { class: "slot-path", text: src })
    ]));
  }

  /* L10: an image slot with data-missing="black" shows a solid black 16:9 box (only the expected
     file name, tiny, in the corner) until the file exists; then the image replaces the box. */
  function fillBlack(fig, src, caption) {
    var box = el("div", { class: "slot-black", role: "img", "aria-label": (caption ? caption + ": " : "") + "image not added yet" }, [
      el("span", { class: "slot-black-path", text: src })
    ]);
    fig.classList.add("is-black");
    fig.replaceChildren(box);
    if (caption) fig.appendChild(el("figcaption", { text: caption }));
    var img = el("img", { alt: caption, decoding: "async" });
    img.addEventListener("load", function () {
      fig.classList.remove("is-black");
      fig.classList.add("is-filled");
      box.replaceWith(img);
    });
    img.src = src;
  }

  function fillSlot(fig) {
    var src = fig.getAttribute("data-src");
    var type = fig.getAttribute("data-type");
    var caption = fig.getAttribute("data-caption") || "";
    if (!src) return;
    if (type === "image" && fig.getAttribute("data-missing") === "black") { fillBlack(fig, src, caption); return; }
    var media = type === "video"
      ? el("video", { controls: "", preload: "metadata", playsinline: "" })
      : el("img", { alt: caption, loading: "lazy", decoding: "async" });
    media.addEventListener("error", function () { showMissing(fig, src, caption); });
    media.src = src;
    if (type === "video") {
      var subSrc = fig.getAttribute("data-subtitles");
      if (subSrc) {
        var inline = window.LESSON_SUBTITLES && window.LESSON_SUBTITLES[subSrc];
        var trackSrc = inline ? URL.createObjectURL(new Blob([inline], { type: "text/vtt" })) : subSrc;
        var track = el("track", {
          kind: "subtitles",
          srclang: fig.getAttribute("data-subtitles-lang") || "en",
          label: fig.getAttribute("data-subtitles-label") || "English",
          src: trackSrc,
          "default": ""
        });
        media.appendChild(track);
        var showTrack = function () {
          if (media.textTracks && media.textTracks[0]) media.textTracks[0].mode = "showing";
        };
        media.addEventListener("loadedmetadata", showTrack);
        showTrack();
      }
    }
    fig.classList.add("is-filled");
    fig.replaceChildren(media);
    if (caption) fig.appendChild(el("figcaption", { text: caption }));
  }


  /* ---------- step player (L12): a click-through animation, one clip per step ----------
     <figure class="step-player" data-steps="9" data-src-pattern="assets/video/poa-steps/step{nn}.mp4"
             data-caption="…"></figure>   ({n} = 1, 2 … · {nn} = 01, 02 …)
     Starts on step 1's first frame. ▶ Next (or N, or a click on the video) plays the next clip once and
     holds its last frame; ◀ Back (B) replays the previous step; ↺ Restart goes back to step 1's first frame.
     Two stacked <video>s: the hidden one already holds the next clip, so a step starts without a gap.
     N / B work while the player is hovered or has focus; ← → PageUp PageDown stay page keys. */
  var stepPlayers = [];

  function stepSrc(pattern, n) {
    return pattern.replace("{nn}", String(n).padStart(2, "0")).replace("{n}", String(n));
  }

  function makeStepPlayer(fig) {
    var total = parseInt(fig.getAttribute("data-steps"), 10) || 1;
    var pattern = fig.getAttribute("data-src-pattern") || "";
    var caption = fig.getAttribute("data-caption") || "";
    var vid = function () {
      var v = el("video", { muted: "", playsinline: "", preload: "auto", disablepictureinpicture: "" });
      v.muted = true;
      return v;
    };
    var front = vid(), back = vid();
    front.className = "is-front";
    var missing = el("div", { class: "slot-missing step-missing", hidden: "" });
    var stage = el("div", { class: "step-stage", title: "Click for the next step (N)" }, [front, back, missing]);
    var label = el("span", { class: "step-label", "aria-live": "polite" });
    var bBack = el("button", { class: "btn", type: "button", text: "◀ Back", title: "Replay the previous step (B)" });
    var bNext = el("button", { class: "btn btn-next", type: "button", text: "▶ Next", title: "Play the next step (N)" });
    var bRestart = el("button", { class: "btn", type: "button", text: "↺ Restart", title: "Back to step 1" });
    fig.classList.add("is-filled");
    fig.setAttribute("tabindex", "0");
    fig.setAttribute("aria-label", (caption ? caption + ": " : "") + "step-by-step animation. N next, B back.");
    fig.replaceChildren(stage, el("div", { class: "step-bar" }, [label, el("div", { class: "step-buttons" }, [bBack, bNext, bRestart])]));
    if (caption) fig.appendChild(el("figcaption", { text: caption }));

    var st = { k: 1, played: false, token: 0 };

    function paint() {
      label.textContent = "Step " + st.k + " / " + total;
      bBack.disabled = st.k === 1 && !st.played;
      bNext.disabled = st.k === total && st.played;
    }
    function showMissing(src) {
      missing.replaceChildren(el("span", { text: "file not added yet" }), el("span", { class: "slot-path", text: src }));
      missing.hidden = false;
    }
    function preload(n) {
      if (n > total) return;
      var src = stepSrc(pattern, n);
      if (back.getAttribute("src") !== src) { back.setAttribute("src", src); back.load(); }
    }
    /* show step n on the hidden video, then swap it to the front: playing it once, or on its first frame */
    function show(n, play) {
      var token = ++st.token;          // a newer click wins over a slower load
      var src = stepSrc(pattern, n);
      var v = back;
      missing.hidden = true;
      var go = function () {
        if (token !== st.token) return;
        v.currentTime = 0;
        var swap = function () {
          if (token !== st.token) return;
          front.pause();
          front.className = ""; v.className = "is-front";
          back = front; front = v;
          preload(n + 1);
        };
        if (play) {
          var pr = v.play();
          if (pr && pr.then) pr.then(swap, swap); else swap();
        } else {
          v.pause();
          if (v.readyState >= 2) swap(); else v.addEventListener("loadeddata", swap, { once: true });
        }
      };
      v.onerror = function () { if (token === st.token) showMissing(src); };
      if (v.getAttribute("src") !== src) { v.setAttribute("src", src); v.load(); }
      if (v.readyState >= 1) go(); else v.addEventListener("loadedmetadata", go, { once: true });
      st.k = n; st.played = !!play;
      paint();
    }
    function next() {
      if (!st.played) {                 // the step on screen has not run yet (start, or after Restart): run it
        st.played = true;
        front.currentTime = 0;
        front.play();
        paint();
      } else if (st.k < total) show(st.k + 1, true);
    }
    function prev() {
      if (st.k > 1) show(st.k - 1, true); else restart();
    }
    function restart() { show(1, false); }

    bNext.addEventListener("click", next);
    bBack.addEventListener("click", prev);
    bRestart.addEventListener("click", restart);
    stage.addEventListener("click", next);
    var hovered = false;
    fig.addEventListener("mouseenter", function () { hovered = true; });
    fig.addEventListener("mouseleave", function () { hovered = false; });
    // stage size follows the clips (first one to report its size)
    var sized = false;
    [front, back].forEach(function (v) {
      v.addEventListener("loadedmetadata", function () {
        if (!sized && v.videoWidth) { sized = true; stage.style.aspectRatio = v.videoWidth + " / " + v.videoHeight; }
      });
    });
    show(1, false);
    return { fig: fig, next: next, prev: prev, restart: restart, active: function () { return hovered || fig.contains(document.activeElement); } };
  }

  function initStepPlayers() {
    stepPlayers = Array.prototype.map.call(document.querySelectorAll("figure.step-player"), makeStepPlayer);
  }
  /* N / B for the player under the mouse or with focus; true when the key was used */
  function onStepKey(k) {
    if (k !== "n" && k !== "b") return false;
    for (var i = 0; i < stepPlayers.length; i++) {
      if (stepPlayers[i].active()) { if (k === "n") stepPlayers[i].next(); else stepPlayers[i].prev(); return true; }
    }
    return false;
  }

  /* click an image: full-screen overlay; Esc or a click closes it */
  var overlay = null;
  function closeZoom() {
    if (overlay) { overlay.remove(); overlay = null; }
  }
  function openZoom(img) {
    closeZoom();
    overlay = el("div", { class: "zoom-overlay", role: "dialog", "aria-label": img.alt || "Figure" }, [
      el("img", { src: img.currentSrc || img.src, alt: img.alt })
    ]);
    overlay.addEventListener("click", closeZoom);
    document.body.appendChild(overlay);
  }

  /* ---------- keys (L4, with L6 override) ----------
     → next · ← prev · Home or I index · F full screen · V play/pause first video · T timer · R reset · Esc close zoom.
     L6: Space, PageUp and PageDown are NOT taken; they scroll the long page as usual. */
  function go(file) {
    if (file) location.href = file;
  }

  function onKey(e) {
    if (onReaderKey(e)) return;   // the passage reader has the keys while it is open
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (overlay) {
      if (e.key === "Escape") { closeZoom(); e.preventDefault(); }
      return;
    }
    var t = e.target;
    if (t && t.closest && t.closest("video, summary, input, textarea, select, [contenteditable]")) return;
    var at = locate(document.body.getAttribute("data-page"));   // null on the index
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (onStepKey(k)) { e.preventDefault(); return; }
    var handled = true;
    switch (k) {
      case "ArrowRight": go(at ? nextFile(at) : PAGES[0].file); break;
      case "ArrowLeft": if (at) go(prevFile(at)); break;
      case "Home": case "i": if (at) go("index.html"); break;
      case "f":
        if (document.fullscreenElement) document.exitFullscreen();
        else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
        break;
      case "v": {
        var v = document.querySelector("figure.slot video");
        if (v) { if (v.paused) v.play(); else v.pause(); }
        break;
      }
      case "t": if (timer) timer.toggle(); break;
      case "r": if (timer) timer.reset(); break;
      default: handled = false;
    }
    if (handled) e.preventDefault();
  }

  /* ---------- reading zoom (L7): full-screen reader for one passage ----------
     "⤢ Zoom" on each card, or click the card. + / − (A+ / A−) change the size by 0.2rem, 0 resets,
     → / ← next / previous passage on this page, Esc or ✕ closes. Page keys are off while it is open.
     The chosen size is kept for the session (sessionStorage when allowed, else this variable). */
  var READER_DEFAULT = 2.4, READER_MIN = 1.2, READER_MAX = 5, READER_KEY = "lesson-reader-size";
  var readerSize = READER_DEFAULT;
  try { var saved = parseFloat(sessionStorage.getItem(READER_KEY)); if (saved >= READER_MIN && saved <= READER_MAX) readerSize = saved; } catch (e) { /* storage blocked: variable only */ }
  var reader = null;   // { box, cards, i, back }

  function cards() { return Array.prototype.slice.call(document.querySelectorAll(".reading-card")); }

  function setReaderSize(rem) {
    readerSize = Math.round(Math.min(READER_MAX, Math.max(READER_MIN, rem)) * 10) / 10;
    try { sessionStorage.setItem(READER_KEY, String(readerSize)); } catch (e) { /* storage blocked */ }
    if (reader) {
      reader.box.style.setProperty("--reader-size", readerSize + "rem");
      reader.box.querySelector(".reader-size").textContent = readerSize.toFixed(1) + "rem";
    }
  }

  function showPassage(i) {
    var list = reader.cards;
    reader.i = (i + list.length) % list.length;
    var card = list[reader.i];
    var label = card.querySelector(".card-label");
    var text = card.querySelector(".reading-text");
    var labelText = label ? label.cloneNode(true) : null;
    if (labelText) labelText.querySelectorAll(".zoom-btn").forEach(function (b) { b.remove(); });
    reader.box.querySelector(".reader-label").replaceChildren.apply(reader.box.querySelector(".reader-label"), labelText ? Array.prototype.slice.call(labelText.childNodes) : []);
    reader.box.querySelector(".reader-text").replaceChildren(text.cloneNode(true));
    reader.box.querySelector(".reader-pos").textContent = (reader.i + 1) + " / " + list.length;
    reader.box.querySelector(".reader-body").scrollTop = 0;
  }

  function openReader(card) {
    if (reader) closeReader();
    var list = cards();
    var btn = function (cls, label, text, fn) {
      var b = el("button", { class: "btn " + cls, type: "button", "aria-label": label, title: label, text: text });
      b.addEventListener("click", function (e) { e.stopPropagation(); fn(); });
      return b;
    };
    var box = el("div", { class: "reader", role: "dialog", "aria-modal": "true", "aria-label": "Passage reader" }, [
      el("div", { class: "reader-bar" }, [
        el("span", { class: "reader-pos" }),
        el("div", { class: "reader-tools" }, [
          btn("reader-prev", "Previous passage (←)", "←", function () { showPassage(reader.i - 1); }),
          btn("reader-next", "Next passage (→)", "→", function () { showPassage(reader.i + 1); }),
          btn("reader-smaller", "Smaller text (−)", "A−", function () { setReaderSize(readerSize - 0.2); }),
          el("span", { class: "reader-size" }),
          btn("reader-bigger", "Bigger text (+)", "A+", function () { setReaderSize(readerSize + 0.2); }),
          btn("reader-close", "Close (Esc)", "✕", closeReader)
        ])
      ]),
      el("div", { class: "reader-body", tabindex: "-1" }, [
        el("div", { class: "reader-page" }, [
          el("h2", { class: "reader-label" }),
          el("div", { class: "reader-text" })
        ])
      ])
    ]);
    reader = { box: box, cards: list, i: 0, back: document.activeElement };
    document.body.appendChild(box);
    document.documentElement.classList.add("reader-open");
    setReaderSize(readerSize);
    showPassage(list.indexOf(card));
    box.querySelector(".reader-body").focus();
  }

  function closeReader() {
    if (!reader) return;
    var back = reader.back;
    reader.box.remove();
    reader = null;
    document.documentElement.classList.remove("reader-open");
    if (back && back.focus) back.focus();
  }

  function onReaderKey(e) {
    if (!reader) return false;
    if (e.ctrlKey || e.metaKey || e.altKey) return true;   // let browser shortcuts through, but no page keys
    var k = e.key;
    if (k === "Escape") closeReader();
    else if (k === "ArrowRight") showPassage(reader.i + 1);
    else if (k === "ArrowLeft") showPassage(reader.i - 1);
    else if (k === "+" || k === "=") setReaderSize(readerSize + 0.2);
    else if (k === "-" || k === "_" || k === "−") setReaderSize(readerSize - 0.2);
    else if (k === "0") setReaderSize(READER_DEFAULT);
    else return true;    // Space, PageUp/PageDown, arrows up/down: scroll the reader natively
    e.preventDefault();
    return true;
  }

  function initReader() {
    cards().forEach(function (card) {
      var label = card.querySelector(".card-label");
      var b = el("button", { class: "btn zoom-btn", type: "button", text: "⤢ Zoom", "aria-label": "Zoom this passage" });
      b.addEventListener("click", function (e) { e.stopPropagation(); openReader(card); });
      (label || card).appendChild(b);
      card.classList.add("is-zoomable");
      card.addEventListener("click", function (e) {
        if (e.target.closest("a, button, figure") || String(window.getSelection())) return;  // keep text selection usable
        openReader(card);
      });
    });
  }

  function initHints() {
    Array.prototype.forEach.call(document.querySelectorAll("button[data-hint-toggle]"), function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("aria-controls");
        var box = id ? document.getElementById(id) : null;
        if (!box) return;
        var show = box.hasAttribute("hidden");
        if (show) box.removeAttribute("hidden");
        else box.setAttribute("hidden", "");
        btn.setAttribute("aria-expanded", String(show));
        btn.textContent = show ? "Hide Hint" : "Reveal Hint";
      });
    });
  }

  function initAnswers() {
    Array.prototype.forEach.call(document.querySelectorAll("button[data-answer-toggle]"), function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("aria-controls");
        var box = id ? document.getElementById(id) : null;
        if (!box) return;
        var show = box.hasAttribute("hidden");
        if (show) box.removeAttribute("hidden");
        else box.setAttribute("hidden", "");
        btn.setAttribute("aria-expanded", String(show));
        btn.textContent = show ? "Hide Answer" : "Reveal Answer";
      });
    });
  }

  function init() {
    renderTopbar();
    renderIndex();
    Array.prototype.forEach.call(document.querySelectorAll("figure.slot[data-src]"), fillSlot);
    document.addEventListener("click", function (e) {
      var img = e.target.closest && e.target.closest("figure.slot img");
      if (img) openZoom(img);
    });
    document.addEventListener("keydown", onKey);
    initReader();
    initStepPlayers();
    initHints();
    initAnswers();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
