// A coordinate plane with equal units on both axes.
function plane(options, width) {
  const { svg, color, tint, number } = kit;
  const x = kit.pair(options.x, "plane: x");
  const y = kit.pair(options.y, "plane: y");
  const W = Math.max(160, Math.floor(width) || 0);
  const limit = options.height ?? 380;
  // Numbers stand in a margin, clear of whatever is drawn.
  const [LEFT, FOOT] = [26, 18];
  const unit = Math.min((W - LEFT) / (x[1] - x[0]), limit / (y[1] - y[0]));
  const w = unit * (x[1] - x[0]);
  const h = unit * (y[1] - y[0]);
  const at = ([px, py]) => {
    if (!Number.isFinite(px) || !Number.isFinite(py))
      throw new RangeError("plane: positions must be finite [x, y] pairs");
    return [(px - x[0]) * unit, (y[1] - py) * unit];
  };
  const root = svg("svg", {
    width: w + LEFT,
    height: h + FOOT,
    viewBox: `${-LEFT} 0 ${w + LEFT} ${h + FOOT}`,
    role: "img",
    "aria-label": options.aria || "Coordinate plane",
    "font-family": "system-ui, sans-serif",
  });
  root.style.display = "block";
  root.style.margin = "0 auto";
  const names = [];
  const numbers = [];
  const inked = [];
  const keys = [];
  const label = (point, text, paint, away) => {
    const [lx, ly] = at(point);
    names.push({ x: lx, y: ly, text: text && String(text), color: paint, away });
  };
  const path = (points, close) =>
    points.map((p, i) => (i ? "L" : "M") + at(p).join(" ")).join("") +
    (close ? "z" : "");

  const count = Math.max(4, w / 44);
  const step = kit.ticks(...x, count);
  const gap = step.length > 1 ? step[1] - step[0] : 1;
  const lines = (range) => {
    const out = [];
    for (let i = Math.ceil(range[0] / gap - 1e-9); i * gap <= range[1] + 1e-9; i++)
      out.push(i * gap);
    return out;
  };
  for (const [range, other, flip] of [
    [x, y, false],
    [y, x, true],
  ])
    for (const value of lines(range)) {
      const zero = Math.abs(value) < gap / 1e6;
      const [a, b] = flip
        ? [[other[0], value], [other[1], value]]
        : [[value, other[0]], [value, other[1]]];
      root.append(
        svg("path", {
          d: path([a, b]),
          stroke: zero ? "var(--dim)" : "var(--line)",
          "stroke-width": zero ? 1.25 : 1,
        }),
      );
      const [tx, ty] = at(flip ? [x[0], value] : [value, y[0]]);
      if (flip ? ty < 5 || ty > h - 2 : tx < 4 || tx > w - 4) continue;
      numbers.push(
        svg(
          "text",
          {
            x: flip ? -5 : tx,
            y: flip ? ty + 4 : h + 14,
            "text-anchor": flip ? "end" : "middle",
            "font-size": 11,
            fill: "var(--dim)",
          },
          number(Number(value.toPrecision(6))),
        ),
      );
    }

  const matrix = options.matrix;
  if (matrix) {
    if (
      matrix.length !== 2 ||
      !matrix.every((row) => row.length === 2 && row.every(Number.isFinite))
    )
      throw new TypeError("plane: matrix must be [[a, b], [c, d]]");
    const map = ([px, py]) => [
      matrix[0][0] * px + matrix[0][1] * py,
      matrix[1][0] * px + matrix[1][1] * py,
    ];
    const reach = Math.ceil(
      Math.max(...x.map(Math.abs), ...y.map(Math.abs)) / gap,
    );
    const clip = `plane-${Math.random().toString(36).slice(2)}`;
    root.append(
      svg("clipPath", { id: clip }, svg("rect", { width: w, height: h })),
    );
    const mesh = svg("g", {
      "clip-path": `url(#${clip})`,
      stroke: "var(--c1)",
      "stroke-opacity": 0.3,
      "stroke-width": 1,
    });
    for (let i = -reach; i <= reach; i++)
      for (const ends of [
        [[i * gap, -reach * gap], [i * gap, reach * gap]],
        [[-reach * gap, i * gap], [reach * gap, i * gap]],
      ])
        mesh.append(
          svg("path", {
            d: path(ends.map(map)),
            "stroke-width": i === 0 ? 2 : 1,
          }),
        );
    root.append(mesh);
  }

  for (const shape of options.shapes ?? []) {
    const { points, dash } = shape;
    const paint = color(shape.color ?? 1, "plane: shape color");
    inked.push([...points, points[0]].map(at));
    root.append(
      svg("path", {
        d: path(points, true),
        fill: paint,
        "fill-opacity": dash ? 0.06 : 0.2,
        stroke: paint,
        "stroke-width": 2,
        "stroke-linejoin": "round",
        "stroke-dasharray": dash ? "5 4" : null,
      }),
    );
    if (shape.label) {
      const middle = [0, 1].map(
        (i) => points.reduce((sum, p) => sum + p[i], 0) / points.length,
      );
      const [mx, my] = at(middle);
      const wide = kit.textWidth(shape.label, "600 13px system-ui, sans-serif");
      const xs = points.map((p) => at(p)[0]);
      if (wide + 8 < (Math.max(...xs) - Math.min(...xs)) * 0.7)
        names.push({ x: mx, y: my + 11, text: String(shape.label), color: paint, away: [0, -1] });
      else keys.push({ label: shape.label, color: paint, dash });
    }
  }
  for (const [cx, cy, r, text, c] of options.circles ?? []) {
    const [px, py] = at([cx, cy]);
    const paint = color(c ?? 1, "plane: circle color");
    root.append(
      svg("circle", { cx: px, cy: py, r: r * unit, fill: "none", stroke: paint, "stroke-width": 2 }),
    );
    label([cx + r * Math.SQRT1_2, cy + r * Math.SQRT1_2], text, paint);
  }
  for (const line of options.lines ?? []) {
    const paint = color(line.color ?? 1, "plane: line color");
    inked.push(line.points.map(at));
    root.append(
      svg("path", {
        d: path(line.points),
        fill: "none",
        stroke: paint,
        "stroke-width": 2,
        "stroke-linejoin": "round",
        "stroke-dasharray": line.dash ? "5 4" : null,
      }),
    );
    if (line.label) keys.push({ label: line.label, color: paint, dash: line.dash });
  }
  (options.vectors ?? []).forEach(([vx, vy, text, c, fromX = 0, fromY = 0], i) => {
    const paint = color(c ?? (i % 6) + 1, "plane: vector color");
    const end = [fromX + vx, fromY + vy];
    root.append(kit.arrow(...at([fromX, fromY]), ...at(end), paint));
    inked.push([at([fromX, fromY]), at(end)]);
    label(end, text, paint, [Math.sign(vx) || 1, -Math.sign(vy) || -1]);
  });
  for (const [px, py, text, c, open] of options.dots ?? []) {
    const paint = color(c ?? 1, "plane: dot color");
    const [cx, cy] = at([px, py]);
    root.append(
      svg("circle", {
        cx,
        cy,
        r: 5,
        fill: open ? "var(--paper)" : paint,
        stroke: open ? paint : "var(--paper)",
        "stroke-width": 2,
      }),
    );
    label([px, py], text, paint);
  }
  root.append(...numbers);
  root.append(...kit.labels(names, [0, 0, w, h], inked));

  for (const value of options.drag ?? []) {
    const { grab } = value;
    if (!grab) throw new TypeError("plane: drag needs values made by point()");
    const [cx, cy] = at(value);
    const handle = svg("g", { "data-grab": "", tabindex: 0, role: "button" });
    handle.setAttribute("aria-label", `Move (${value.map(number).join(", ")})`);
    handle.append(
      svg("circle", { cx, cy, r: 18, fill: "transparent" }),
      svg("circle", {
        cx,
        cy,
        r: 8,
        fill: tint("var(--ink)", 12),
        stroke: "var(--ink)",
        "stroke-width": 2,
      }),
    );
    const clamp = (n, [lo, hi]) => Math.max(lo, Math.min(hi, n));
    const move = (nx, ny) => grab.move(clamp(nx, x), clamp(ny, y));
    handle.grab = {
      frame: root,
      at: (px, py) => move((px - LEFT) / unit + x[0], y[1] - py / unit),
    };
    handle.addEventListener("keydown", (event) => {
      const go = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, 1],
        ArrowDown: [0, -1],
      }[event.key];
      if (!go) return;
      event.preventDefault();
      const size = Math.max(grab.step, gap / 10);
      move(value[0] + go[0] * size, value[1] + go[1] * size);
    });
    root.append(handle);
  }
  if (!keys.length) return root;
  return kit.el("div", { className: "stack" }, kit.legend(keys), root);
}
