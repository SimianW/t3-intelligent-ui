function cells(options, width) {
  const { svg, color, tint, textWidth, number } = kit;
  const flat = options.values;
  const rows = flat ? [flat] : options.rows;
  if (!Array.isArray(rows) || !rows.length || !rows.every(Array.isArray))
    throw new TypeError("cells: give values:[…] or rows:[[…], …]");
  const count = Math.max(...rows.map((row) => row.length), 1);
  const { rowLabels, colLabels, heat } = options;
  const index = options.index ?? (flat && !colLabels);
  const W = Math.max(160, Math.floor(width) || 0);
  const FONT = "600 14px system-ui, sans-serif";
  const text = (value) =>
    value == null ? "" : typeof value === "number" ? number(value) : String(value);
  const side = rowLabels
    ? Math.min(W * 0.4, Math.max(...rowLabels.map((t) => textWidth(text(t), FONT))) + 12)
    : 0;
  const widest = Math.max(
    ...rows.flat().map((v) => textWidth(text(v), FONT)),
    ...(colLabels ?? []).map((v) => textWidth(text(v), FONT)),
  );
  const least = Math.max(30, Math.min(72, widest + 8));
  const fits = Math.max(1, Math.floor((W - side - 2) / least));
  // A record with more fields than fit across reads better as one field per line.
  if (count > fits && widest > 40 && rows.length <= 3 && colLabels && !options.path && !options.pick && !options.at)
    return cells(
      {
        ...options,
        values: undefined,
        rows: Array.from({ length: count }, (_, c) => rows.map((row) => row[c])),
        rowLabels: colLabels,
        colLabels: rowLabels,
        marks: (options.marks ?? []).map((mark) => (flat ? [mark[0], 0, mark[1]] : [mark[1], mark[0], mark[2]])),
        range: undefined,
      },
      width,
    );
  if (count > fits && rows.length <= 3 && !options.path && !options.pick && !options.range)
    return folded(options, rows, count, fits, W, side);
  // Short entries may get narrower than the usual least width before a grid has to scroll.
  const floor = Math.min(26, Math.max(18, widest + 6));
  const size = Math.max(
    floor,
    Math.min(
      options.size ?? Math.max(rows.length <= 2 && count <= 8 && W > 500 ? 60 : 44, widest + 16),
      (W - side - 2) / count,
    ),
  );
  // Words need columns as wide as their own text. Numbers and letters look best as equal squares.
  const wordy = !options.size && widest > 56;
  const wide = Array.from({ length: count }, (_, c) =>
    wordy
      ? Math.max(44, ...[...rows.map((row) => row[c]), colLabels?.[c]].map((v) => textWidth(text(v), FONT) + 22))
      : size,
  );
  const sum = wide.reduce((a, b) => a + b, 0);
  const share = wordy ? Math.min((W - side - 2) / sum, 1.3) : 1;
  const starts = [0];
  for (let c = 0; c < count; c++) starts.push(starts[c] + Math.max(floor, wide[c] * share));
  const wideOf = (c) => starts[c + 1] - starts[c];
  const tall = Math.min(rows.length > 8 ? 30 : rows.length > 6 ? 36 : wordy ? 34 : 44, Math.max(28, size));
  const top = colLabels || index ? 22 : 2;
  const w = side + starts[count] + 2;
  const pins = Object.entries(options.at ?? {}).filter(([, i]) => i != null);
  const under = new Map();
  for (const [name, place] of pins) {
    const col = Array.isArray(place) ? place[1] : place;
    if (!Number.isInteger(col))
      throw new RangeError(`cells: at.${name} must be a column index`);
    under.set(col, [...(under.get(col) ?? []), name]);
  }
  const deep = pins.length
    ? 14 + 15 * Object.keys(options.at).length
    : 0;
  const h = top + tall * rows.length + 2 + deep;
  const root = svg("svg", {
    width: w,
    height: h,
    viewBox: `0 0 ${w} ${h}`,
    role: "img",
    "aria-label":
      options.aria ||
      rows.map((row) => row.map(text).join(" ")).join("; ").slice(0, 400),
    "font-family": "system-ui, sans-serif",
  });
  root.style.display = "block";
  root.dataset.grid = "";
  const all = rows.flat();
  root.dataset.blank = (all.filter((value) => value == null || text(value).trim() === "").length / all.length).toFixed(2);
  const left = (c) => side + 1 + starts[c];
  const upper = (r) => top + 1 + r * tall;
  const write = (value, tx, ty, attributes = {}) => {
    const shown = text(value);
    const room = attributes.room;
    delete attributes.room;
    const scale = Math.min(1, room / Math.max(1, textWidth(shown, FONT)));
    root.append(
      svg(
        "text",
        {
          x: tx,
          y: ty,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-size": Math.max(9, 14 * scale),
          "font-weight": 600,
          fill: "var(--ink)",
          ...attributes,
        },
        shown,
      ),
    );
  };

  const marks = new Map();
  for (const mark of options.marks ?? []) {
    const [r, c, paint] = flat ? [0, ...mark] : mark;
    if (!rows[r] || c < 0 || c >= count)
      throw new RangeError(`cells: mark [${mark}] is outside the grid`);
    marks.set(`${r},${c}`, color(paint ?? 1, "cells: mark color"));
  }
  const [from, to] = options.range ?? [0, count - 1];
  const numbers = rows.flat().filter(Number.isFinite);
  const lo = Math.min(...numbers);
  const hi = Math.max(...numbers);
  const peak = Math.max(Math.abs(lo), Math.abs(hi)) || 1;

  rows.forEach((row, r) => {
    for (let c = 0; c < count; c++) {
      const value = row[c];
      const paint = marks.get(`${r},${c}`);
      const out = c < from || c > to;
      let fill = "var(--paper)";
      if (heat && Number.isFinite(value))
        fill =
          lo < 0
            ? tint(value < 0 ? "var(--c2)" : "var(--c1)", (Math.abs(value) / peak) * 70)
            : tint("var(--c1)", 4 + ((value - lo) / (hi - lo || 1)) * 66);
      if (paint) fill = heat ? fill : tint(paint, 24);
      const group = svg("rect", {
        x: left(c),
        y: upper(r),
        width: wideOf(c),
        height: tall,
        fill,
        stroke: "var(--line)",
        opacity: out ? 0.35 : null,
      });
      root.append(group);
      write(value, left(c) + wideOf(c) / 2, upper(r) + tall / 2, {
        room: wideOf(c) - 12,
        "font-weight": wordy && !paint ? 400 : 600,
        opacity: out ? 0.35 : null,
      });
    }
  });
  for (const [key, paint] of marks) {
    const [r, c] = key.split(",").map(Number);
    root.append(
      svg("rect", {
        x: left(c) + 1,
        y: upper(r) + 1,
        width: wideOf(c) - 2,
        height: tall - 2,
        rx: 3,
        fill: "none",
        stroke: paint,
        "stroke-width": 2,
      }),
    );
  }
  if (options.range && to >= from)
    root.append(
      svg("rect", {
        x: left(from),
        y: upper(0),
        width: left(to + 1) - left(from),
        height: tall * rows.length,
        rx: 3,
        fill: "none",
        stroke: "var(--ink)",
        "stroke-width": 2,
      }),
    );
  if (colLabels || index)
    for (let c = 0; c < count; c++)
      write(colLabels ? colLabels[c] : c, left(c) + wideOf(c) / 2, 11, {
        room: wideOf(c) - 6,
        fill: "var(--dim)",
        "font-weight": colLabels ? 600 : 400,
        ...(colLabels ? {} : { "font-size": 11 }),
      });
  if (rowLabels)
    rowLabels.forEach((name, r) =>
      write(name, side - 8, upper(r) + tall / 2, {
        "text-anchor": "end",
        fill: "var(--dim)",
        room: side - 8,
      }),
    );

  const { pick } = options;
  if (pick) {
    if (!pick.move) throw new TypeError("cells: pick needs a value made by cell()");
    const go = (r, c) => {
      if (r >= 0 && r < rows.length && c >= 0 && c < count) pick.move([r, c]);
    };
    const [pr, pc] = pick;
    const target = svg("rect", {
      x: left(0),
      y: upper(0),
      width: starts[count],
      height: tall * rows.length,
      fill: "transparent",
      tabindex: 0,
      role: "button",
      "aria-label": `Cell ${pr}, ${pc}. Click a cell or use the arrow keys.`,
    });
    target.style.cursor = "pointer";
    target.addEventListener("click", (event) => {
      const box = target.getBoundingClientRect();
      go(
        Math.floor(((event.clientY - box.top) / box.height) * rows.length),
        starts.findLastIndex((x) => x <= ((event.clientX - box.left) / box.width) * starts[count]),
      );
    });
    target.addEventListener("keydown", (event) => {
      const by = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
      }[event.key];
      if (!by) return;
      event.preventDefault();
      go(pr + by[0], pc + by[1]);
    });
    root.append(target);
  }

  const hops = options.path ?? [];
  for (let i = 1; i < hops.length; i++) {
    const [a, b] = [hops[i - 1], hops[i]].map(([r, c]) => [
      left(c) + wideOf(c) / 2,
      upper(r) + tall / 2,
    ]);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [ux, uy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    const trim = Math.min(13, length / 3);
    root.append(
      kit.arrow(
        a[0] + ux * trim,
        a[1] + uy * trim,
        b[0] - ux * trim,
        b[1] - uy * trim,
        hops[i][2] ? kit.color(hops[i][2]) : "var(--ink)",
        { "stroke-width": 2 },
      ),
    );
  }
  const base = upper(rows.length - 1) + tall;
  for (const [col, names] of under) {
    const px = left(col) + (wideOf(col) || size) / 2;
    if (col >= 0 && col < count)
      root.append(svg("path", { d: `M${px} ${base + 3}l5 8h-10z`, fill: "var(--ink)" }));
    names.forEach((name, i) =>
      write(name, Math.max(side + 6, Math.min(w - 6, px)), base + 20 + i * 15, {
        room: 90,
        "font-size": 13,
      }),
    );
  }
  if (w <= W) return root;
  const box = kit.el("div", { className: "scroll" }, root);
  box.tabIndex = 0;
  return box;
}

// A long, flat table breaks into lines on a narrow screen, like text does.
function folded(options, rows, count, fits, width, side) {
  const lines = Math.ceil(count / fits);
  const each = Math.ceil(count / lines);
  const flat = Boolean(options.values);
  const names = options.colLabels ?? (flat ? Array.from({ length: count }, (_, c) => c) : null);
  const stack = kit.el("div", { className: "stack" });
  // When the first row names groups, such as a city per run of columns, a group stays on one line if it can.
  const starts = [0];
  while (starts.at(-1) + fits < count) {
    const from = starts.at(-1);
    let cut = Math.min(from + (lines * each >= count ? each : fits), count);
    const border = (c) => rows[0][c] !== rows[0][c - 1];
    const named = rows[0].every((value) => value != null && String(value).trim() !== "");
    const runs = rows.length > 1 && named && new Set(rows[0]).size < count / 1.5;
    if (runs) for (let c = Math.min(from + fits, count - 1); c > from + 1; c--) if (border(c)) { cut = c; break; }
    if (cut >= count) break;
    starts.push(cut);
  }
  const ends = [...starts.slice(1), count];
  const most = Math.max(...starts.map((from, i) => ends[i] - from));
  for (const [line, from] of starts.entries()) {
    const to = ends[line];
    const here = (c) => c >= from && c < to;
    const marks = (options.marks ?? [])
      .map((mark) => (flat ? [0, ...mark] : mark))
      .filter(([, c]) => here(c))
      .map(([r, c, paint]) => [r, c - from, paint]);
    const at = Object.fromEntries(
      Object.entries(options.at ?? {})
        .map(([name, place]) => [name, Array.isArray(place) ? place[1] : place])
        .filter(([, c]) => c != null && here(c))
        .map(([name, c]) => [name, c - from]),
    );
    stack.append(
      cells(
        {
          ...options,
          values: undefined,
          rows: rows.map((row) => Array.from({ length: to - from }, (_, c) => row[from + c])),
          colLabels: names?.slice(from, to),
          marks,
          at,
          size: Math.min(options.size ?? 60, (width - side - 2) / most),
        },
        width,
      ),
    );
  }
  return stack;
}
