// Search trees, heaps, call trees and other hierarchies.
function tree(options, width) {
  const { svg, color, tint, textWidth, number } = kit;
  const BIG = "600 14px system-ui, sans-serif";
  const SMALL = "12px system-ui, sans-serif";
  const W = Math.max(160, Math.floor(width) || 0);

  function fromHeap(values, marks = {}) {
    const build = (i) => {
      if (i >= values.length) return undefined;
      const [l, r] = [build(2 * i + 1), build(2 * i + 2)];
      return {
        label: values[i] ?? "",
        hole: values[i] == null,
        color: marks[i],
        tag: options.index === false ? "" : i,
        kids: l || r ? [l, r] : [],
      };
    };
    return build(0);
  }
  const top = options.heap ? fromHeap(options.heap, options.marks) : options.root;
  if (!top) throw new TypeError("tree: give root:{label, kids:[…]} or heap:[…]");

  const nodes = [];
  function read(source, parent) {
    if (source == null) return null;
    const item = typeof source === "object" ? source : { label: source };
    const label = typeof item.label === "number" ? number(item.label) : String(item.label ?? "");
    const note = String(item.note ?? "");
    const node = {
      item,
      label,
      note,
      parent,
      w: Math.max(34, textWidth(label, BIG) + 18, textWidth(note, SMALL) + 14),
      h: note ? 44 : 32,
      depth: parent ? parent.depth + 1 : 0,
      paint: color(item.color, "tree: color"),
    };
    nodes.push(node);
    if (nodes.length > 127) throw new RangeError("tree: show at most 127 nodes");
    node.kids = (item.kids ?? []).map((kid) => read(kid, node));
    if (node.kids.every((kid) => !kid)) node.kids = [];
    return node;
  }
  const root = read(top, null);

  // Each subtree returns its left and right outline by depth.
  const GAP = 12;
  function layout(node) {
    if (!node) return { l: [-9], r: [9] };
    const parts = node.kids.map(layout);
    let outline = null;
    const spots = [];
    parts.forEach((part, i) => {
      let shift = 0;
      if (outline) {
        shift = -Infinity;
        for (let d = 0; d < Math.min(outline.r.length, part.l.length); d++)
          shift = Math.max(shift, outline.r[d] - part.l[d] + GAP);
      }
      spots[i] = shift;
      const l = part.l.map((n) => n + shift);
      const r = part.r.map((n) => n + shift);
      if (!outline) outline = { l, r };
      else
        for (let d = 0; d < Math.max(l.length, outline.l.length); d++) {
          outline.l[d] = Math.min(outline.l[d] ?? Infinity, l[d] ?? Infinity);
          outline.r[d] = Math.max(outline.r[d] ?? -Infinity, r[d] ?? -Infinity);
        }
    });
    const middle = spots.length ? (spots[0] + spots[spots.length - 1]) / 2 : 0;
    node.kids.forEach((kid, i) => {
      if (kid) kid.dx = spots[i] - middle;
    });
    return {
      l: [-node.w / 2, ...(outline?.l ?? []).map((n) => n - middle)],
      r: [node.w / 2, ...(outline?.r ?? []).map((n) => n - middle)],
    };
  }
  const outline = layout(root);
  const left = Math.min(...outline.l);
  const full = Math.max(...outline.r) - left + 4;
  const rise = Math.max(...nodes.map((n) => n.h)) + 28;
  const deep = Math.max(...nodes.map((n) => n.depth));
  const h = deep * rise + Math.max(...nodes.map((n) => n.h)) + 6;
  for (const node of nodes) {
    node.x = node.parent ? node.parent.x + node.dx : 2 - left;
    node.y = node.depth * rise + 2;
  }
  const scale = Math.max(0.62, Math.min(1, W / full));
  const chart = svg("svg", {
    width: full * scale,
    height: h * scale,
    viewBox: `0 0 ${full} ${h}`,
    role: "img",
    "aria-label":
      options.aria || `Tree: ${nodes.map((n) => n.label).join(", ")}`.slice(0, 400),
    "font-family": "system-ui, sans-serif",
  });
  chart.style.display = "block";
  chart.style.margin = "0 auto";
  chart.style.overflow = "visible";
  for (const node of nodes) {
    const { parent } = node;
    if (!parent) continue;
    const lit = node.paint && node.paint === parent.paint;
    chart.append(
      svg("path", {
        d: `M${parent.x} ${parent.y + parent.h}L${node.x} ${node.y}`,
        stroke: lit ? node.paint : "color-mix(in srgb, var(--ink) 40%, var(--paper))",
        "stroke-width": lit ? 3 : 1.5,
        "stroke-dasharray": node.item.hole ? "3 3" : null,
      }),
    );
  }

  const past = kit.keep(new Map());
  const now = new Map();
  const seen = new Map();
  for (const node of nodes) {
    const { x, y, w, h: tall, paint, item } = node;
    const group = svg("g", { transform: `translate(${x} ${y})` });
    group.append(
      svg("rect", {
        x: -w / 2,
        width: w,
        height: tall,
        rx: tall === 32 ? 16 : 10,
        fill: item.hole ? "var(--paper)" : paint ? tint(paint, 24) : "var(--soft)",
        stroke: paint ?? (item.hole ? "var(--dim)" : "color-mix(in srgb, var(--ink) 40%, var(--paper))"),
        "stroke-width": paint ? 2.5 : 1.25,
        "stroke-dasharray": item.hole ? "4 3" : null,
      }),
      svg(
        "text",
        {
          y: 16,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-size": 14,
          "font-weight": 600,
          fill: "var(--ink)",
        },
        node.label,
      ),
    );
    if (node.note)
      group.append(
        svg("text", { y: 35, "text-anchor": "middle", "font-size": 12, fill: "var(--dim)" }, node.note),
      );
    if (item.tag !== undefined && item.tag !== "")
      group.append(
        svg("text", { x: w / 2 + 3, y: 9, "font-size": 11, fill: "var(--dim)" }, String(item.tag)),
      );
    chart.append(group);
    const nth = seen.get(node.label) ?? 0;
    seen.set(node.label, nth + 1);
    const key = item.id ?? `${node.label}#${nth}`;
    now.set(key, [x, y]);
    const old = item.hole ? null : past.value.get(key);
    if (old && (old[0] !== x || old[1] !== y))
      group.animate?.(
        [
          { transform: `translate(${old[0]}px, ${old[1]}px)` },
          { transform: `translate(${x}px, ${y}px)` },
        ],
        { duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320, easing: "ease-out" },
      );
  }
  past.store(now);
  if (full * scale <= W + 0.5) return chart;
  const box = kit.el("div", { className: "scroll" }, chart);
  box.tabIndex = 0;
  return box;
}
