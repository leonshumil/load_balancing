/* Interactive 4-step visualizer for AI Training Load Balancing (McClure et al. 2026).
   Classic IIFE script (works over HTTP and file:// without a bundler).
   Exposes window.AILoadBalancingVisualizer = { mount } and auto-mounts [data-ai-lb-viz]. */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";

  var STEPS = [
    {
      step: 1,
      title: "Step 1: The AI Elephant Flow (The Problem)",
      text: "AI training generates massive, gapless, synchronized flows (Elephant Flows)."
    },
    {
      step: 2,
      title: "Step 2: The Past — CONGA / Flowlets (The \"Train\")",
      text: "Because there are no 500µs gaps, CONGA's flowlets degrade to ECMP. The entire flow is pinned to a single path."
    },
    {
      step: 3,
      title: "Step 3: The Future — Packet Spraying (The \"Sprinkler\")",
      text: "AI demands aggressive packet-level spraying. Packets are distributed across all paths simultaneously, ignoring TCP in-order constraints."
    },
    {
      step: 4,
      title: "Step 4: Link Failure — Host vs. Switch",
      text: "Under link failure, host-based spraying dominates. Hosts instantly detect missing ACKs, while switches wait for slow routing updates."
    }
  ];

  // Lucide-style inline SVG icons
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
  var ICON_PLAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>';

  var SPINE_Y = [92, 178, 264, 350];

  function svgEl(tag, attrs, children) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "text") node.textContent = attrs[k];
        else node.setAttribute(k, String(attrs[k]));
      });
    }
    (children || []).forEach(function (c) {
      if (c) node.appendChild(c);
    });
    return node;
  }

  function htmlEl(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else if (k === "text") node.textContent = attrs[k];
        else if (k === "html") node.innerHTML = attrs[k];
        else node.setAttribute(k, String(attrs[k]));
      });
    }
    (children || []).forEach(function (c) {
      if (c) node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }

  function mount(host) {
    if (!host) return null;

    var currentStep = 1;
    var failureMode = "compare"; // "compare" | "switch" | "host"
    var isPaused = false;
    var rafId = null;
    var activeRunner = null;
    var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Header
    var stepPills = STEPS.map(function (s) {
      var b = htmlEl("button", {
        type: "button",
        class: "ailb-step-pill",
        "data-step": s.step,
        text: "Step " + s.step
      });
      b.addEventListener("click", function () { goToStep(s.step); });
      return b;
    });

    var head = htmlEl("div", { class: "ailb-head" }, [
      htmlEl("div", { class: "ailb-head-title" }, [
        htmlEl("span", { class: "badge badge-violet", text: "AI Fabrics" }),
        htmlEl("h2", { text: "AI Training Load Balancing — Interactive Walkthrough" })
      ]),
      htmlEl("div", { class: "ailb-steps", role: "tablist", "aria-label": "AI load balancing steps" }, stepPills)
    ]);

    // SVG Stage (viewBox 0 0 960 440)
    var svg = svgEl("svg", {
      class: "ailb-svg",
      viewBox: "0 0 960 440",
      role: "img",
      "aria-label": "Network topology: Host A, ToR Switch, 4-path Spine Cloud, and Host B"
    });

    var defs = svgEl("defs", null, [
      svgEl("linearGradient", { id: "ailb-elephant-grad", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, [
        svgEl("stop", { offset: "0%", "stop-color": "#7C3AED" }),
        svgEl("stop", { offset: "100%", "stop-color": "#8B5CF6" })
      ]),
      svgEl("marker", { id: "ailb-arr-muted", viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" }, [
        svgEl("path", { d: "M 0 1 L 9 5 L 0 9 z", fill: "var(--muted)" })
      ])
    ]);
    svg.appendChild(defs);

    // Middle Spine Cloud enclosure
    svg.appendChild(svgEl("rect", { class: "ailb-cloud", x: 372, y: 26, width: 318, height: 388, rx: 28 }));
    svg.appendChild(svgEl("text", { class: "ailb-node-title", x: 531, y: 52, "text-anchor": "middle", text: "Spine Cloud (4 Parallel Paths)" }));

    // Host A -> ToR link
    var hostToTorLink = svgEl("path", { class: "ailb-path is-active", d: "M 196 220 L 236 220" });
    svg.appendChild(hostToTorLink);

    // 4 Parallel Paths from ToR (288, 220) -> Spine[i] (531, SPINE_Y[i]) -> Host B (744, 220)
    var routePaths = [];
    var leftBranchEls = [];
    var rightBranchEls = [];
    var spineNodeEls = [];

    for (var i = 0; i < 4; i++) {
      var sy = SPINE_Y[i];
      var dLeft = "M 336 220 C 390 220 420 " + sy + " 512 " + sy;
      var dRight = "M 550 " + sy + " C 640 " + sy + " 680 220 744 220";
      var dFull = "M 196 220 L 336 220 C 390 220 420 " + sy + " 531 " + sy + " C 640 " + sy + " 680 220 744 220";

      var lb = svgEl("path", { class: "ailb-path", d: dLeft });
      var rb = svgEl("path", { class: "ailb-path", d: dRight });
      var fp = svgEl("path", { style: "fill:none; stroke:none;", d: dFull });
      svg.appendChild(lb);
      svg.appendChild(rb);
      svg.appendChild(fp);
      leftBranchEls.push(lb);
      rightBranchEls.push(rb);
      routePaths.push(fp);

      var spNode = svgEl("rect", { class: "ailb-spine-node", x: 511, y: sy - 16, width: 40, height: 32, rx: 8 });
      svg.appendChild(spNode);
      spineNodeEls.push(spNode);
      svg.appendChild(svgEl("text", { class: "ailb-label-strong ailb-mono", x: 531, y: sy + 4, "text-anchor": "middle", text: "S" + (i + 1) }));
      svg.appendChild(svgEl("text", { class: "ailb-label ailb-mono", x: 432, y: sy - 10, "text-anchor": "middle", text: "Path " + (i + 1) }));
    }

    // Left: Host A (Sender GPU/Server)
    var hostABox = svgEl("rect", { class: "ailb-node-box", x: 24, y: 120, width: 174, height: 200, rx: 14 });
    svg.appendChild(hostABox);
    svg.appendChild(svgEl("text", { class: "ailb-node-title", x: 111, y: 146, "text-anchor": "middle", text: "Host A" }));
    svg.appendChild(svgEl("text", { class: "ailb-node-sub", x: 111, y: 164, "text-anchor": "middle", text: "(Sender GPU / Server)" }));

    // Step 1: Massive unbroken Elephant Flow block inside Host A
    var elephantBlock = svgEl("g", { style: "transition: opacity 0.25s ease;" }, [
      svgEl("rect", { class: "ailb-elephant-rect", x: 38, y: 184, width: 146, height: 92, rx: 10 }),
      svgEl("text", { class: "ailb-elephant-title", x: 111, y: 218, text: "AI Elephant Flow" }),
      svgEl("text", { class: "ailb-elephant-sub", x: 111, y: 238, text: "Massive · Gapless" }),
      svgEl("text", { class: "ailb-elephant-sub", x: 111, y: 254, text: "Synchronized AllReduce" })
    ]);
    svg.appendChild(elephantBlock);

    // Step 3/4 shredded NIC status inside Host A
    var hostSprayBox = svgEl("g", { style: "opacity:0; transition: opacity 0.25s ease;" }, [
      svgEl("rect", { x: 38, y: 184, width: 146, height: 64, rx: 8, fill: "var(--viz-inner-bg)", stroke: "var(--viz-blue)", "stroke-width": 1.6 }),
      svgEl("text", { class: "ailb-label-strong", x: 111, y: 206, "text-anchor": "middle", style: "fill: var(--viz-blue);", text: "RDMA NIC Sprinkler" }),
      svgEl("text", { class: "ailb-label ailb-mono", x: 111, y: 226, "text-anchor": "middle", text: "Spray Pkts 1, 2, 3, 4…" })
    ]);
    svg.appendChild(hostSprayBox);

    // Step 4: Host A Stopwatch / Timeout badge (Lucide Timer icon)
    var hostTimerBadge = svgEl("g", { class: "ailb-timer-badge", style: "opacity:0;", transform: "translate(111, 290)" }, [
      svgEl("rect", { x: -78, y: -17, width: 156, height: 34, rx: 9 }),
      // Timer icon (left)
      svgEl("g", { transform: "translate(-58, 0)" }, [
        svgEl("circle", { cx: 0, cy: 2, r: 7, fill: "none", stroke: "var(--viz-green)", "stroke-width": 1.8 }),
        svgEl("path", { d: "M -2.5 -7 L 2.5 -7 M 0 -5 L 0 -7 M 0 2 L 3 -1", fill: "none", stroke: "var(--viz-green)", "stroke-width": 1.8, "stroke-linecap": "round" })
      ]),
      svgEl("text", { x: 12, y: -1, "text-anchor": "middle", text: "ACK Timeout!" }),
      svgEl("text", { x: 12, y: 11, "text-anchor": "middle", style: "font-size:9px;", text: "Drop Path 3 → P1,2,4" })
    ]);
    svg.appendChild(hostTimerBadge);

    // ToR Switch
    var torBox = svgEl("rect", { class: "ailb-node-box", x: 236, y: 148, width: 102, height: 144, rx: 12 });
    svg.appendChild(torBox);
    svg.appendChild(svgEl("text", { class: "ailb-node-title", x: 287, y: 204, "text-anchor": "middle", text: "ToR" }));
    svg.appendChild(svgEl("text", { class: "ailb-node-sub", x: 287, y: 222, "text-anchor": "middle", text: "Switch" }));
    var torModeLabel = svgEl("text", { class: "ailb-label ailb-mono", x: 287, y: 256, "text-anchor": "middle", text: "Waiting" });
    svg.appendChild(torModeLabel);

    // Step 4: ToR "?" tooltip (Lucide HelpCircle feel)
    var torQuestionTip = svgEl("g", { class: "ailb-tooltip", style: "opacity:0;", transform: "translate(287, 114)" }, [
      svgEl("rect", { x: -78, y: -22, width: 156, height: 38, rx: 8 }),
      svgEl("path", { d: "M -6 16 L 0 24 L 6 16", fill: "var(--panel-raised)", stroke: "var(--viz-amber)", "stroke-width": 1.8 }),
      svgEl("circle", { cx: -58, cy: -3, r: 9, fill: "var(--viz-amber)" }),
      svgEl("text", { x: -58, y: 1, "text-anchor": "middle", style: "fill:#FFFFFF; font-size:12px; font-weight:800;", text: "?" }),
      svgEl("text", { x: 10, y: -5, "text-anchor": "middle", text: "Blind to link down!" }),
      svgEl("text", { x: 10, y: 8, "text-anchor": "middle", style: "fill: var(--muted); font-size:9px;", text: "Slow routing update" })
    ]);
    svg.appendChild(torQuestionTip);

    // Right: Host B (Receiver GPU/Server)
    var hostBBox = svgEl("rect", { class: "ailb-node-box", x: 744, y: 120, width: 192, height: 200, rx: 14 });
    svg.appendChild(hostBBox);
    svg.appendChild(svgEl("text", { class: "ailb-node-title", x: 840, y: 146, "text-anchor": "middle", text: "Host B" }));
    svg.appendChild(svgEl("text", { class: "ailb-node-sub", x: 840, y: 164, "text-anchor": "middle", text: "(Receiver GPU / Server)" }));

    // Step 3: Out-of-order arrival buffer inside Host B
    var oooBox = svgEl("g", { class: "ailb-ooo-box", style: "opacity:0; transition: opacity 0.25s ease;", transform: "translate(756, 186)" }, [
      svgEl("rect", { x: 0, y: 0, width: 168, height: 94, rx: 8 }),
      svgEl("text", { class: "ailb-ooo-title", x: 84, y: 20, text: "Arrived Out of Order:" }),
      svgEl("text", { class: "ailb-ooo-seq", x: 84, y: 44, text: "1 · 3 · 2 · 4 · 7 · 5…" }),
      svgEl("rect", { x: 24, y: 58, width: 120, height: 24, rx: 12, style: "fill: var(--viz-green-fill); stroke: var(--viz-green); stroke-width: 1.4;" }),
      svgEl("text", { x: 84, y: 74, "text-anchor": "middle", style: "fill: var(--viz-green); font-size: 10px; font-weight: 700;", text: "RDMA Reorder OK" })
    ]);
    svg.appendChild(oooBox);

    // Step 2: Path 2 Queue overflow + Drop/Congestion badge (AlertTriangle icon)
    var congestionGroup = svgEl("g", { style: "opacity:0; transition: opacity 0.25s ease;", transform: "translate(620, 118)" }, [
      svgEl("text", { class: "ailb-label-strong", style: "fill: var(--viz-red);", x: 0, y: -6, "text-anchor": "middle", text: "Path 2 Queue" }),
      svgEl("rect", { class: "ailb-queue-frame", x: -56, y: 2, width: 112, height: 14, rx: 4 }),
      svgEl("rect", { class: "ailb-queue-fill", x: -54, y: 4, width: 108, height: 10, rx: 3 }),
      svgEl("g", { class: "ailb-warn-badge", transform: "translate(0, 34)" }, [
        svgEl("rect", { x: -78, y: -13, width: 156, height: 26, rx: 13 }),
        svgEl("path", { d: "M -62 6 L -55 -6 L -48 6 Z", fill: "#FFFFFF" }),
        svgEl("text", { x: -55, y: 4.5, "text-anchor": "middle", style: "fill: var(--viz-red); font-size:9px; font-weight:800;", text: "!" }),
        svgEl("text", { x: 10, y: 4, "text-anchor": "middle", text: "Drop / Congestion" })
      ])
    ]);
    var queueFill = congestionGroup.querySelector(".ailb-queue-fill");
    svg.appendChild(congestionGroup);

    // Step 4: Giant red X (XCircle) + Black Hole on Path 3
    var severedGroup = svgEl("g", { style: "opacity:0; transition: opacity 0.25s ease;" });
    var blackHole = svgEl("g", { transform: "translate(612, 264)" }, [
      svgEl("circle", { class: "ailb-blackhole-outer", cx: 0, cy: 0, r: 22 }),
      svgEl("circle", { cx: 0, cy: 0, r: 11, fill: "#000000" }),
      svgEl("text", { x: 0, y: 34, "text-anchor": "middle", style: "fill: var(--viz-red); font-size: 10px; font-weight: 700;", text: "Black Hole" })
    ]);
    var bigRedX = svgEl("g", { transform: "translate(574, 264)" }, [
      svgEl("circle", { cx: 0, cy: 0, r: 17, fill: "var(--viz-red)", stroke: "#FFFFFF", "stroke-width": 2 }),
      svgEl("path", { d: "M -7 -7 L 7 7 M 7 -7 L -7 7", stroke: "#FFFFFF", "stroke-width": 3, "stroke-linecap": "round" })
    ]);
    severedGroup.appendChild(blackHole);
    severedGroup.appendChild(bigRedX);
    svg.appendChild(severedGroup);

    // Step 4 Compare Phase Banner at top of stage
    var phasePill = svgEl("g", { style: "opacity:0; pointer-events:none;", transform: "translate(531, 400)" }, [
      svgEl("rect", { x: -158, y: -12, width: 316, height: 24, rx: 12, fill: "var(--panel-raised)", stroke: "var(--border)", "stroke-width": 1.5 }),
      svgEl("text", { x: 0, y: 4, "text-anchor": "middle", style: "fill: var(--text); font-size: 10.5px; font-weight: 700;", text: "Switch-Based Spraying (Tossing into Path 3)" })
    ]);
    var phasePillText = phasePill.querySelector("text");
    var phasePillRect = phasePill.querySelector("rect");
    svg.appendChild(phasePill);

    // Animated Packet Layer (up to 8 reusable numbered packets)
    var pktLayer = svgEl("g");
    var pkts = [];
    for (var p = 0; p < 8; p++) {
      var pg = svgEl("g", { class: "ailb-pkt is-spray", style: "opacity:0;" }, [
        svgEl("rect", { x: -14, y: -11, width: 28, height: 22, rx: 6 }),
        svgEl("text", { x: 0, y: 0, text: String(p + 1) })
      ]);
      pktLayer.appendChild(pg);
      pkts.push(pg);
    }
    svg.appendChild(pktLayer);

    var stage = htmlEl("div", { class: "ailb-stage" }, [svg]);

    // Bottom Control Panel
    var stepBadge = htmlEl("span", { class: "badge badge-gold", text: "1 / " + STEPS.length });
    var stepTitle = htmlEl("h3", { class: "ailb-step-title" });
    var stepDesc = htmlEl("p", { class: "ailb-step-desc" });
    var prevBtn = htmlEl("button", { type: "button", class: "btn", text: "← Previous" });
    var pauseBtn = htmlEl("button", { type: "button", class: "btn ailb-btn-pause", html: ICON_PAUSE + "<span>Pause</span>" });
    var replayBtn = htmlEl("button", { type: "button", class: "btn", text: "Replay" });
    var nextBtn = htmlEl("button", { type: "button", class: "btn ailb-btn-primary", text: "Next Step →" });

    var cmpBtn = htmlEl("button", { type: "button", class: "ailb-mode-btn", "data-mode": "compare", text: "Compare (Switch → Host)" });
    var swBtn = htmlEl("button", { type: "button", class: "ailb-mode-btn", "data-mode": "switch", text: "Switch-Based (Blind)" });
    var hostBtn = htmlEl("button", { type: "button", class: "ailb-mode-btn", "data-mode": "host", text: "Host-Based (ACK Timeout)" });
    var modeBar = htmlEl("div", { class: "ailb-mode-bar", hidden: "" }, [
      htmlEl("span", { class: "ailb-mode-label", text: "Link Failure View:" }),
      htmlEl("div", { class: "ailb-mode-toggle", role: "group", "aria-label": "Link failure comparison view" }, [cmpBtn, swBtn, hostBtn])
    ]);

    prevBtn.addEventListener("click", function () { if (currentStep > 1) goToStep(currentStep - 1); });
    pauseBtn.addEventListener("click", function () {
      if (!activeRunner) return;
      if (isPaused) resumeAnimation();
      else pauseAnimation();
    });
    replayBtn.addEventListener("click", function () { startAnimation(); });
    nextBtn.addEventListener("click", function () {
      if (currentStep < STEPS.length) goToStep(currentStep + 1);
      else goToStep(1);
    });
    cmpBtn.addEventListener("click", function () { setFailureMode("compare"); });
    swBtn.addEventListener("click", function () { setFailureMode("switch"); });
    hostBtn.addEventListener("click", function () { setFailureMode("host"); });

    var controls = htmlEl("div", { class: "ailb-controls" }, [
      htmlEl("div", { class: "ailb-copy" }, [
        htmlEl("div", { class: "ailb-step-title-row" }, [stepBadge, stepTitle]),
        stepDesc
      ]),
      htmlEl("div", { class: "ailb-btns" }, [prevBtn, pauseBtn, replayBtn, nextBtn]),
      modeBar
    ]);

    host.replaceChildren(head, stage, controls);

    function nowTs() {
      return typeof performance !== "undefined" && performance.now ? performance.now() : null;
    }

    function syncPauseBtn() {
      host.classList.toggle("is-paused", isPaused);
      pauseBtn.disabled = currentStep === 1 || reducedMotion;
      pauseBtn.classList.toggle("is-paused", isPaused);
      pauseBtn.setAttribute("aria-pressed", String(isPaused));
      pauseBtn.innerHTML = isPaused ? (ICON_PLAY + "<span>Resume</span>") : (ICON_PAUSE + "<span>Pause</span>");
    }

    function stopAnimation() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      activeRunner = null;
      isPaused = false;
      syncPauseBtn();
    }

    function tick(ts) {
      if (!activeRunner || isPaused) return;
      if (activeRunner.lastTs === null) activeRunner.lastTs = ts;
      var dt = Math.min(80, Math.max(0, ts - activeRunner.lastTs));
      activeRunner.lastTs = ts;
      activeRunner.elapsedMs = (activeRunner.elapsedMs + dt) % activeRunner.cycleMs;
      activeRunner.onFrame(activeRunner.elapsedMs);
      rafId = requestAnimationFrame(tick);
    }

    function startRunner(cycleMs, onFrame) {
      stopAnimation();
      activeRunner = { elapsedMs: 0, lastTs: nowTs(), cycleMs: cycleMs, onFrame: onFrame };
      onFrame(0);
      if (!reducedMotion) rafId = requestAnimationFrame(tick);
      syncPauseBtn();
    }

    function pauseAnimation() {
      if (!activeRunner || isPaused) return;
      isPaused = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      activeRunner.lastTs = null;
      syncPauseBtn();
    }

    function resumeAnimation() {
      if (!activeRunner || !isPaused) return;
      isPaused = false;
      activeRunner.lastTs = nowTs();
      syncPauseBtn();
      if (!reducedMotion) rafId = requestAnimationFrame(tick);
    }

    function resetVisuals() {
      hostABox.classList.remove("is-focus", "is-host-active");
      torBox.classList.remove("is-focus", "is-switch-confused");
      hostBBox.classList.remove("is-focus", "is-host-active");
      hostToTorLink.classList.remove("is-congested");
      elephantBlock.style.opacity = "0";
      hostSprayBox.style.opacity = "0";
      hostTimerBadge.style.opacity = "0";
      torQuestionTip.style.opacity = "0";
      oooBox.style.opacity = "0";
      congestionGroup.style.opacity = "0";
      severedGroup.style.opacity = "0";
      blackHole.style.opacity = "0";
      phasePill.style.opacity = "0";
      torModeLabel.textContent = "Ready";

      for (var i = 0; i < 4; i++) {
        leftBranchEls[i].setAttribute("class", "ailb-path");
        rightBranchEls[i].setAttribute("class", "ailb-path");
        spineNodeEls[i].setAttribute("class", "ailb-spine-node");
      }
      for (var p = 0; p < pkts.length; p++) {
        pkts[p].style.opacity = "0";
        pkts[p].setAttribute("transform", "translate(0,0)");
      }
    }

    function applyStepState() {
      resetVisuals();
      if (currentStep === 1) {
        hostABox.classList.add("is-focus");
        elephantBlock.style.opacity = "1";
        torModeLabel.textContent = "Gapless Flow";
        for (var i = 0; i < 4; i++) {
          leftBranchEls[i].classList.add("is-idle");
          rightBranchEls[i].classList.add("is-idle");
        }
      } else if (currentStep === 2) {
        torBox.classList.add("is-focus");
        congestionGroup.style.opacity = "1";
        torModeLabel.textContent = "Pinned → P2";
        for (var j = 0; j < 4; j++) {
          if (j === 1) {
            leftBranchEls[j].classList.add("is-congested");
            rightBranchEls[j].classList.add("is-congested");
            spineNodeEls[j].classList.add("is-congested");
          } else {
            leftBranchEls[j].classList.add("is-idle");
            rightBranchEls[j].classList.add("is-idle");
          }
        }
      } else if (currentStep === 3) {
        hostABox.classList.add("is-focus");
        torBox.classList.add("is-focus");
        hostBBox.classList.add("is-focus");
        hostSprayBox.style.opacity = "1";
        oooBox.style.opacity = "1";
        torModeLabel.textContent = "Spraying 1..4";
        for (var k = 0; k < 4; k++) {
          leftBranchEls[k].classList.add("is-spray");
          rightBranchEls[k].classList.add("is-spray");
          spineNodeEls[k].classList.add("is-spray");
        }
      } else if (currentStep === 4) {
        severedGroup.style.opacity = "1";
        phasePill.style.opacity = "1";
      }
    }

    function applyStep4SubVisuals(subMode) {
      // subMode: "switch" | "host"
      for (var i = 0; i < 4; i++) {
        leftBranchEls[i].setAttribute("class", "ailb-path");
        rightBranchEls[i].setAttribute("class", "ailb-path");
        spineNodeEls[i].setAttribute("class", "ailb-spine-node");
      }
      if (subMode === "switch") {
        torBox.classList.add("is-switch-confused");
        hostABox.classList.remove("is-host-active");
        hostBBox.classList.remove("is-host-active");
        torQuestionTip.style.opacity = "1";
        hostTimerBadge.style.opacity = "0";
        hostSprayBox.style.opacity = "0";
        blackHole.style.opacity = "1";
        torModeLabel.textContent = "Spray 1..4 (?)";
        phasePillText.textContent = "Switch-Based: Blindly tosses packets into severed Path 3";
        phasePillRect.setAttribute("stroke", "var(--viz-amber)");
        for (var j = 0; j < 4; j++) {
          if (j === 2) {
            leftBranchEls[j].classList.add("is-congested");
            rightBranchEls[j].classList.add("is-severed");
            spineNodeEls[j].classList.add("is-severed");
          } else {
            leftBranchEls[j].classList.add("is-spray");
            rightBranchEls[j].classList.add("is-spray");
            spineNodeEls[j].classList.add("is-spray");
          }
        }
      } else {
        torBox.classList.remove("is-switch-confused");
        hostABox.classList.add("is-host-active");
        hostBBox.classList.add("is-host-active");
        torQuestionTip.style.opacity = "0";
        hostTimerBadge.style.opacity = "1";
        hostSprayBox.style.opacity = "1";
        blackHole.style.opacity = "0";
        torModeLabel.textContent = "Paths 1, 2, 4";
        phasePillText.textContent = "Host-Based: Instant ACK timeout → bypasses Path 3";
        phasePillRect.setAttribute("stroke", "var(--viz-green)");
        for (var k = 0; k < 4; k++) {
          if (k === 2) {
            leftBranchEls[k].classList.add("is-severed");
            rightBranchEls[k].classList.add("is-severed");
            spineNodeEls[k].classList.add("is-severed");
          } else {
            leftBranchEls[k].classList.add("is-healthy");
            rightBranchEls[k].classList.add("is-healthy");
            spineNodeEls[k].classList.add("is-healthy");
          }
        }
      }
    }

    function startAnimation() {
      stopAnimation();
      applyStepState();

      if (currentStep === 1) return;

      var lengths = routePaths.map(function (rp) { return rp.getTotalLength(); });

      if (currentStep === 2) {
        // Continuous single-file Train down Path 2 (2800ms)
        var dur2 = 2800;
        if (reducedMotion) {
          for (var r2 = 0; r2 < 6; r2++) {
            var ptR2 = routePaths[1].getPointAtLength(lengths[1] * ((r2 + 0.5) / 6));
            pkts[r2].setAttribute("class", "ailb-pkt is-train");
            pkts[r2].querySelector("text").textContent = String(r2 + 1);
            pkts[r2].setAttribute("transform", "translate(" + ptR2.x + "," + ptR2.y + ")");
            pkts[r2].style.opacity = "1";
          }
          return;
        }
        startRunner(dur2, function (ms) {
          var base = ms / dur2;
          for (var m = 0; m < 6; m++) {
            var u = (base + m / 6) % 1;
            var pt = routePaths[1].getPointAtLength(u * lengths[1]);
            pkts[m].setAttribute("class", "ailb-pkt is-train");
            pkts[m].querySelector("text").textContent = String(m + 1);
            pkts[m].setAttribute("transform", "translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ")");
            pkts[m].style.opacity = "1";
          }
          var qW = 94 + Math.round(14 * (0.5 + 0.5 * Math.sin(base * Math.PI * 2)));
          queueFill.setAttribute("width", String(qW));
        });
      } else if (currentStep === 3) {
        // Sprinkler: 8 numbered packets sprayed simultaneously across Paths 0..3;
        // Path 3 (index 2) is slightly faster so packet 3 arrives before packet 2!
        var cycle3 = 3000;
        var speedMult = [0.95, 0.80, 1.15, 0.90]; // path 3 (idx 2) overtakes path 2 (idx 1)
        if (reducedMotion) {
          for (var r3 = 0; r3 < 8; r3++) {
            var pi = r3 % 4;
            var ptR3 = routePaths[pi].getPointAtLength(lengths[pi] * (r3 < 4 ? 0.38 : 0.72));
            pkts[r3].setAttribute("class", "ailb-pkt is-spray");
            pkts[r3].querySelector("text").textContent = String(r3 + 1);
            pkts[r3].setAttribute("transform", "translate(" + ptR3.x + "," + ptR3.y + ")");
            pkts[r3].style.opacity = "1";
          }
          return;
        }
        startRunner(cycle3, function (ms) {
          var base = ms / cycle3;
          for (var m = 0; m < 8; m++) {
            var pathIdx = m % 4;
            var waveOffset = m < 4 ? 0 : 0.5;
            var raw = (base + waveOffset) % 1;
            var prog = Math.min(1, raw * speedMult[pathIdx] + 0.05);
            var pt = routePaths[pathIdx].getPointAtLength(prog * lengths[pathIdx]);
            pkts[m].setAttribute("class", "ailb-pkt is-spray");
            pkts[m].querySelector("text").textContent = String(m + 1);
            pkts[m].setAttribute("transform", "translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ")");
            pkts[m].style.opacity = raw > 0.94 ? "0.25" : "1";
          }
        });
      } else if (currentStep === 4) {
        // Link failure on Path 3 (idx 2): Compare (Switch -> Host), Switch-Based, or Host-Based
        var renderSwitchFrame = function (uBase) {
          applyStep4SubVisuals("switch");
          for (var m = 0; m < 8; m++) {
            var pathIdx = m % 4;
            var waveOffset = m < 4 ? 0 : 0.5;
            var u = (uBase + waveOffset) % 1;
            if (pathIdx === 2) {
              // Packet hits severed Path 3 at ~0.64 and shrinks into black hole!
              var clamped = Math.min(0.67, u);
              var ptDrop = routePaths[2].getPointAtLength(clamped * lengths[2]);
              var scale = u > 0.56 ? Math.max(0.1, 1 - (u - 0.56) / 0.14) : 1;
              pkts[m].setAttribute("class", "ailb-pkt is-drop");
              pkts[m].querySelector("text").textContent = String(m + 1);
              pkts[m].setAttribute("transform", "translate(" + ptDrop.x.toFixed(1) + "," + ptDrop.y.toFixed(1) + ") scale(" + scale.toFixed(2) + ")");
              pkts[m].style.opacity = u > 0.70 ? "0" : "1";
            } else {
              var ptOk = routePaths[pathIdx].getPointAtLength(u * lengths[pathIdx]);
              pkts[m].setAttribute("class", "ailb-pkt is-spray");
              pkts[m].querySelector("text").textContent = String(m + 1);
              pkts[m].setAttribute("transform", "translate(" + ptOk.x.toFixed(1) + "," + ptOk.y.toFixed(1) + ")");
              pkts[m].style.opacity = "1";
            }
          }
        };

        var renderHostFrame = function (uBase) {
          applyStep4SubVisuals("host");
          var goodPaths = [0, 1, 3];
          for (var m = 0; m < 6; m++) {
            var pathIdx = goodPaths[m % 3];
            var waveOffset = m < 3 ? 0 : 0.5;
            var u = (uBase + waveOffset) % 1;
            var pt = routePaths[pathIdx].getPointAtLength(u * lengths[pathIdx]);
            pkts[m].setAttribute("class", "ailb-pkt is-healthy");
            pkts[m].querySelector("text").textContent = String(m + 1);
            pkts[m].setAttribute("transform", "translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ")");
            pkts[m].style.opacity = "1";
          }
          pkts[6].style.opacity = "0";
          pkts[7].style.opacity = "0";
        };

        if (reducedMotion) {
          if (failureMode === "switch") renderSwitchFrame(0.45);
          else renderHostFrame(0.45);
          return;
        }

        if (failureMode === "switch") {
          startRunner(2800, function (ms) { renderSwitchFrame(ms / 2800); });
        } else if (failureMode === "host") {
          startRunner(2800, function (ms) { renderHostFrame(ms / 2800); });
        } else {
          // Compare mode: 0..4.0s Switch-Based, 4.0..8.0s Host-Based
          startRunner(8000, function (ms) {
            if (ms < 4000) renderSwitchFrame(ms / 2800);
            else renderHostFrame((ms - 4000) / 2800);
          });
        }
      }
    }

    function renderUI() {
      var info = STEPS[currentStep - 1];
      stepBadge.textContent = currentStep + " / " + STEPS.length;
      stepTitle.textContent = info.title;
      stepDesc.textContent = info.text;

      stepPills.forEach(function (btn, idx) {
        var n = idx + 1;
        btn.classList.toggle("is-active", n === currentStep);
        btn.classList.toggle("is-done", n < currentStep);
        btn.setAttribute("aria-selected", String(n === currentStep));
      });

      modeBar.hidden = currentStep !== 4;
      [cmpBtn, swBtn, hostBtn].forEach(function (b) {
        var active = b.getAttribute("data-mode") === failureMode;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });

      prevBtn.disabled = currentStep === 1;
      replayBtn.hidden = currentStep === 1;
      nextBtn.textContent = currentStep < STEPS.length ? "Next Step →" : "Restart ↺";
      syncPauseBtn();
    }

    function setFailureMode(mode) {
      if (mode !== "compare" && mode !== "switch" && mode !== "host") return;
      failureMode = mode;
      renderUI();
      if (currentStep === 4) startAnimation();
    }

    function goToStep(n) {
      currentStep = Math.min(STEPS.length, Math.max(1, n));
      renderUI();
      startAnimation();
    }

    goToStep(1);

    return {
      goToStep: goToStep,
      setFailureMode: setFailureMode,
      pause: pauseAnimation,
      resume: resumeAnimation,
      getStep: function () { return currentStep; },
      destroy: stopAnimation
    };
  }

  window.AILoadBalancingVisualizer = { mount: mount };

  function initAll() {
    var nodes = document.querySelectorAll("[data-ai-lb-viz]");
    Array.prototype.forEach.call(nodes, function (node) { mount(node); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initAll);
  else initAll();
})();
