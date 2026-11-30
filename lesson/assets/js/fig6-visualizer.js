/* Interactive 5-step visualizer for Figure 6: CONGA system diagram.
   Classic IIFE script (works over HTTP and file:// without a bundler).
   Exposes window.CongaFigure6Visualizer = { mount } and auto-mounts [data-conga-fig6]. */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";

  var STEPS = [
    {
      step: 1,
      title: "Step 1: The Hardware Tables",
      text: "The source leaf maintains Flowlet and Congestion tables. The destination leaf maintains a Congestion-From-Leaf table."
    },
    {
      step: 2,
      title: "Step 2: Forward Path Packet & DRE Marking",
      text: "A data packet travels from Leaf A to Leaf B. Its header has an LBTag and a CE (Congestion Experienced) field. The Spine updates the CE field based on its DRE."
    },
    {
      step: 3,
      title: "Step 3: Reverse Path & Piggybacking",
      text: "When Leaf B sends traffic back to Leaf A, it piggybacks the congestion information."
    },
    {
      step: 4,
      title: "Step 4: Min-Max LB Decision (§3.5)",
      text: "Leaf A chooses the uplink by calculating the Min-Max of local and remote congestion."
    },
    {
      step: 5,
      title: "Step 5: Parameter Selection — The Flowlet Gap (§3.6)",
      text: "The Flowlet Inactivity Gap (T_fl) is critical. If the gap is too large, CONGA degrades to ECMP."
    }
  ];

  // Uplink x-coordinates inside Leaf A (viewBox 0 0 960 470)
  // Uplink 1 = Path 1 (max(Local:2, Remote:5) = 5), Uplink 3 = Path 2 (max(Local:1, Remote:3) = 3)
  var UPLINK_X = [178, 224, 270, 316];
  var LOCAL_DRES = [4, 2, 2, 1];
  var INITIAL_TO_LEAF = [5, 5, 1, 3]; // Uplink 2 starts stale (1) and updates to 4 in Step 3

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
        else node.setAttribute(k, String(attrs[k]));
      });
    }
    (children || []).forEach(function (c) {
      if (c) node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }

  function makeDreGauge(id, cx, cy, initialVal, labelText) {
    var g = svgEl("g", { class: "fig6-dre", id: id, transform: "translate(" + cx + "," + cy + ")" });
    g.appendChild(svgEl("rect", { class: "fig6-dre-body", x: -16, y: -15, width: 32, height: 30, rx: 6 }));
    g.appendChild(svgEl("path", { class: "fig6-dre-arc", d: "M -9 1 A 9 9 0 0 1 9 1" }));
    var angle = -65 + (initialVal / 7) * 130;
    g.appendChild(svgEl("line", {
      class: "fig6-dre-needle",
      x1: 0, y1: 1, x2: 0, y2: -8,
      transform: "rotate(" + angle.toFixed(1) + " 0 1)"
    }));
    g.appendChild(svgEl("text", { class: "fig6-dre-val", x: 0, y: 12, text: labelText != null ? labelText : String(initialVal) }));
    return g;
  }

  function setDreGauge(g, val, cls) {
    if (!g) return;
    var needle = g.querySelector(".fig6-dre-needle");
    var txt = g.querySelector(".fig6-dre-val");
    var angle = -65 + (Math.min(7, Math.max(0, val)) / 7) * 130;
    if (needle) needle.setAttribute("transform", "rotate(" + angle.toFixed(1) + " 0 1)");
    if (txt) txt.textContent = String(val);
    g.classList.remove("is-flashing", "is-checked", "is-best");
    if (cls) g.classList.add(cls);
  }

  function mount(host) {
    if (!host) return null;

    var currentStep = 1;
    var tflMode = "optimal"; // "optimal" (500us) | "bad" (10ms)
    var isPaused = false;
    var rafId = null;
    var activeRunner = null; // { elapsedMs, lastTs, cycleMs, onFrame }
    var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Build header
    var stepPills = STEPS.map(function (s) {
      var b = htmlEl("button", {
        type: "button",
        class: "fig6-step-pill",
        "data-step": s.step,
        text: "Step " + s.step
      });
      b.addEventListener("click", function () { goToStep(s.step); });
      return b;
    });

    var head = htmlEl("div", { class: "fig6-head" }, [
      htmlEl("div", { class: "fig6-head-title" }, [
        htmlEl("span", { class: "badge badge-violet", text: "Figure 6" }),
        htmlEl("h2", { text: "CONGA System Diagram — Interactive Walkthrough" })
      ]),
      htmlEl("div", { class: "fig6-steps", role: "tablist", "aria-label": "Figure 6 walkthrough steps" }, stepPills)
    ]);

    // Build SVG Diagram
    var svg = svgEl("svg", {
      class: "fig6-svg",
      viewBox: "0 0 960 470",
      role: "img",
      "aria-label": "CONGA system diagram showing Leaf A, Spine Cloud, and Leaf B"
    });

    var defs = svgEl("defs", null, [
      svgEl("marker", { id: "fig6-arr-muted", viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" }, [
        svgEl("path", { d: "M 0 1 L 9 5 L 0 9 z", fill: "var(--muted)" })
      ]),
      svgEl("marker", { id: "fig6-arr-green", viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" }, [
        svgEl("path", { d: "M 0 1 L 9 5 L 0 9 z", fill: "var(--viz-green)" })
      ])
    ]);
    svg.appendChild(defs);

    // 1. Spine Cloud (top)
    var spineCloudPath = "M 235 128 C 195 128 175 102 195 75 C 202 44 250 28 292 44 C 325 16 392 16 425 40 C 468 18 545 18 585 44 C 632 28 692 42 706 74 C 734 84 734 128 694 128 Z";
    svg.appendChild(svgEl("path", { class: "fig6-cloud", d: spineCloudPath }));
    svg.appendChild(svgEl("text", { class: "fig6-node-title", x: 455, y: 45, "text-anchor": "middle", text: "Spine Cloud" }));

    // Spine switch router icon
    svg.appendChild(svgEl("g", { transform: "translate(362, 82)" }, [
      svgEl("ellipse", { cx: 0, cy: 0, rx: 34, ry: 15, fill: "var(--viz-blue-fill)", stroke: "var(--viz-blue)", "stroke-width": 2 }),
      svgEl("path", { d: "M -16 -3 L 16 3 M -16 3 L 16 -3", stroke: "var(--text)", "stroke-width": 2, "stroke-linecap": "round" })
    ]));

    // Spine per-link DRE gauges
    svg.appendChild(svgEl("text", { class: "fig6-label", x: 455, y: 65, "text-anchor": "middle", text: "Per-link DREs in Spine" }));
    var spineDreMain = makeDreGauge("fig6-spine-dre-main", 455, 92, 1, "1");
    var spineDreAux = makeDreGauge("fig6-spine-dre-aux", 506, 92, 2, "2");
    svg.appendChild(spineDreMain);
    svg.appendChild(spineDreAux);

    // Static uplink lines connecting Leaf A (y=248) -> Spine Cloud (y=128)
    var uplinkEls = [];
    var spineUplinkTargets = [260, 295, 348, 385];
    for (var u = 0; u < 4; u++) {
      var ln = svgEl("path", {
        class: "fig6-link",
        d: "M " + UPLINK_X[u] + " 248 L " + spineUplinkTargets[u] + " 128"
      });
      svg.appendChild(ln);
      uplinkEls.push(ln);
      svg.appendChild(svgEl("text", {
        class: "fig6-label fig6-mono",
        x: UPLINK_X[u] - 11,
        y: 228,
        text: String(u)
      }));
    }

    // Downlinks Spine -> Leaf B
    var downlinkA = svgEl("path", { class: "fig6-link", d: "M 555 128 L 705 248" });
    var downlinkB = svgEl("path", { class: "fig6-link", d: "M 615 128 L 745 248" });
    svg.appendChild(downlinkA);
    svg.appendChild(downlinkB);

    // Path badges (shown in Steps 4-5 to distinguish Path 1 vs Path 2)
    var path1Badge = svgEl("g", { class: "fig6-path-tag is-p1", style: "opacity:0;", transform: "translate(254, 152)" }, [
      svgEl("rect", { x: -26, y: -10, width: 52, height: 18, rx: 9 }),
      svgEl("text", { x: 0, y: 2.5, text: "Path 1" })
    ]);
    var path2Badge = svgEl("g", { class: "fig6-path-tag is-p2", style: "opacity:0;", transform: "translate(372, 188)" }, [
      svgEl("rect", { x: -26, y: -10, width: 52, height: 18, rx: 9 }),
      svgEl("text", { x: 0, y: 2.5, text: "Path 2" })
    ]);
    svg.appendChild(path1Badge);
    svg.appendChild(path2Badge);

    // Animation guide paths
    var fwdPath = svgEl("path", {
      class: "fig6-link",
      style: "opacity:0.22; stroke-dasharray:6 5;",
      d: "M 270 248 C 278 180 315 125 362 92 C 425 56 540 56 610 102 C 655 132 685 186 705 248"
    });
    var revPath = svgEl("path", {
      class: "fig6-link",
      style: "opacity:0.22; stroke-dasharray:6 5;",
      d: "M 745 248 C 725 182 670 120 570 96 C 485 76 410 92 348 135 C 310 162 288 200 270 248"
    });
    // Path 1 (Uplink 1 -> Spine -> Leaf B) and Path 2 (Uplink 3 -> Spine -> Leaf B)
    var path1RoutePath = svgEl("path", {
      class: "fig6-link",
      style: "opacity:0;",
      d: "M 224 248 C 254 180 292 128 362 84 C 440 42 565 56 635 106 C 676 138 698 188 712 248"
    });
    var flowletRoutePath = svgEl("path", {
      class: "fig6-link",
      style: "opacity:0;",
      d: "M 316 248 C 334 185 352 135 385 100 C 445 55 565 62 630 112 C 668 142 690 190 705 248"
    });
    svg.appendChild(fwdPath);
    svg.appendChild(revPath);
    svg.appendChild(path1RoutePath);
    svg.appendChild(flowletRoutePath);

    // 2. Leaf A (Sender) Box (bottom left)
    var leafABox = svgEl("rect", { class: "fig6-leaf-box", x: 34, y: 248, width: 416, height: 196, rx: 12 });
    svg.appendChild(leafABox);
    svg.appendChild(svgEl("text", { class: "fig6-node-title", x: 46, y: 270, text: "Leaf A" }));
    svg.appendChild(svgEl("text", { class: "fig6-node-sub", x: 46, y: 286, text: "(Sender)" }));
    svg.appendChild(svgEl("text", { class: "fig6-label", x: 350, y: 268, text: "Per-uplink DREs" }));

    // Per-uplink DRE gauges inside Leaf A
    var leafADreEls = [];
    for (var d = 0; d < 4; d++) {
      var dg = makeDreGauge("fig6-leafa-dre-" + d, UPLINK_X[d], 266, LOCAL_DRES[d]);
      svg.appendChild(dg);
      leafADreEls.push(dg);
    }

    // Congestion-To-Leaf Table (Leaf A, bottom left of box)
    var toLeafGroup = svgEl("g", { class: "fig6-table-wrap", transform: "translate(52, 314)" });
    toLeafGroup.appendChild(svgEl("text", { class: "fig6-label", x: 74, y: -5, "text-anchor": "middle", text: "Uplink (0..3)" }));
    toLeafGroup.appendChild(svgEl("text", { class: "fig6-label", x: -4, y: 38, "text-anchor": "middle", transform: "rotate(-90 -4 38)", text: "Dest Leaf" }));
    toLeafGroup.appendChild(svgEl("rect", { class: "fig6-table-frame", x: 6, y: 2, width: 136, height: 74, rx: 6 }));

    var toLeafCells = [];
    var colW = 28;
    for (var c = 0; c < 4; c++) {
      toLeafGroup.appendChild(svgEl("text", { class: "fig6-label fig6-mono", x: 42 + c * colW, y: 15, "text-anchor": "middle", text: String(c) }));
    }
    toLeafGroup.appendChild(svgEl("text", { class: "fig6-label-strong fig6-mono", x: 18, y: 36, "text-anchor": "middle", text: "B" }));
    toLeafGroup.appendChild(svgEl("text", { class: "fig6-label fig6-mono", x: 18, y: 61, "text-anchor": "middle", text: "C" }));
    var rowC = [1, 2, 4, 3];
    for (var c2 = 0; c2 < 4; c2++) {
      var cxCell = 28 + c2 * colW;
      var rB = svgEl("rect", { class: "fig6-cell", x: cxCell, y: 22, width: 26, height: 22, rx: 3 });
      var tB = svgEl("text", { class: "fig6-cell-text", x: cxCell + 13, y: 33, text: String(INITIAL_TO_LEAF[c2]) });
      toLeafGroup.appendChild(rB);
      toLeafGroup.appendChild(tB);
      toLeafCells.push({ rect: rB, text: tB });

      var rC = svgEl("rect", { class: "fig6-cell", x: cxCell, y: 48, width: 26, height: 20, rx: 3 });
      var tC = svgEl("text", { class: "fig6-cell-text", x: cxCell + 13, y: 58, text: String(rowC[c2]) });
      toLeafGroup.appendChild(rC);
      toLeafGroup.appendChild(tC);
    }
    toLeafGroup.appendChild(svgEl("text", { class: "fig6-label-strong", x: 74, y: 94, "text-anchor": "middle", text: "Congestion-To-Leaf Table" }));
    svg.appendChild(toLeafGroup);

    // Diamond-shaped LB Decision block
    var diamondGroup = svgEl("g", { class: "fig6-diamond", transform: "translate(262, 355)" }, [
      svgEl("polygon", { class: "fig6-diamond-shape", points: "0,-32 42,0 0,32 -42,0" }),
      svgEl("text", { class: "fig6-diamond-text", x: 0, y: -3, text: "LB" }),
      svgEl("text", { class: "fig6-diamond-text", x: 0, y: 11, text: "Decision" })
    ]);
    svg.appendChild(diamondGroup);

    // Dashed connectors between LB Decision, tables & uplinks
    svg.appendChild(svgEl("path", { class: "fig6-link-dashed", d: "M 192 355 L 218 355", "marker-start": "url(#fig6-arr-muted)", "marker-end": "url(#fig6-arr-muted)" }));
    svg.appendChild(svgEl("path", { class: "fig6-link-dashed", d: "M 306 355 L 344 355", "marker-start": "url(#fig6-arr-muted)", "marker-end": "url(#fig6-arr-muted)" }));
    var decisionArrows = [];
    for (var a = 0; a < 4; a++) {
      var da = svgEl("path", {
        class: "fig6-link-dashed",
        d: "M 262 321 L " + UPLINK_X[a] + " 285",
        "marker-end": "url(#fig6-arr-muted)"
      });
      svg.appendChild(da);
      decisionArrows.push(da);
    }

    // Flowlet Table inside Leaf A (right side of box)
    var flowletGroup = svgEl("g", { class: "fig6-table-wrap", transform: "translate(348, 304)" });
    flowletGroup.appendChild(svgEl("rect", { class: "fig6-table-frame", x: 0, y: 0, width: 84, height: 96, rx: 6 }));
    flowletGroup.appendChild(svgEl("text", { class: "fig6-label", x: 42, y: 14, "text-anchor": "middle", text: "Flow → Up" }));
    var flowletRows = [];
    var initFlowlets = ["F1 → U0", "F3 → U2", "F5 → U1", "New → ?"];
    for (var fr = 0; fr < 4; fr++) {
      var frRect = svgEl("rect", { class: "fig6-cell", x: 6, y: 21 + fr * 17, width: 72, height: 14, rx: 3 });
      var frText = svgEl("text", { class: "fig6-cell-text", style: "font-size:10px", x: 42, y: 28 + fr * 17, text: initFlowlets[fr] });
      flowletGroup.appendChild(frRect);
      flowletGroup.appendChild(frText);
      flowletRows.push({ rect: frRect, text: frText });
    }
    flowletGroup.appendChild(svgEl("text", { class: "fig6-label-strong", x: 42, y: 112, "text-anchor": "middle", text: "Flowlet" }));
    flowletGroup.appendChild(svgEl("text", { class: "fig6-label-strong", x: 42, y: 125, "text-anchor": "middle", text: "Table" }));
    svg.appendChild(flowletGroup);

    // Incoming data stream into Leaf A (Steps 4-5)
    var streamGroup = svgEl("g", { style: "opacity:0; transition: opacity 0.25s ease;" });
    streamGroup.appendChild(svgEl("path", {
      d: "M 4 388 L 32 388",
      stroke: "var(--viz-green)",
      "stroke-width": 4,
      "stroke-linecap": "round",
      "marker-end": "url(#fig6-arr-green)"
    }));
    streamGroup.appendChild(svgEl("text", {
      class: "fig6-label-strong",
      style: "fill: var(--viz-green); font-size: 10.5px;",
      x: 10, y: 376,
      text: "Flowlet"
    }));
    svg.appendChild(streamGroup);

    // Step 4: Calculation Bubble above Leaf A
    var calcBubble = svgEl("g", {
      class: "fig6-calc-bubble",
      style: "opacity:0; pointer-events:none; transition: opacity 0.25s ease;",
      transform: "translate(14, 134)"
    }, [
      svgEl("rect", { class: "fig6-calc-card", x: 0, y: 0, width: 256, height: 102, rx: 10 }),
      svgEl("path", { d: "M 188 102 L 200 114 L 210 102", fill: "var(--panel-raised)", stroke: "var(--violet-soft)", "stroke-width": 2 }),
      svgEl("text", { class: "fig6-calc-head", x: 12, y: 19, text: "Min-Max Calculation (Leaf A)" }),
      svgEl("text", { class: "fig6-calc-line", x: 12, y: 40, text: "Path 1: max(Local:2, Remote:5) = 5" }),
      svgEl("text", { class: "fig6-calc-line-win", x: 12, y: 60, text: "Path 2: max(Local:1, Remote:3) = 3" }),
      // Pulsing green checkmark next to Path 2 + Winner text
      svgEl("g", { class: "fig6-winner-check", transform: "translate(23, 83)" }, [
        svgEl("circle", { cx: 0, cy: 0, r: 9, fill: "var(--viz-green)" }),
        svgEl("path", { d: "M -4 0 L -1 3 L 4.5 -3", fill: "none", stroke: "#FFFFFF", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" })
      ]),
      svgEl("text", { class: "fig6-calc-line-win", x: 38, y: 87, text: "Winner: Min(5, 3) = 3" })
    ]);
    svg.appendChild(calcBubble);

    // 3. Leaf B (Receiver) Box (bottom right)
    var leafBBox = svgEl("rect", { class: "fig6-leaf-box", x: 618, y: 248, width: 306, height: 196, rx: 12 });
    svg.appendChild(leafBBox);
    svg.appendChild(svgEl("text", { class: "fig6-node-title", x: 908, y: 272, "text-anchor": "end", text: "Leaf B" }));
    svg.appendChild(svgEl("text", { class: "fig6-node-sub", x: 908, y: 288, "text-anchor": "end", text: "(Receiver)" }));

    // Congestion-From-Leaf Table (Leaf B)
    var fromLeafGroup = svgEl("g", { class: "fig6-table-wrap", transform: "translate(684, 306)" });
    fromLeafGroup.appendChild(svgEl("text", { class: "fig6-label-strong", x: 96, y: -12, "text-anchor": "middle", text: "LBTag (0..3)" }));
    fromLeafGroup.appendChild(svgEl("text", { class: "fig6-label", x: -10, y: 48, "text-anchor": "middle", transform: "rotate(-90 -10 48)", text: "Dest / Src Leaf" }));
    fromLeafGroup.appendChild(svgEl("rect", { class: "fig6-table-frame", x: 4, y: 0, width: 178, height: 92, rx: 6 }));

    var lbTagCols = ["0", "1", "2", "3"];
    for (var lc = 0; lc < 4; lc++) {
      fromLeafGroup.appendChild(svgEl("text", { class: "fig6-label fig6-mono", x: 56 + lc * 34, y: 15, "text-anchor": "middle", text: lbTagCols[lc] }));
    }
    fromLeafGroup.appendChild(svgEl("text", { class: "fig6-label-strong fig6-mono", x: 22, y: 40, "text-anchor": "middle", text: "A" }));
    fromLeafGroup.appendChild(svgEl("text", { class: "fig6-label fig6-mono", x: 22, y: 70, "text-anchor": "middle", text: "C" }));

    var fromLeafInitA = [2, 5, 0, 1];
    var fromLeafInitC = [1, 3, 2, 2];
    var fromLeafCells = [];
    for (var lc2 = 0; lc2 < 4; lc2++) {
      var lx = 41 + lc2 * 34;
      var lrA = svgEl("rect", { class: "fig6-cell", x: lx, y: 25, width: 30, height: 24, rx: 3 });
      var ltA = svgEl("text", { class: "fig6-cell-text", x: lx + 15, y: 37, text: String(fromLeafInitA[lc2]) });
      fromLeafGroup.appendChild(lrA);
      fromLeafGroup.appendChild(ltA);
      fromLeafCells.push({ rect: lrA, text: ltA });

      var lrC = svgEl("rect", { class: "fig6-cell", x: lx, y: 55, width: 30, height: 24, rx: 3 });
      var ltC = svgEl("text", { class: "fig6-cell-text", x: lx + 15, y: 67, text: String(fromLeafInitC[lc2]) });
      fromLeafGroup.appendChild(lrC);
      fromLeafGroup.appendChild(ltC);
    }
    fromLeafGroup.appendChild(svgEl("text", { class: "fig6-label-strong", x: 93, y: 112, "text-anchor": "middle", text: "Congestion-From-Leaf Table" }));
    svg.appendChild(fromLeafGroup);

    // 4. Single Moving Packet Overlay (Steps 2, 3, 4)
    var pktGroup = svgEl("g", { class: "fig6-pkt", style: "opacity:0;" });
    var pktRect = svgEl("rect", { class: "fig6-pkt-box-blue", x: -94, y: -23, width: 188, height: 46, rx: 8 });
    var pktLine1 = svgEl("text", { class: "fig6-pkt-title", x: 0, y: -6, text: "Forward Path Pkt" });
    var pktLine2 = svgEl("text", { class: "fig6-pkt-meta", x: 0, y: 12, text: "LBTag=2, CE=0" });
    pktGroup.appendChild(pktRect);
    pktGroup.appendChild(pktLine1);
    pktGroup.appendChild(pktLine2);
    svg.appendChild(pktGroup);

    // 5. Step 5 Layer: Multi-packet flowlet bursts / continuous train + Congestion warning
    var burstLayer = svgEl("g", { class: "fig6-burst-layer", style: "opacity:0; pointer-events:none;" });
    var burstPkts = [];
    for (var bp = 0; bp < 6; bp++) {
      var bg = svgEl("g", { class: "fig6-burst-pkt is-f1", style: "opacity:0;" }, [
        svgEl("rect", { x: -16, y: -10, width: 32, height: 20, rx: 5 }),
        svgEl("text", { x: 0, y: 0, text: "P" + (bp + 1) })
      ]);
      burstLayer.appendChild(bg);
      burstPkts.push(bg);
    }

    var gapTag = svgEl("g", { class: "fig6-gap-tag", style: "opacity:0;", transform: "translate(470, 178)" }, [
      svgEl("rect", { x: -92, y: -13, width: 184, height: 26, rx: 13 }),
      svgEl("text", { x: 0, y: 4, text: "Gap > 500µs → New Flowlet" })
    ]);
    burstLayer.appendChild(gapTag);

    var congestionGroup = svgEl("g", { style: "opacity:0;", transform: "translate(476, 168)" });
    congestionGroup.appendChild(svgEl("text", { class: "fig6-label-strong", style: "fill: var(--viz-red);", x: 0, y: -6, "text-anchor": "middle", text: "Path 2 Queue" }));
    congestionGroup.appendChild(svgEl("rect", { class: "fig6-queue-frame", x: -56, y: 2, width: 112, height: 14, rx: 4 }));
    var queueFill = svgEl("rect", { class: "fig6-queue-fill", x: -54, y: 4, width: 108, height: 10, rx: 3 });
    congestionGroup.appendChild(queueFill);
    var warnBadge = svgEl("g", { class: "fig6-warn-badge", transform: "translate(0, 36)" }, [
      svgEl("rect", { x: -78, y: -13, width: 156, height: 26, rx: 13 }),
      svgEl("path", { d: "M -62 6 L -55 -6 L -48 6 Z", fill: "#FFFFFF" }),
      svgEl("text", { x: -55, y: 4.5, "text-anchor": "middle", style: "fill: var(--viz-red); font-size:9px; font-weight:800;", text: "!" }),
      svgEl("text", { x: 10, y: 4, "text-anchor": "middle", text: "Drop / Congestion" })
    ]);
    congestionGroup.appendChild(warnBadge);
    burstLayer.appendChild(congestionGroup);
    svg.appendChild(burstLayer);

    var stage = htmlEl("div", { class: "fig6-stage" }, [svg]);

    // Build Control Panel
    var stepBadge = htmlEl("span", { class: "badge badge-gold", text: "1 / " + STEPS.length });
    var stepTitle = htmlEl("h3", { class: "fig6-step-title" });
    var stepDesc = htmlEl("p", { class: "fig6-step-desc" });
    var prevBtn = htmlEl("button", { type: "button", class: "btn", text: "← Previous" });
    var pauseBtn = htmlEl("button", { type: "button", class: "btn fig6-btn-pause", text: "⏸ Pause" });
    var replayBtn = htmlEl("button", { type: "button", class: "btn", text: "Replay" });
    var nextBtn = htmlEl("button", { type: "button", class: "btn fig6-btn-primary", text: "Next Step →" });

    // Step 5 T_fl toggle bar
    var optBtn = htmlEl("button", { type: "button", class: "fig6-tfl-btn is-optimal", "data-tfl": "optimal", text: "Optimal T_fl (500µs)" });
    var badBtn = htmlEl("button", { type: "button", class: "fig6-tfl-btn is-bad", "data-tfl": "bad", text: "Bad T_fl (10ms)" });
    var tflBar = htmlEl("div", { class: "fig6-tfl-bar", hidden: "" }, [
      htmlEl("span", { class: "fig6-tfl-label", text: "Flowlet Inactivity Gap (T_fl):" }),
      htmlEl("div", { class: "fig6-tfl-toggle", role: "group", "aria-label": "Flowlet inactivity gap setting" }, [optBtn, badBtn])
    ]);

    prevBtn.addEventListener("click", function () {
      if (currentStep > 1) goToStep(currentStep - 1);
    });
    pauseBtn.addEventListener("click", function () {
      if (!activeRunner) return;
      if (isPaused) resumeAnimation();
      else pauseAnimation();
    });
    replayBtn.addEventListener("click", function () {
      startAnimation();
    });
    nextBtn.addEventListener("click", function () {
      if (currentStep < STEPS.length) goToStep(currentStep + 1);
      else goToStep(1);
    });
    optBtn.addEventListener("click", function () { setTflMode("optimal"); });
    badBtn.addEventListener("click", function () { setTflMode("bad"); });

    var controls = htmlEl("div", { class: "fig6-controls" }, [
      htmlEl("div", { class: "fig6-copy" }, [
        htmlEl("div", { class: "fig6-step-title-row" }, [stepBadge, stepTitle]),
        stepDesc
      ]),
      htmlEl("div", { class: "fig6-btns" }, [prevBtn, pauseBtn, replayBtn, nextBtn]),
      tflBar
    ]);

    host.replaceChildren(head, stage, controls);

    function syncPauseBtn() {
      host.classList.toggle("is-paused", isPaused);
      pauseBtn.disabled = currentStep === 1 || reducedMotion;
      pauseBtn.classList.toggle("is-paused", isPaused);
      pauseBtn.setAttribute("aria-pressed", String(isPaused));
      pauseBtn.textContent = isPaused ? "▶ Resume" : "⏸ Pause";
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

    function nowTs() {
      return typeof performance !== "undefined" && performance.now ? performance.now() : null;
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

    function resetDiagramVisuals() {
      leafABox.classList.remove("is-focus");
      leafBBox.classList.remove("is-focus");
      toLeafGroup.classList.remove("is-highlight", "is-highlight-gold");
      flowletGroup.classList.remove("is-highlight", "is-highlight-gold");
      fromLeafGroup.classList.remove("is-highlight", "is-highlight-gold");
      diamondGroup.classList.remove("is-highlight");
      streamGroup.style.opacity = "0";
      calcBubble.style.opacity = "0";
      path1Badge.style.opacity = "0";
      path2Badge.style.opacity = "0";
      path1Badge.classList.remove("is-congested");
      path2Badge.classList.remove("is-congested");
      pktGroup.style.opacity = "0";
      burstLayer.style.opacity = "0";
      gapTag.style.opacity = "0";
      congestionGroup.style.opacity = "0";
      for (var bp = 0; bp < burstPkts.length; bp++) burstPkts[bp].style.opacity = "0";

      setDreGauge(spineDreMain, 1, null);
      setDreGauge(spineDreAux, 2, null);
      for (var i = 0; i < 4; i++) {
        uplinkEls[i].classList.remove("is-active-blue", "is-active-red", "is-chosen-uplink", "is-congested");
        setDreGauge(leafADreEls[i], LOCAL_DRES[i], null);
        decisionArrows[i].setAttribute("marker-end", "url(#fig6-arr-muted)");
        decisionArrows[i].style.stroke = "";
        decisionArrows[i].style.strokeWidth = "";
        decisionArrows[i].style.opacity = "";
      }
      downlinkA.classList.remove("is-active-blue", "is-active-red", "is-chosen-uplink", "is-congested");
      downlinkB.classList.remove("is-active-blue", "is-active-red");

      // Persistent causal table state across steps
      var leafBCell2Val = currentStep >= 3 ? "4" : "0";
      for (var b = 0; b < 4; b++) {
        fromLeafCells[b].rect.classList.remove("is-updated", "is-chosen");
        fromLeafCells[b].text.classList.remove("is-updated", "is-chosen");
      }
      fromLeafCells[2].text.textContent = leafBCell2Val;

      var leafACell2Val = currentStep >= 4 ? "4" : "1";
      for (var a = 0; a < 4; a++) {
        toLeafCells[a].rect.classList.remove("is-updated", "is-chosen");
        toLeafCells[a].text.classList.remove("is-updated", "is-chosen");
      }
      toLeafCells[2].text.textContent = leafACell2Val;

      flowletRows[3].rect.classList.remove("is-chosen");
      flowletRows[3].text.classList.remove("is-chosen");
      flowletRows[3].text.textContent = "New → ?";
    }

    function applyStaticStepState() {
      resetDiagramVisuals();
      if (currentStep === 1) {
        leafABox.classList.add("is-focus");
        leafBBox.classList.add("is-focus");
        toLeafGroup.classList.add("is-highlight");
        flowletGroup.classList.add("is-highlight");
        fromLeafGroup.classList.add("is-highlight");
      } else if (currentStep === 2) {
        uplinkEls[2].classList.add("is-active-blue");
        downlinkA.classList.add("is-active-blue");
      } else if (currentStep === 3) {
        downlinkB.classList.add("is-active-red");
        uplinkEls[2].classList.add("is-active-red");
        fromLeafCells[2].rect.classList.add("is-updated");
        fromLeafCells[2].text.classList.add("is-updated");
      } else if (currentStep === 4) {
        streamGroup.style.opacity = "1";
        calcBubble.style.opacity = "1";
        path1Badge.style.opacity = "1";
        path2Badge.style.opacity = "1";
        diamondGroup.classList.add("is-highlight");
        flowletGroup.classList.add("is-highlight");
        toLeafGroup.classList.add("is-highlight-gold");
        for (var i = 0; i < 4; i++) {
          setDreGauge(leafADreEls[i], LOCAL_DRES[i], i === 3 ? "is-best" : "is-checked");
        }
        toLeafCells[3].rect.classList.add("is-chosen");
        toLeafCells[3].text.classList.add("is-chosen");
        flowletRows[3].rect.classList.add("is-chosen");
        flowletRows[3].text.classList.add("is-chosen");
        flowletRows[3].text.textContent = "New → U3";
        uplinkEls[3].classList.add("is-chosen-uplink");
        downlinkA.classList.add("is-chosen-uplink");
        decisionArrows[3].setAttribute("marker-end", "url(#fig6-arr-green)");
        decisionArrows[3].style.stroke = "var(--viz-green)";
        decisionArrows[3].style.strokeWidth = "2.5";
        decisionArrows[3].style.opacity = "1";
      } else if (currentStep === 5) {
        streamGroup.style.opacity = "1";
        path1Badge.style.opacity = "1";
        path2Badge.style.opacity = "1";
        burstLayer.style.opacity = "1";
        diamondGroup.classList.add("is-highlight");
        flowletGroup.classList.add("is-highlight");
      }
    }

    function easeInOut(p) {
      var quad = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      return 0.65 * p + 0.35 * quad;
    }

    function startAnimation() {
      stopAnimation();
      applyStaticStepState();

      if (currentStep === 1) return;

      if (currentStep === 2) {
        var dur2 = 3000;
        var len2 = fwdPath.getTotalLength();
        pktRect.setAttribute("class", "fig6-pkt-box-blue");
        pktRect.setAttribute("width", "196");
        pktRect.setAttribute("x", "-98");
        pktLine1.textContent = "Forward Path Pkt";
        pktGroup.style.opacity = "1";

        if (reducedMotion) {
          var mid2 = fwdPath.getPointAtLength(len2 * 0.52);
          pktGroup.setAttribute("transform", "translate(" + mid2.x + "," + mid2.y + ")");
          pktLine2.textContent = "LBTag=2, CE=4";
          setDreGauge(spineDreMain, 4, "is-flashing");
          fromLeafCells[2].text.textContent = "4";
          fromLeafCells[2].rect.classList.add("is-updated");
          fromLeafCells[2].text.classList.add("is-updated");
          fromLeafGroup.classList.add("is-highlight-gold");
          return;
        }

        startRunner(dur2 + 1200, function (ms) {
          var p = Math.min(1, ms / dur2);
          var pt = fwdPath.getPointAtLength(easeInOut(p) * len2);
          pktGroup.setAttribute("transform", "translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ")");

          if (p < 0.36) {
            pktLine2.textContent = "LBTag=2, CE=0";
            setDreGauge(spineDreMain, 1, null);
            fromLeafCells[2].text.textContent = "0";
            fromLeafCells[2].rect.classList.remove("is-updated");
            fromLeafCells[2].text.classList.remove("is-updated");
            fromLeafGroup.classList.remove("is-highlight-gold");
          } else if (p < 0.88) {
            pktLine2.textContent = "LBTag=2, CE=4";
            setDreGauge(spineDreMain, 4, "is-flashing");
          } else {
            pktLine2.textContent = "LBTag=2, CE=4";
            setDreGauge(spineDreMain, 4, "is-checked");
            fromLeafCells[2].text.textContent = "4";
            fromLeafCells[2].rect.classList.add("is-updated");
            fromLeafCells[2].text.classList.add("is-updated");
            fromLeafGroup.classList.add("is-highlight-gold");
          }
        });
      } else if (currentStep === 3) {
        var dur3 = 3000;
        var len3 = revPath.getTotalLength();
        pktRect.setAttribute("class", "fig6-pkt-box-red");
        pktRect.setAttribute("width", "218");
        pktRect.setAttribute("x", "-109");
        pktLine1.textContent = "Reverse Path Pkt";
        pktLine2.textContent = "FB_LBTag=2, FB_Metric=4";
        pktGroup.style.opacity = "1";

        if (reducedMotion) {
          var mid3 = revPath.getPointAtLength(len3 * 0.5);
          pktGroup.setAttribute("transform", "translate(" + mid3.x + "," + mid3.y + ")");
          toLeafCells[2].text.textContent = "4";
          toLeafCells[2].rect.classList.add("is-updated");
          toLeafCells[2].text.classList.add("is-updated");
          toLeafGroup.classList.add("is-highlight-gold");
          return;
        }

        startRunner(dur3 + 1200, function (ms) {
          var p = Math.min(1, ms / dur3);
          var pt = revPath.getPointAtLength(easeInOut(p) * len3);
          pktGroup.setAttribute("transform", "translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ")");

          if (p < 0.88) {
            toLeafCells[2].text.textContent = "1";
            toLeafCells[2].rect.classList.remove("is-updated");
            toLeafCells[2].text.classList.remove("is-updated");
            toLeafGroup.classList.remove("is-highlight-gold");
          } else {
            toLeafCells[2].text.textContent = "4";
            toLeafCells[2].rect.classList.add("is-updated");
            toLeafCells[2].text.classList.add("is-updated");
            toLeafGroup.classList.add("is-highlight-gold");
          }
        });
      } else if (currentStep === 4) {
        var dur4 = 2600;
        var len4 = flowletRoutePath.getTotalLength();
        pktRect.setAttribute("class", "fig6-pkt-box-green");
        pktRect.setAttribute("width", "184");
        pktRect.setAttribute("x", "-92");
        pktLine1.textContent = "New Flowlet Pkt";
        pktLine2.textContent = "Chosen Path 2 (U3)";
        pktGroup.style.opacity = "1";

        if (reducedMotion) {
          var mid4 = flowletRoutePath.getPointAtLength(len4 * 0.45);
          pktGroup.setAttribute("transform", "translate(" + mid4.x + "," + mid4.y + ")");
          return;
        }

        startRunner(dur4 + 1000, function (ms) {
          var p = Math.min(1, ms / dur4);
          var pt = flowletRoutePath.getPointAtLength(easeInOut(p) * len4);
          pktGroup.setAttribute("transform", "translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ")");
        });
      } else if (currentStep === 5) {
        var lenP1 = path1RoutePath.getTotalLength();
        var lenP2 = flowletRoutePath.getTotalLength();

        if (tflMode === "optimal") {
          // Optimal T_fl (500us): Burst 1 -> Path 2, visible gap, Burst 2 -> Path 1
          if (reducedMotion) {
            for (var r1 = 0; r1 < 3; r1++) {
              var ptR1 = flowletRoutePath.getPointAtLength(lenP2 * (0.28 + r1 * 0.16));
              burstPkts[r1].setAttribute("class", "fig6-burst-pkt is-f1");
              burstPkts[r1].querySelector("text").textContent = "B1·" + (r1 + 1);
              burstPkts[r1].setAttribute("transform", "translate(" + ptR1.x + "," + ptR1.y + ")");
              burstPkts[r1].style.opacity = "1";

              var ptR2 = path1RoutePath.getPointAtLength(lenP1 * (0.28 + r1 * 0.16));
              burstPkts[r1 + 3].setAttribute("class", "fig6-burst-pkt is-f2");
              burstPkts[r1 + 3].querySelector("text").textContent = "B2·" + (r1 + 1);
              burstPkts[r1 + 3].setAttribute("transform", "translate(" + ptR2.x + "," + ptR2.y + ")");
              burstPkts[r1 + 3].style.opacity = "1";
            }
            gapTag.style.opacity = "1";
            flowletRows[3].text.textContent = "B2 → P1";
            uplinkEls[3].classList.add("is-chosen-uplink");
            uplinkEls[1].classList.add("is-active-blue");
            return;
          }

          startRunner(6400, function (ms) {
            var cyc = ms / 6400; // 0..1
            for (var bp = 0; bp < 6; bp++) burstPkts[bp].style.opacity = "0";

            if (cyc < 0.44) {
              // Burst 1 routed on Path 2
              var b1 = cyc / 0.44;
              gapTag.style.opacity = "0";
              uplinkEls[3].classList.add("is-chosen-uplink");
              uplinkEls[1].classList.remove("is-active-blue");
              downlinkA.classList.add("is-chosen-uplink");
              downlinkA.classList.remove("is-active-blue");
              flowletRows[3].rect.classList.add("is-chosen");
              flowletRows[3].text.classList.add("is-chosen");
              flowletRows[3].text.textContent = "B1 → P2";
              for (var k1 = 0; k1 < 3; k1++) {
                var u1 = (b1 - k1 * 0.14) / 0.72;
                if (u1 >= 0 && u1 <= 1) {
                  var pt1 = flowletRoutePath.getPointAtLength(u1 * lenP2);
                  burstPkts[k1].setAttribute("class", "fig6-burst-pkt is-f1");
                  burstPkts[k1].querySelector("text").textContent = "B1·" + (k1 + 1);
                  burstPkts[k1].setAttribute("transform", "translate(" + pt1.x.toFixed(1) + "," + pt1.y.toFixed(1) + ")");
                  burstPkts[k1].style.opacity = "1";
                }
              }
            } else if (cyc < 0.56) {
              // Visible inactivity gap > 500us
              gapTag.style.opacity = "1";
              uplinkEls[3].classList.remove("is-chosen-uplink");
              downlinkA.classList.remove("is-chosen-uplink");
              flowletRows[3].rect.classList.remove("is-chosen");
              flowletRows[3].text.classList.remove("is-chosen");
              flowletRows[3].text.textContent = "Gap > T_fl";
            } else {
              // Burst 2 dynamically shifts onto Path 1
              var b2 = (cyc - 0.56) / 0.44;
              gapTag.style.opacity = "0";
              uplinkEls[3].classList.remove("is-chosen-uplink");
              uplinkEls[1].classList.add("is-active-blue");
              downlinkA.classList.remove("is-chosen-uplink");
              downlinkA.classList.add("is-active-blue");
              flowletRows[3].rect.classList.add("is-chosen");
              flowletRows[3].text.classList.add("is-chosen");
              flowletRows[3].text.textContent = "B2 → P1";
              for (var k2 = 0; k2 < 3; k2++) {
                var u2 = (b2 - k2 * 0.14) / 0.72;
                if (u2 >= 0 && u2 <= 1) {
                  var pt2 = path1RoutePath.getPointAtLength(u2 * lenP1);
                  burstPkts[k2 + 3].setAttribute("class", "fig6-burst-pkt is-f2");
                  burstPkts[k2 + 3].querySelector("text").textContent = "B2·" + (k2 + 1);
                  burstPkts[k2 + 3].setAttribute("transform", "translate(" + pt2.x.toFixed(1) + "," + pt2.y.toFixed(1) + ")");
                  burstPkts[k2 + 3].style.opacity = "1";
                }
              }
            }
          });
        } else {
          // Bad T_fl (10ms): unbroken continuous packet train stuck on Path 2 -> Queue overflow + Drop/Congestion
          uplinkEls[3].classList.add("is-congested");
          downlinkA.classList.add("is-congested");
          path2Badge.classList.add("is-congested");
          congestionGroup.style.opacity = "1";
          flowletRows[3].rect.classList.add("is-updated");
          flowletRows[3].text.classList.add("is-updated");
          flowletRows[3].text.textContent = "Stuck → P2";

          if (reducedMotion) {
            for (var r2 = 0; r2 < 6; r2++) {
              var ptBad = flowletRoutePath.getPointAtLength(lenP2 * ((r2 + 0.5) / 6));
              burstPkts[r2].setAttribute("class", "fig6-burst-pkt is-bad");
              burstPkts[r2].querySelector("text").textContent = "P" + (r2 + 1);
              burstPkts[r2].setAttribute("transform", "translate(" + ptBad.x + "," + ptBad.y + ")");
              burstPkts[r2].style.opacity = "1";
            }
            queueFill.setAttribute("width", "108");
            return;
          }

          startRunner(2800, function (ms) {
            var base = ms / 2800;
            for (var m = 0; m < 6; m++) {
              var u = (base + m / 6) % 1;
              var pt = flowletRoutePath.getPointAtLength(u * lenP2);
              burstPkts[m].setAttribute("class", "fig6-burst-pkt is-bad");
              burstPkts[m].querySelector("text").textContent = "P" + (m + 1);
              burstPkts[m].setAttribute("transform", "translate(" + pt.x.toFixed(1) + "," + pt.y.toFixed(1) + ")");
              burstPkts[m].style.opacity = "1";
            }
            // Queue stays near/at overflow pulsing gently
            var qW = 94 + Math.round(14 * (0.5 + 0.5 * Math.sin(base * Math.PI * 2)));
            queueFill.setAttribute("width", String(qW));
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

      tflBar.hidden = currentStep !== 5;
      optBtn.classList.toggle("is-active", tflMode === "optimal");
      optBtn.setAttribute("aria-pressed", String(tflMode === "optimal"));
      badBtn.classList.toggle("is-active", tflMode === "bad");
      badBtn.setAttribute("aria-pressed", String(tflMode === "bad"));

      prevBtn.disabled = currentStep === 1;
      replayBtn.hidden = currentStep === 1;
      nextBtn.textContent = currentStep < STEPS.length ? "Next Step →" : "Restart ↺";
      syncPauseBtn();
    }

    function setTflMode(mode) {
      if (mode !== "optimal" && mode !== "bad") return;
      tflMode = mode;
      renderUI();
      if (currentStep === 5) startAnimation();
    }

    function goToStep(n) {
      currentStep = Math.min(STEPS.length, Math.max(1, n));
      renderUI();
      startAnimation();
    }

    goToStep(1);

    return {
      goToStep: goToStep,
      setTflMode: setTflMode,
      pause: pauseAnimation,
      resume: resumeAnimation,
      getStep: function () { return currentStep; },
      destroy: stopAnimation
    };
  }

  window.CongaFigure6Visualizer = { mount: mount };

  function initAll() {
    var nodes = document.querySelectorAll("[data-conga-fig6]");
    Array.prototype.forEach.call(nodes, function (node) { mount(node); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initAll);
  else initAll();
})();
