function memory(options, width) {
  const { svg, color, tint, textWidth, fit, number } = kit;
  const W = Math.max(200, Math.floor(width) || 0);
  const MONO = "13px ui-monospace, monospace";
  const BOLD = "600 13px system-ui, sans-serif";
  const SMALL = "11px system-ui, sans-serif";
  const ROW = 28;
  const heap = options.heap ?? {};
  const marks = new Map(
    Object.entries(options.marks ?? {}).map(([key, c]) => [key, color(c, "memory: mark color")]),
  );
  const ref = (value) => {
    if (typeof value !== "string" || value[0] !== "@") return null;
    const id = value.slice(1);
    if (!(id in heap)) throw new Error(`memory: "${value}" has no entry in heap`);
    return id;
  };
  const text = (value) =>
    value === null
      ? "null"
      : value === undefined
        ? "undefined"
        : typeof value === "number"
          ? number(value)
          : String(value);
  const size = (value) => (ref(value) ? 26 : Math.max(26, textWidth(text(value), MONO) + 14));

  const frames = (options.frames ?? []).map(([name, vars]) => {
    const rows = Object.entries(vars);
    const names = Math.max(0, ...rows.map(([key]) => textWidth(key, MONO)));
    return {
      name: String(name),
      rows,
      names,
      w: Math.max(textWidth(name, BOLD) + 20, names + Math.max(26, ...rows.map(([, v]) => size(v))) + 30),
      h: 26 + ROW * Math.max(rows.length, 0) + 8,
    };
  });
  const objects = new Map(
    Object.entries(heap).map(([id, source]) => {
      const rows = Object.entries(source ?? {});
      // A list of references stands upright, so that each arrow leaves from its own line.
      const upright = Array.isArray(source) && rows.length > 1 && rows.every(([, value]) => ref(value));
      const list = Array.isArray(source) && !upright;
      const names = list ? 0 : Math.max(0, ...rows.map(([key]) => textWidth(key, MONO)));
      const cell = rows.map(([, value]) => size(value));
      return [
        id,
        {
          id,
          list,
          rows,
          names,
          cell,
          title: options.titles?.[id] ?? (Array.isArray(source) ? "list" : "object"),
          wide: textWidth(options.titles?.[id] ?? "", SMALL) + 6,
          w: list
            ? Math.max(30, cell.reduce((a, b) => a + b, 0))
            : names + Math.max(26, ...cell) + 26,
          h: 18 + (list ? 28 + 14 : ROW * Math.max(1, rows.length) + 4),
        },
      ];
    }),
  );

  const order = [];
  const visit = (id, depth) => {
    const object = objects.get(id);
    if (object.depth != null) return;
    object.depth = depth;
    order.push(object);
    for (const [, value] of object.rows) {
      const next = ref(value);
      if (next) visit(next, depth + 1);
    }
  };
  for (const frame of frames) for (const [, value] of frame.rows) if (ref(value)) visit(ref(value), 0);
  for (const object of objects.values())
    if (object.depth == null) {
      // Without any names to start from, nothing counts as lost.
      object.lost = frames.length > 0;
      visit(object.id, 0);
    }
  const base = Math.max(0, ...frames.map((f) => f.w));
  const gap = Math.max(34, Math.min(64, W * 0.09));
  const deepest = Math.max(0, ...order.map((o) => o.depth));
  const cols = Array.from({ length: deepest + 1 }, (_, d) =>
    Math.max(0, ...order.filter((o) => o.depth === d).map((o) => Math.max(o.w, o.wide))),
  );
  const wide = base + cols.reduce((sum, c) => sum + c + gap, 0) + 4;
  const stacked = wide > W;
  let y = 2;
  for (const frame of frames) {
    frame.x = 2;
    frame.y = y;
    y += frame.h + 14;
  }
  const ends = [];
  let tail = 2;
  for (const object of order) {
    const column = stacked ? 0 : object.depth;
    object.x = 2 + base + gap;
    for (let d = 0; d < column; d++) object.x += cols[d] + gap;
    if (stacked) object.x += Math.min(object.depth, 1) * 14;
    const owner = order.find((o) => o.rows.some(([, v]) => ref(v) === object.id));
    const want = !stacked && owner && owner !== object && owner.y != null ? owner.y : 2;
    object.y = Math.max(ends[column] ?? 2, want);
    ends[column] = object.y + object.h + 18;
    tail = Math.max(tail, object.y + object.h);
  }
  const w = Math.max(
    base + 4,
    ...order.map((o) => o.x + Math.max(o.w, o.wide) + 4),
    ...(stacked ? [Math.max(0, ...order.map((o) => o.x + o.w)) + 26] : []),
  );
  const h = Math.max(y - 12, tail + 22);
  const root = svg("svg", {
    width: w,
    height: h,
    viewBox: `0 0 ${w} ${h}`,
    role: "img",
    "aria-label": options.aria || "Names and the objects they refer to",
  });
  root.style.display = "block";
  const wires = [];
  const put = (value, tx, ty, attributes = {}) =>
    root.append(
      svg(
        "text",
        {
          x: tx,
          y: ty,
          "dominant-baseline": "central",
          "font-size": 13,
          "font-family": "var(--font-mono, ui-monospace, monospace)",
          fill: "var(--ink)",
          ...attributes,
        },
        value,
      ),
    );
  const slot = (value, sx, sy, sw, key) => {
    const paint = marks.get(key);
    root.append(
      svg("rect", {
        x: sx,
        y: sy,
        width: sw,
        height: 24,
        rx: 4,
        fill: paint ? tint(paint, 26) : "var(--paper)",
        stroke: paint ?? "var(--line)",
        "stroke-width": paint ? 2 : 1,
      }),
    );
    const id = ref(value);
    if (id) {
      const paintWire = paint ?? marks.get(id) ?? "var(--dim)";
      root.append(svg("circle", { cx: sx + sw / 2, cy: sy + 12, r: 4, fill: paintWire }));
      wires.push([sx + sw / 2, sy + 12, objects.get(id), paintWire]);
    } else put(text(value), sx + sw / 2, sy + 12.5, { "text-anchor": "middle" });
  };

  for (const frame of frames) {
    root.append(
      svg("rect", {
        x: frame.x,
        y: frame.y,
        width: base,
        height: frame.h,
        rx: 8,
        fill: "var(--soft)",
        stroke: marks.get(frame.name) ?? "none",
        "stroke-width": 2,
      }),
    );
    put(fit(frame.name, base - 12, BOLD), frame.x + 10, frame.y + 14, {
      "font-family": "system-ui, sans-serif",
      "font-weight": 600,
    });
    frame.rows.forEach(([key, value], i) => {
      const ry = frame.y + 26 + i * ROW;
      const sw = size(value);
      const sx = frame.x + base - sw - 8;
      put(key, sx - 8, ry + 12.5, { "text-anchor": "end" });
      slot(value, sx, ry, sw, `${frame.name}.${key}`);
    });
  }
  for (const object of order) {
    const from = root.childNodes.length;
    const paint = marks.get(object.id);
    put(object.title, object.x, object.y + 8, {
      "font-family": "system-ui, sans-serif",
      "font-size": 11,
      fill: "var(--dim)",
    });
    const oy = object.y + 18;
    root.append(
      svg("rect", {
        x: object.x,
        y: oy,
        width: object.w,
        height: object.list ? 28 : object.h - 18,
        rx: 6,
        fill: paint ? tint(paint, 12) : "var(--soft)",
        stroke: paint ?? "color-mix(in srgb, var(--ink) 35%, var(--paper))",
        "stroke-width": paint ? 2.5 : 1.25,
      }),
    );
    let cx = object.x;
    object.rows.forEach(([key, value], i) => {
      if (object.list) {
        slot(value, cx + 1, oy + 2, object.cell[i] - 2, `${object.id}.${key}`);
        put(key, cx + object.cell[i] / 2, oy + 36, {
          "text-anchor": "middle",
          "font-size": 11,
          fill: "var(--dim)",
        });
        cx += object.cell[i];
      } else {
        const ry = oy + 4 + i * ROW;
        put(key, object.x + 8, ry + 12);
        slot(value, object.x + object.names + 16, ry, object.w - object.names - 22, `${object.id}.${key}`);
      }
    });
    if (object.lost) [...root.childNodes].slice(from).forEach((n) => n.setAttribute("opacity", 0.45));
  }
  const landings = new Map();
  for (const wire of wires) landings.set(wire[2], (landings.get(wire[2]) ?? 0) + 1);
  const used = new Map();
  for (const [sx, sy, object, paint] of wires) {
    const nth = (used.get(object) ?? 0) + 1;
    used.set(object, nth);
    const height = object.list ? 28 : object.h - 18;
    const ty = object.y + 18 + (height * nth) / (landings.get(object) + 1);
    const back = object.x < sx + 12;
    const tx = back ? object.x + object.w + 2 : object.x - 2;
    const far = back ? Math.max(sx, tx) + 24 : null;
    const bend = Math.max(18, (tx - sx) / 2);
    const under = Math.max(...order.map((o) => o.y + o.h)) + 14;
    const loops = back && !stacked;
    const d = loops
      ? `M${sx} ${sy}C${sx + 40} ${under + 8} ${sx} ${under} ${sx - 30} ${under}L${object.x + 26} ${under}Q${object.x + 14} ${under} ${object.x + 14} ${object.y + object.h + 8}`
      : back
      ? `M${sx} ${sy}C${far} ${sy} ${far} ${ty} ${tx + 8} ${ty}`
      : `M${sx} ${sy}C${sx + bend} ${sy} ${tx - bend} ${ty} ${tx - 8} ${ty}`;
    const s = back ? 1 : -1;
    root.append(
      svg("path", { d, fill: "none", stroke: paint, "stroke-width": 2 }),
      svg("path", {
        d: loops
          ? `M${object.x + 14} ${object.y + object.h + 1}l-4.5 9h9z`
          : `M${tx} ${ty}l${9 * s} -4.5v9z`,
        fill: paint,
      }),
    );
  }
  if (w <= W) return root;
  const box = kit.el("div", { className: "scroll" }, root);
  box.tabIndex = 0;
  return box;
}
