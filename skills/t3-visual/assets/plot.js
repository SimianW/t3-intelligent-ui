// Leaves out the far ends of a curve only when it shoots off there, as it does beside a pole.
function settled(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const cut = Math.floor(sorted.length * 0.03);
  const inner = sorted.slice(cut, sorted.length - cut);
  const span = (list) => list.at(-1) - list[0];
  return span(sorted) > 1.7 * span(inner) ? inner : sorted;
}

function fitted(options) {
  const [lo, hi] = options.x ?? [];
  const near = (at) => at >= lo && at <= hi;
  const exact = [];
  const curves = [];
  for (const line of options.lines ?? []) {
    if (line.points)
      for (const p of line.points) if (p && near(p[0])) exact.push(p[1]);
    if (line.fn)
      curves.push(...settled(Array.from({ length: 201 }, (_, i) => line.fn(lo + ((hi - lo) * i) / 200))));
  }
  for (const [at, value] of options.dots ?? []) if (near(at)) exact.push(value);
  for (const bar of options.bars ?? []) exact.push(0, bar[2]);
  for (const area of options.areas ?? []) {
    if (typeof area.base !== "function") exact.push(area.base ?? 0);
    if (typeof area.fn === "number") exact.push(area.fn);
  }
  const values = [...exact.filter(Number.isFinite), ...curves];
  if (!values.length) return [-1, 1];
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const room = (high - low || Math.abs(high) || 1) * 0.08;
  return [low === 0 ? 0 : low - room, high + room];
}

function holdingDots({ x, y, dots = [] }) {
  const [low, high] = y;
  const marked = dots
    .filter(([at, value]) => at >= x?.[0] && at <= x[1] && Number.isFinite(value))
    .map((dot) => dot[1]);
  const [min, max] = [Math.min(low, ...marked), Math.max(high, ...marked)];
  const room = (max - min) * 0.08;
  return [min < low ? min - room : low, max > high ? max + room : high];
}

function plot(given, width) {
  const options = { ...given, y: given.y ? holdingDots(given) : fitted(given) };
  const { lines = [], dots = [], bars = [], areas = [], xLabel, yLabel } = options;
  const FONT = "12px system-ui, sans-serif";
  const pen = document.createElement("canvas").getContext("2d");
  pen.font = FONT;
  const textWidth = (text) => pen.measureText(text).width;

  function svg(name, attributes, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const key in attributes) node.setAttribute(key, attributes[key]);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function color(value) {
    if (![1, 2, 3, 4, 5, 6].includes(value))
      throw new Error("plot: color must be an integer from 1 to 6");
    return `var(--c${value})`;
  }

  function fit(value, room) {
    const text = String(value);
    if (textWidth(text) <= room) return text;
    const letters = Array.from(text);
    let lo = 0,
      hi = letters.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (textWidth(letters.slice(0, mid).join("") + "…") <= room) lo = mid;
      else hi = mid - 1;
    }
    return letters.slice(0, lo).join("").trimEnd() + "…";
  }

  // Counts such as a stock have no halves, so their axis shows whole numbers only.
  function counted(k) {
    const points = [...lines.flatMap((line) => line.points ?? [[0.5, 0.5]]), ...dots];
    return !areas.length && !bars.length && points.length > 0 && points.every((p) => p && Number.isInteger(p[k]));
  }

  function scale(name, pixels, flip, gapFor) {
    const whole = counted(name === "x" ? 0 : 1);
    const [lo, hi] = options[name] || [];
    const size = Math.max(Math.abs(lo), Math.abs(hi));
    if (
      !Number.isFinite(lo) ||
      !Number.isFinite(hi) ||
      !Number.isFinite(hi - lo) ||
      hi <= lo
    )
      throw new Error(`plot: ${name} must be [min, max] with min < max`);
    const span = hi - lo;
    if (span <= size * 1e-9)
      throw new RangeError(
        `plot: ${name} is too narrow relative to its values. Subtract a common offset first.`,
      );
    const at = (value) => ((flip ? hi - value : value - lo) / span) * pixels;
    const scientific = size >= 1e7 || size < 1e-3;
    const power = scientific ? Math.floor(Math.log10(size)) : 0;
    const suffix =
      "×10" + Array.from(String(power), (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c] || "⁻").join("");

    const start = Math.floor(Math.log10(span / pixels));
    if (!Number.isFinite(start) || start < -307)
      throw new Error("plot: unsupported scale or canvas size");
    for (let k = 3 * start; ; k++) {
      const exponent = Math.floor(k / 3);
      const step = [1, 2, 5][k - 3 * exponent] * 10 ** exponent;
      if (!Number.isFinite(step))
        throw new Error("plot: scale exceeds numeric range");
      const gap = (step / span) * pixels;
      if (gap < 32 || (whole && step < 1)) continue;
      const digits = Math.max(0, power - exponent);
      const ticks = [];
      const last = Math.floor(hi / step + 1e-9);
      for (let i = Math.ceil(lo / step - 1e-9) + 0; i <= last; i++) {
        const number = ((i * step) / 10 ** power).toLocaleString("en-US", {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
          useGrouping: size >= 1e4,
        });
        const label =
          i === 0 ? "0" : number.replace("-", "−") + (scientific ? suffix : "");
        ticks.push({ zero: i === 0, at: at(i * step), label });
      }
      const widest = Math.max(0, ...ticks.map((t) => textWidth(t.label)));
      if (gap >= gapFor(widest)) return { lo, hi, span, at, ticks, widest };
    }
  }

  const W = Math.max(
    160,
    Math.floor(width ?? document.getElementById("app")?.clientWidth) || 0,
  );
  const H = Math.max(120, options.height || kit.tall || 240);
  const top = yLabel ? 26 : 8;
  const plotH = H - top - (xLabel ? 44 : 24);
  const y = scale("y", plotH, true, () => 32);
  const left = Math.ceil(y.widest) + 10;
  const plotW = W - left - 12;
  const x = scale("x", plotW, false, (widest) => Math.max(44, widest + 16));

  // Measures from the nearer end, which keeps precision when the other end is
  // far away, as it is beside a pole.
  function clip(a, b, box) {
    if (
      Math.max(a[0], b[0]) < box[0] ||
      Math.min(a[0], b[0]) > box[2] ||
      Math.max(a[1], b[1]) < box[1] ||
      Math.min(a[1], b[1]) > box[3]
    )
      return null;
    if (
      Math.min(a[0], b[0]) >= box[0] &&
      Math.max(a[0], b[0]) <= box[2] &&
      Math.min(a[1], b[1]) >= box[1] &&
      Math.max(a[1], b[1]) <= box[3]
    )
      return [a, b];
    if (Math.hypot(...a) > Math.hypot(...b))
      return clip(b, a, box)?.reverse() ?? null;
    const [x0, y0] = a;
    const [x1, y1] = b;
    const [left, top, right, bottom] = box;
    const dx = x1 - x0;
    const dy = y1 - y0;
    let from = 0;
    let to = 1;
    for (const [move, room] of [
      [-dx, x0 - left],
      [dx, right - x0],
      [-dy, y0 - top],
      [dy, bottom - y0],
    ]) {
      if (move === 0 && room < 0) return null;
      if (move < 0) from = Math.max(from, room / move);
      if (move > 0) to = Math.min(to, room / move);
    }
    if (from > to) return null;
    return [
      from === 0 ? a : [x0 + from * dx, y0 + from * dy],
      to === 1 ? b : [x0 + to * dx, y0 + to * dy],
    ];
  }

  const finite = (p) => Number.isFinite(p?.[0]) && Number.isFinite(p[1]);
  const rise = (a, b) => Math.abs(y.at(a[1]) - y.at(b[1]));

  function trace(fn) {
    const sample = (at) => [at, fn(at)];
    const count = Math.ceil(plotW * 2);
    const grid = Array.from({ length: count + 1 }, (_, i) =>
      sample(i === count ? x.hi : x.lo + (x.span * i) / count),
    );

    function peak(a, b, sign) {
      let lo = a[0];
      let hi = b[0];
      const ratio = (Math.sqrt(5) - 1) / 2;
      let p = sample(hi - ratio * (hi - lo));
      let q = sample(lo + ratio * (hi - lo));
      for (let i = 0; i < 60; i++) {
        if (sign * p[1] > sign * q[1]) {
          hi = q[0];
          q = p;
          p = sample(hi - ratio * (hi - lo));
        } else {
          lo = p[0];
          p = q;
          q = sample(lo + ratio * (hi - lo));
        }
      }
      return p;
    }
    const points = [...grid];
    for (let i = 1; i < count; i++) {
      const [a, b, c] = [grid[i - 1], grid[i], grid[i + 1]];
      if (![a, b, c].every(finite)) continue;
      const before = b[1] - a[1];
      const after = b[1] - c[1];
      if (before * after >= 0 && Math.max(rise(a, b), rise(b, c)) > 2)
        points.push(peak(a, c, Math.sign(before + after)));
    }
    points.sort((a, b) => a[0] - b[0]);

    const runs = [[]];
    const add = (p) => runs[runs.length - 1].push(p);

    // Stops short of the edge once the value settles. Closer in, formulas
    // such as (1 - cos x) / x² return rounding noise.
    function edge(inside, outside) {
      let moved = Infinity;
      for (let i = 0; i < 100; i++) {
        const gap = (Math.abs(outside[0] - inside[0]) / x.span) * plotW;
        const middle = sample((inside[0] + outside[0]) / 2);
        if (middle[0] === inside[0] || middle[0] === outside[0]) break;
        if (gap < 1e-4 && moved < 0.5) break;
        if (finite(middle)) {
          moved = rise(inside, middle);
          inside = middle;
        } else outside = middle;
      }
      return inside;
    }

    function join(a, b) {
      if (!finite(a) && !finite(b)) return;
      if (!finite(b)) {
        add(edge(a, b));
        runs.push([]);
        return;
      }
      if (!finite(a)) {
        add(edge(b, a));
        add(b);
        return;
      }
      let [p, q] = [a, b];
      for (let i = 0; i < 100 && rise(p, q) > 1; i++) {
        const middle = sample((p[0] + q[0]) / 2);
        if (middle[0] === p[0] || middle[0] === q[0]) break;
        if (!finite(middle)) {
          join(p, middle);
          join(middle, q);
          add(b);
          return;
        }
        if (rise(p, middle) > rise(middle, q)) q = middle;
        else p = middle;
      }
      if (rise(p, q) > 1) {
        add(p);
        runs.push([q]);
      }
      add(b);
    }

    if (finite(points[0])) add(points[0]);
    for (let i = 1; i < points.length; i++) join(points[i - 1], points[i]);
    return runs;
  }

  function split(points) {
    const runs = [[]];
    for (const p of points) {
      if (finite(p)) runs[runs.length - 1].push(p);
      else runs.push([]);
    }
    return runs;
  }

  const stairs = (points) =>
    points.flatMap((p, i) => (i ? [[p[0], points[i - 1][1]], p] : [p]));
  const styled = lines.map((line, i) => ({
    ...line,
    ...(line.step && line.points ? { points: stairs(line.points) } : {}),
    stroke: color(line.color ?? (i % 6) + 1),
  }));
  const edges = dots.filter(
    ([px, py]) => px >= x.lo && px <= x.hi && (py < y.lo || py > y.hi),
  );
  const marks = dots
    .map(([px, py, label, c, open]) => ({
      data: [px, py],
      at: [left + x.at(px), top + y.at(py)],
      label: label == null ? "" : String(label),
      color: color(c ?? 1),
      open,
    }))
    .filter(
      ({ data: [px, py] }) =>
        px >= x.lo && px <= x.hi && py >= y.lo && py <= y.hi,
    );

  const names = [...styled, ...marks].map((item) => item.label).filter(Boolean);
  const outside = dots.length - marks.length;
  const chart = svg("svg", {
    width: W,
    height: H,
    viewBox: `0 0 ${W} ${H}`,
    role: "img",
    "aria-label":
      options.aria ||
      `Plot${names.length ? " of " + names.join(", ") : ""}. ` +
        `x from ${x.lo} to ${x.hi}, y from ${y.lo} to ${y.hi}.` +
        (outside ? ` Points outside the axes: ${outside}.` : ""),
  });
  chart.style.display = "block";
  chart.style.maxWidth = "100%";
  chart.style.font = FONT;

  const axes = [];
  function rule(tick, d) {
    const node = svg("path", {
      d,
      stroke: tick.zero ? "var(--dim)" : "var(--line)",
    });
    if (tick.zero) axes.push(node);
    else chart.append(node);
  }
  for (const tick of y.ticks) {
    const at = Math.round(top + tick.at - 0.5) + 0.5;
    rule(tick, `M${left} ${at}H${left + plotW}`);
    chart.append(
      svg(
        "text",
        {
          x: left - 8,
          y: top + tick.at + 4,
          "text-anchor": "end",
          fill: "var(--dim)",
        },
        tick.label,
      ),
    );
  }
  for (const tick of x.ticks) {
    const at = Math.round(left + tick.at - 0.5) + 0.5;
    const half = textWidth(tick.label) / 2;
    rule(tick, `M${at} ${top}V${top + plotH}`);
    chart.append(
      svg(
        "text",
        {
          x: Math.min(W - half, Math.max(half, left + tick.at)),
          y: top + plotH + 18,
          "text-anchor": "middle",
          fill: "var(--dim)",
        },
        tick.label,
      ),
    );
  }
  chart.append(...axes);
  if (yLabel)
    chart.append(
      svg("text", { x: 0, y: 13, fill: "var(--ink)" }, fit(yLabel, W)),
    );
  if (xLabel)
    chart.append(
      svg(
        "text",
        {
          x: left + plotW / 2,
          y: H - 6,
          "text-anchor": "middle",
          fill: "var(--ink)",
        },
        fit(xLabel, plotW),
      ),
    );

  const EDGE = 3;
  const view = svg("svg", {
    x: left - EDGE,
    y: top - EDGE,
    width: plotW + 2 * EDGE,
    height: plotH + 2 * EDGE,
    viewBox: `${-EDGE} ${-EDGE} ${plotW + 2 * EDGE} ${plotH + 2 * EDGE}`,
  });
  chart.append(view);
  for (const area of areas) {
    const [from, to] = [
      Math.max(x.lo, area.from ?? x.lo),
      Math.min(x.hi, area.to ?? x.hi),
    ];
    if (!(to > from)) continue;
    const count = Math.max(2, Math.ceil(((to - from) / x.span) * plotW));
    const edge = (fn) =>
      Array.from({ length: count + 1 }, (_, i) => {
        const at = from + ((to - from) * i) / count;
        const value = typeof fn === "function" ? fn(at) : fn;
        const px = Math.max(-1e4, Math.min(1e4, y.at(value)));
        return `${x.at(at).toFixed(1)} ${px.toFixed(1)}`;
      });
    const outline = [...edge(area.fn), ...edge(area.base ?? 0).reverse()];
    if (outline.some((p) => p.includes("NaN"))) continue;
    view.append(
      svg("path", {
        d: "M" + outline.join("L") + "z",
        fill: color(area.color ?? 1),
        "fill-opacity": 0.24,
      }),
    );
  }
  for (const [x0, x1, height, c] of bars) {
    const [a, b] = [y.at(0), y.at(height)];
    const paint = color(c ?? 1);
    view.append(
      svg("rect", {
        x: x.at(x0) + 0.5,
        y: Math.min(a, b),
        width: Math.max(0.5, x.at(x1) - x.at(x0) - 1),
        height: Math.abs(b - a),
        fill: paint,
        "fill-opacity": 0.45,
        stroke: paint,
      }),
    );
  }
  const segments = [];
  const limit = (n) => Math.max(-1e150, Math.min(1e150, n));
  const toPixels = (p) => [limit(x.at(p[0])), limit(y.at(p[1]))];
  const place = (p) => ({
    pixel: p,
    text: `${+p[0].toFixed(2)},${+p[1].toFixed(2)}`,
    shifted: [p[0] + left, p[1] + top],
  });
  const bounds = [-8, -8, plotW + 8, plotH + 8];
  for (const line of styled) {
    let d = "";
    for (const run of line.fn ? trace(line.fn) : split(line.points)) {
      let end = null;
      let a = null;
      let last = null;
      for (const p of run) {
        const b = toPixels(p);
        const part = a && clip(a, b, bounds);
        a = b;
        if (!part) continue;
        const from = last?.pixel === part[0] ? last : place(part[0]);
        const to = place(part[1]);
        last = to;
        if (from.text === to.text) continue;
        if (end !== from.text) d += "M" + from.text;
        d += "L" + to.text;
        end = to.text;
        segments.push([from.shifted, to.shifted]);
      }
    }
    view.append(
      svg("path", {
        d,
        fill: "none",
        stroke: line.stroke,
        "stroke-width": 2,
        "stroke-linejoin": "round",
        "stroke-linecap": line.dash ? "butt" : "round",
        "stroke-dasharray": line.dash ? "6 5" : "none",
      }),
    );
  }

  for (const mark of marks)
    chart.append(
      svg("circle", {
        cx: mark.at[0],
        cy: mark.at[1],
        r: mark.open ? 4 : 5,
        fill: mark.open ? "var(--paper)" : mark.color,
        stroke: mark.open ? mark.color : "var(--paper)",
        "stroke-width": 2,
      }),
    );

  for (const [px, py, label, c] of edges) {
    const up = py > y.hi;
    const paint = color(c ?? 1);
    const cx = left + x.at(px);
    const cy = up ? top + 2 : top + plotH - 2;
    const s = up ? 1 : -1;
    const text = fit(
      `${label == null ? "" : label + " "}${up ? "↑" : "↓"} ${String(Number(py.toPrecision(3))).replace("-", "−")}`,
      plotW - 4,
    );
    const w = textWidth(text);
    chart.append(
      svg("path", { d: `M${cx} ${cy}l6 ${10 * s}h-12z`, fill: paint }),
      svg(
        "text",
        {
          x: cx + 10 + w > left + plotW ? cx - 10 - w : cx + 10,
          y: cy + (up ? 11 : -3),
          fill: "var(--ink)",
          stroke: "var(--paper)",
          "stroke-width": 4,
          "paint-order": "stroke",
        },
        text,
      ),
    );
  }

  const placed = [];
  const overlap = (a, b) =>
    Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
    Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  for (const mark of marks) {
    if (!mark.label) continue;
    const text = fit(mark.label, plotW - 4);
    const w = textWidth(text);
    const [cx, cy] = mark.at;
    let best = null;
    for (const [dx, dy] of [
      [1, -1],
      [-1, -1],
      [1, 1],
      [-1, 1],
      [0, -1.6],
      [0, 1.6],
      [1.6, 0],
      [-1.6, 0],
    ]) {
      const wantX = cx + dx * 7 + ((dx > 0) - (dx < 0) - 1) * (w / 2);
      const wantY = cy + dy * 13 - 8;
      const l = Math.min(left + plotW - w - 2, Math.max(left + 2, wantX));
      const t = Math.min(top + plotH - 16, Math.max(top, wantY));
      const box = [l, t, l + w, t + 16];
      let cost = Math.abs(l - wantX) + Math.abs(t - wantY);
      for (const other of placed) cost += overlap(box, other) * 10;
      for (const { at } of marks)
        cost += overlap(box, [at[0] - 6, at[1] - 6, at[0] + 6, at[1] + 6]) * 10;
      for (const [a, b] of segments) {
        const hit = clip(a, b, box);
        if (hit)
          cost += Math.hypot(hit[1][0] - hit[0][0], hit[1][1] - hit[0][1]);
      }
      if (!best || cost < best.cost) best = { cost, box };
      if (cost === 0) break;
    }
    placed.push(best.box);
    chart.append(
      svg(
        "text",
        {
          x: best.box[0],
          y: best.box[1] + 12,
          fill: "var(--ink)",
          stroke: "var(--paper)",
          "stroke-width": 4,
          "stroke-linejoin": "round",
          "paint-order": "stroke",
        },
        text,
      ),
    );
  }

  const root = document.createElement("div");
  root.className = "plot";
  // How much of the width no line has reached yet, for the check sheet.
  const [start, finish] = options.x;
  const reach = (options.lines ?? []).map(({ points }) =>
    points ? Math.max(start, ...points.map((p) => p?.[0]).filter(Number.isFinite)) : finish,
  );
  if (reach.length) root.dataset.blank = ((finish - Math.max(...reach)) / (finish - start)).toFixed(2);
  const named = [
    ...styled,
    ...areas.map((area) => ({ ...area, block: true, stroke: color(area.color ?? 1) })),
    ...(options.barLabels ?? []).map(([label, c]) => ({
      label,
      block: true,
      stroke: color(c ?? 1),
    })),
  ].filter((line) => line.label);
  // One line named like its axis needs no key.
  const plain = named.length === 1 && String(options.yLabel ?? "").startsWith(named[0].label);
  if (named.length && !plain) {
    const legend = document.createElement("div");
    legend.className = "plot-names";
    Object.assign(legend.style, {
      display: "flex",
      flexWrap: "wrap",
      gap: "2px 16px",
      marginBottom: "8px",
      font: FONT,
      lineHeight: "18px",
      color: "var(--ink)",
    });
    for (const line of named) {
      const item = document.createElement("span");
      Object.assign(item.style, {
        display: "flex",
        gap: "6px",
        minWidth: "0",
        overflowWrap: "anywhere",
      });
      const key = svg("svg", { width: 22, height: 18, "aria-hidden": "true" });
      key.style.flex = "none";
      key.append(
        svg("path", {
          d: "M1 9H21",
          stroke: line.stroke,
          "stroke-width": line.block ? 9 : 2,
          "stroke-opacity": line.block ? 0.45 : 1,
          "stroke-dasharray": line.dash ? "5 3" : "none",
        }),
      );
      const text = document.createElement("span");
      text.style.minWidth = "0";
      text.textContent = line.label;
      item.append(key, text);
      legend.append(item);
    }
    root.append(legend);
  }
  root.append(chart);
  return root;
}
