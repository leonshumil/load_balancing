/* Lesson site script. A classic script (not an ES module), so index.html also works
   when opened straight from disk (file://).
   L1: the PAGES list, the top bar and the index agenda. L2: media slot filling.
   L4 adds keyboard nav and the running timer. */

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

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else if (k === "text") node.textContent = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }

  function clock(min) {
    return min + ":00";
  }

  // A = violet, B = lavender, A+B = outlined (gold stays for minutes, as in the homework)
  function leadBadge(lead) {
    var cls = lead === "A" ? "badge badge-violet" : lead === "B" ? "badge badge-lavender" : "badge badge-outline";
    return el("span", { class: cls, title: "Lead " + lead, text: "Lead " + lead });
  }

  function pageIndex(id) {
    for (var i = 0; i < PAGES.length; i++) if (PAGES[i].id === id) return i;
    return -1;
  }

  function navLink(label, href, rel) {
    var a = el("a", { class: "btn", text: label });
    if (href) {
      a.href = href;
      if (rel) a.rel = rel;
    } else {
      a.setAttribute("aria-disabled", "true");
    }
    return a;
  }

  /* Top bar: "S1 · Part 4/9 · Lead B · ⏱ 16:00" left, "← prev  index  next →" right. */
  function renderTopbar() {
    var host = document.getElementById("topbar");
    var id = document.body.getAttribute("data-page");
    var i = pageIndex(id);
    if (!host || i < 0) return;
    var p = PAGES[i];
    var prev = PAGES[i - 1];
    var next = PAGES[i + 1];
    var sep = function () { return el("span", { class: "sep", "aria-hidden": "true", text: "·" }); };

    host.className = "topbar";
    host.replaceChildren(
      el("div", { class: "topbar-meta" }, [
        el("span", { text: "S" + p.session }), sep(),
        el("span", { text: "Part " + (i + 1) + "/" + PAGES.length }), sep(),
        leadBadge(p.lead), sep(),
        el("span", { class: "badge badge-gold", "data-timer": String(p.min * 60), text: "⏱ " + clock(p.min) })
      ]),
      el("nav", { class: "topbar-nav", "aria-label": "Lesson parts" }, [
        navLink("← prev", prev && prev.file, "prev"),
        navLink("index", "index.html"),
        navLink("next →", next && next.file, "next")
      ])
    );

    document.title = "Part " + (i + 1) + " · " + p.title + " · CONGA lesson";
    var h1 = document.querySelector(".title-block h1");
    if (h1 && h1.textContent.trim() !== p.title) {
      console.warn("lesson.js: <h1> differs from PAGES title for " + id + ":", h1.textContent.trim(), "vs", p.title);
    }
  }

  /* Index: one column per session, one card per part, all from PAGES. */
  function renderIndex() {
    var host = document.getElementById("sessions");
    if (!host) return;
    var sessions = [1, 2];
    host.replaceChildren.apply(host, sessions.map(function (s) {
      var parts = PAGES.filter(function (p) { return p.session === s; });
      var planned = parts.reduce(function (sum, p) { return sum + p.min; }, 0);
      return el("section", { class: "session", "aria-labelledby": "session-" + s }, [
        el("div", { class: "session-head" }, [
          el("h2", { id: "session-" + s, text: "Session " + s + " (50 min)" }),
          el("span", { class: "session-sum", text: parts.length + " parts · " + planned + " min planned" })
        ]),
        el("ol", { class: "part-list" }, parts.map(function (p) {
          var n = pageIndex(p.id) + 1;
          return el("li", null, [
            el("a", { class: "part-card", href: p.file }, [
              el("span", { class: "part-num", text: String(n) }),
              el("span", { class: "part-title", text: p.title }),
              leadBadge(p.lead),
              el("span", { class: "badge badge-gold", text: p.min + " min" })
            ])
          ]);
        }))
      ]);
    }));
  }

  /* Media slots: <figure class="slot" data-type="video|image" data-src="assets/..." data-caption="...">.
     Fills the figure; if the file is missing, shows a dashed box with the expected path. */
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
    var media;
    if (type === "video") {
      media = el("video", { controls: "", preload: "metadata", playsinline: "" });
    } else {
      media = el("img", { alt: caption, decoding: "async" });
    }
    media.addEventListener("error", function () { showMissing(fig, src, caption); });
    media.src = src;
    fig.classList.add("is-filled");
    fig.replaceChildren(media);
    if (caption) fig.appendChild(el("figcaption", { text: caption }));
  }

  function init() {
    renderTopbar();
    renderIndex();
    Array.prototype.forEach.call(document.querySelectorAll("figure.slot[data-src]"), fillSlot);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
