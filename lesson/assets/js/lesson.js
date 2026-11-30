/* Lesson site script. A classic script (not an ES module), so pages also work
   when opened straight from disk (file://).
   L1 PAGES + top bar + agenda · L4 media slots, zoom, keys, timer · L6 theme toggle, scroll progress. */

/* Single source of truth for the 9 parts (specs/lesson/00-context.md, "Pages"). */
var PAGES = [
  { id: "p1", file: "p1-why-conga.html",        title: "Why CONGA?",                               session: 1, lead: "A",   min: 10 },
  { id: "p2", file: "p2-video.html",            title: "The video",                                session: 1, lead: "B",   min: 7 },
  { id: "p3", file: "p3-reading.html",          title: "Reading: how CONGA works",                 session: 1, lead: "A",   min: 12 },
  { id: "p4", file: "p4-fig2-fig3.html",        title: "Figures 2 + 3: why local isn't enough",    session: 1, lead: "B",   min: 16 },
  { id: "p5", file: "p5-smart-switch.html",     title: "The smart switch: ASIC + DRE",             session: 2, lead: "A",   min: 6 },
  { id: "p6", file: "p6-evaluation.html",       title: "Evaluation",                               session: 2, lead: "B",   min: 14 },
  { id: "p7", file: "p7-price-of-anarchy.html", title: "Price of Anarchy",                         session: 2, lead: "A",   min: 10 },
  { id: "p8", file: "p8-ai-training.html",      title: "Related: load balancing for AI training",  session: 2, lead: "B",   min: 8 },
  { id: "p9", file: "p9-discussion.html",       title: "Discussion + takeaways",                   session: 2, lead: "A+B", min: 10 }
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

  /* ---------- top bar: "S1 · Part 4/9 · Lead B · ⏱ 16:00" | theme ← prev index next → ---------- */
  function renderTopbar() {
    var host = document.getElementById("topbar");
    var i = pageIndex(document.body.getAttribute("data-page"));
    if (!host || i < 0) return;
    var p = PAGES[i];
    var prev = PAGES[i - 1];
    var next = PAGES[i + 1];
    var sep = function () { return el("span", { class: "sep", "aria-hidden": "true", text: "·" }); };
    timer = makeTimer(p.min);

    host.className = "topbar";
    host.replaceChildren(
      el("div", { class: "topbar-meta" }, [
        el("span", { text: "S" + p.session }), sep(),
        el("span", { text: "Part " + (i + 1) + "/" + PAGES.length }), sep(),
        leadBadge(p.lead), sep(),
        timer.btn
      ]),
      el("nav", { class: "topbar-nav", "aria-label": "Lesson parts" }, [
        themeToggle(),
        navLink("← prev", prev && prev.file, "prev"),
        navLink("index", "index.html"),
        navLink("next →", next && next.file, "next")
      ]),
      el("div", { class: "scroll-progress", "aria-hidden": "true" })
    );

    document.title = "Part " + (i + 1) + " · " + p.title + " · CONGA lesson";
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

  /* ---------- index: one column per session, one card per part, all from PAGES ---------- */
  function renderIndex() {
    var host = document.getElementById("sessions");
    var tools = document.getElementById("theme-slot");
    if (tools) tools.replaceChildren(themeToggle());
    if (!host) return;
    host.replaceChildren.apply(host, [1, 2].map(function (s) {
      var parts = PAGES.filter(function (p) { return p.session === s; });
      var planned = parts.reduce(function (sum, p) { return sum + p.min; }, 0);
      return el("section", { class: "session", "aria-labelledby": "session-" + s }, [
        el("div", { class: "session-head" }, [
          el("h2", { id: "session-" + s, text: "Session " + s + " (50 min)" }),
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
    }));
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

  function fillSlot(fig) {
    var src = fig.getAttribute("data-src");
    var type = fig.getAttribute("data-type");
    var caption = fig.getAttribute("data-caption") || "";
    if (!src) return;
    var media = type === "video"
      ? el("video", { controls: "", preload: "metadata", playsinline: "" })
      : el("img", { alt: caption, loading: "lazy", decoding: "async" });
    media.addEventListener("error", function () { showMissing(fig, src, caption); });
    media.src = src;
    fig.classList.add("is-filled");
    fig.replaceChildren(media);
    if (caption) fig.appendChild(el("figcaption", { text: caption }));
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
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (overlay) {
      if (e.key === "Escape") { closeZoom(); e.preventDefault(); }
      return;
    }
    var t = e.target;
    if (t && t.closest && t.closest("video, summary, input, textarea, select, [contenteditable]")) return;
    var i = pageIndex(document.body.getAttribute("data-page"));
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    var handled = true;
    switch (k) {
      case "ArrowRight": if (i >= 0) go(PAGES[i + 1] && PAGES[i + 1].file); else go(PAGES[0].file); break;
      case "ArrowLeft": if (i > 0) go(PAGES[i - 1].file); else if (i === 0) go("index.html"); break;
      case "Home": case "i": if (i >= 0) go("index.html"); break;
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

  /* ---------- p3: chips follow the group in view ---------- */
  function groupChips() {
    var chips = document.querySelectorAll(".group-chips .chip");
    if (!chips.length || !("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        chips.forEach(function (c) { c.classList.toggle("is-selected", c.getAttribute("href") === "#" + en.target.id); });
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    document.querySelectorAll(".group[id]").forEach(function (g) { io.observe(g); });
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
    groupChips();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
