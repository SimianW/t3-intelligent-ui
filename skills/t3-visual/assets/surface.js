// A surface z = f(x, y) to turn by hand, next to its contour map.
function surface(options, width) {
  const { el, svg, color, number } = kit;
  const { f } = options;
  if (typeof f !== "function") throw new TypeError("surface: give f:(x, y) => z");
  const x = kit.pair(options.x, "surface: x");
  const y = kit.pair(options.y, "surface: y");
  const N = 30;
  const grid = Array.from({ length: N + 1 }, (_, i) =>
    Array.from({ length: N + 1 }, (_, j) =>
      f(x[0] + ((x[1] - x[0]) * i) / N, y[0] + ((y[1] - y[0]) * j) / N),
    ),
  );
  const finite = grid.flat().filter(Number.isFinite);
  if (!finite.length) throw new RangeError("surface: f has no finite values here");
  const z = options.z
    ? kit.pair(options.z, "surface: z")
    : [Math.min(...finite), Math.max(...finite)];
  if (z[0] === z[1]) z[1] = z[0] + 1;
  const camera = kit.keep({ turn: options.turn ?? -0.6, tilt: options.tilt ?? 0.55 });
  const view = camera.value;
  // Teal is low and violet is high, which leaves colors 1 and 2 to the paths.
  const mix = (t) =>
    t < 0.5
      ? `color-mix(in oklab, var(--c6) ${Math.round((1 - 2 * t) * 80 + 4)}%, var(--paper))`
      : `color-mix(in oklab, var(--c4) ${Math.round((2 * t - 1) * 80 + 4)}%, var(--paper))`;
  // Across zero, the paper color marks zero and both sides share one scale.
  const reach = Math.max(-z[0], z[1]);
  const tint = (value) =>
    mix(
      z[0] < 0 && z[1] > 0
        ? Math.max(0, Math.min(1, 0.5 + value / (2 * reach)))
        : level(value),
    );
  const level = (value) => Math.max(0, Math.min(1, (value - z[0]) / (z[1] - z[0])));
  for (const { color: c } of options.paths ?? [])
    if (c === 4 || c === 6)
      throw new RangeError("surface: colors 4 and 6 show height, so paths take 1, 2, 3 or 5");
  const paths = (options.paths ?? []).map((path, i) => ({
    ...path,
    paint: path.color ? color(path.color, "surface: path color") : ["var(--c2)", "var(--c1)", "var(--c5)"][i % 3],
    points: path.points.filter(([a, b]) => a >= x[0] && a <= x[1] && b >= y[0] && b <= y[1]),
  }));
  const dots = (options.dots ?? []).map(([a, b, label, c]) => ({
    a,
    b,
    label,
    paint: c ? color(c, "surface: dot color") : "var(--ink)",
  }));

  function solid(W) {
    const H = Math.min(320, Math.max(220, W * 0.8));
    const root = svg("svg", {
      width: W,
      height: H,
      viewBox: `0 0 ${W} ${H}`,
      tabindex: 0,
      role: "img",
      "aria-label": `${options.aria || "Surface"}. Drag or use the arrow keys to turn it.`,
      "data-grab": "",
      "font-family": "system-ui, sans-serif",
    });
    root.style.display = "block";
    const size = Math.min(W / 1.6, H / 1.45);

    // Without a chosen angle, start where the surface hides least of the paths.
    if (options.turn == null && !view.set && paths.length) {
      const place = (turn, a, b, c) => {
        const px = (a - x[0]) / (x[1] - x[0]) - 0.5;
        const py = (b - y[0]) / (y[1] - y[0]) - 0.5;
        const pz = (level(c) - 0.5) * 0.75;
        const across = px * Math.cos(turn) - py * Math.sin(turn);
        const away = px * Math.sin(turn) + py * Math.cos(turn);
        return [
          across,
          pz * Math.cos(view.tilt) + away * Math.sin(view.tilt),
          away * Math.cos(view.tilt) - pz * Math.sin(view.tilt),
        ];
      };
      // Each stretch of path counts by its share of the length.
      const some = paths.flatMap(({ points }) => {
        const whole = points
          .slice(1)
          .map(([u, v], i) => Math.hypot(u - points[i][0], v - points[i][1]));
        const total = whole.reduce((sum, n) => sum + n, 0) || 1;
        return whole.map((n, i) => [...points[i + 1], n / total / paths.length]);
      });
      let best = -1;
      // Prefer x to the right, as on the map beside it, unless that hides much
      // more of a path.
      for (const turn of [-0.6, 0.6, -1, 1, 2.5, -2.5]) {
        const need = Math.abs(turn) > 1.5 ? 0.2 : 0.08;
        const nearest = new Map();
        const cell = (u, v) => `${Math.round(u * 24)},${Math.round(v * 24)}`;
        for (let i = 0; i <= N; i++)
          for (let j = 0; j <= N; j++) {
            const [u, v, depth] = place(
              turn,
              x[0] + ((x[1] - x[0]) * i) / N,
              y[0] + ((y[1] - y[0]) * j) / N,
              grid[i][j],
            );
            const key = cell(u, v);
            nearest.set(key, Math.min(nearest.get(key) ?? Infinity, depth));
          }
        const seen = some.reduce((sum, [a, b, share]) => {
          const [u, v, depth] = place(turn, a, b, f(a, b));
          return depth <= (nearest.get(cell(u, v)) ?? Infinity) + 0.05 ? sum + share : sum;
        }, 0);
        if (seen > best + need) {
          best = seen;
          view.turn = turn;
        }
      }
      view.set = true;
    }

    function draw() {
      const [ct, st] = [Math.cos(view.turn), Math.sin(view.turn)];
      const [cp, sp] = [Math.cos(view.tilt), Math.sin(view.tilt)];
      const spot = (a, b, c) => {
        const px = (a - x[0]) / (x[1] - x[0]) - 0.5;
        const py = (b - y[0]) / (y[1] - y[0]) - 0.5;
        const pz = (level(c) - 0.5) * 0.75;
        const across = px * ct - py * st;
        const away = px * st + py * ct;
        return [
          W / 2 + across * size,
          H / 2 - 6 - (pz * cp + away * sp) * size,
          away * cp - pz * sp,
        ];
      };
      const at = (i, j) =>
        spot(x[0] + ((x[1] - x[0]) * i) / N, y[0] + ((y[1] - y[0]) * j) / N, grid[i][j]);
      const spots = grid.map((column, i) => column.map((_, j) => at(i, j)));
      const parts = [];
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
          const values = corners.map(([a, b]) => grid[a][b]);
          if (!values.every(Number.isFinite)) continue;
          if (options.z && values.every((v) => v < z[0] || v > z[1])) continue;
          const ps = corners.map(([a, b]) => spots[a][b]);
          const shade = tint(values.reduce((s, v) => s + v, 0) / 4);
          parts.push([
            ps.reduce((s, p) => s + p[2], 0) / 4,
            svg("path", {
              d: ps.map((p, k) => `${k ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("") + "z",
              fill: shade,
              stroke: "color-mix(in srgb, var(--ink) 22%, transparent)",
              "stroke-width": 0.5,
              "stroke-linejoin": "round",
            }),
          ]);
        }
      const lift = 0.035;
      for (const [n, { points, paint }] of paths.entries())
        for (let k = 1; k < points.length; k++) {
          const [a, b] = [points[k - 1], points[k]].map(([u, v]) => spot(u, v, f(u, v)));
          parts.push([
            Math.min(a[2], b[2]) - lift * (2 + n), // later paths lie on top
            svg("path", {
              d: `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`,
              stroke: paint,
              "stroke-width": 3 + 1.5 * (paths.length - 1 - n),
              "stroke-linecap": "round",
            }),
          ]);
        }
      // Hidden stretches of a path stay faintly visible.
      const ghosts = paths.map(({ points, paint }) =>
        svg("path", {
          d: points.map(([a, b], k) => (k ? "L" : "M") + spot(a, b, f(a, b)).slice(0, 2).join(" ")).join(""),
          stroke: paint,
          "stroke-width": 2,
          "stroke-dasharray": "2 4",
          fill: "none",
          opacity: 0.75,
        }),
      );
      const names = [];
      for (const { a, b, label, paint } of dots) {
        const p = spot(a, b, f(a, b));
        parts.push([
          p[2] - lift * 3,
          svg("circle", { cx: p[0], cy: p[1], r: 5.5, fill: paint, stroke: "var(--paper)", "stroke-width": 2 }),
        ]);
        names.push({ x: p[0], y: p[1], text: label && String(label) });
      }
      parts.sort((p, q) => q[0] - p[0]);
      // Axes run along the two edges nearest the reader.
      const corner = [
        [x[0], y[0]],
        [x[1], y[0]],
        [x[0], y[1]],
        [x[1], y[1]],
      ].sort((p, q) => spot(...p, z[0])[2] - spot(...q, z[0])[2])[0];
      const center = spot((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z[0]);
      const axes = [
        [[x[0], corner[1]], [x[1], corner[1]], options.xLabel ?? "x", x],
        [[corner[0], y[0]], [corner[0], y[1]], options.yLabel ?? "y", y],
      ].flatMap(([from, to, name, ends]) => {
        const [p, q] = [spot(...from, z[0]), spot(...to, z[0])];
        const push = (v, by) => {
          const [dx, dy] = [v[0] - center[0], v[1] - center[1]];
          const far = Math.hypot(dx, dy) || 1;
          return [v[0] + (dx / far) * by, v[1] + (dy / far) * by + 4];
        };
        const write = (v, value, by, bold) => {
          const [tx, ty] = push(v, by);
          return svg(
            "text",
            {
              x: tx,
              y: ty,
              "text-anchor": "middle",
              "font-size": bold ? 13 : 11,
              "font-weight": bold ? 600 : 400,
              fill: bold ? "var(--ink)" : "var(--dim)",
            },
            value,
          );
        };
        const shift = (v, w, t) => [v[0] + (w[0] - v[0]) * t, v[1] + (w[1] - v[1]) * t];
        return [
          svg("path", { d: `M${p[0]} ${p[1]}L${q[0]} ${q[1]}`, stroke: "var(--dim)" }),
          write(shift(p, q, 0.12), number(ends[0]), 12),
          write(shift(p, q, 0.5), name, 13, true),
          write(shift(p, q, 0.88), number(ends[1]), 12),
        ];
      });
      root.replaceChildren(
        ...axes,
        ...parts.map((p) => p[1]),
        ...ghosts,
        ...kit.labels(
          names,
          [0, 0, W, H],
          paths.map(({ points }) => points.map(([a, b]) => spot(a, b, f(a, b)))),
        ),
      );
    }
    let last;
    root.grab = {
      frame: root,
      begin: (px, py) => (last = [px, py]),
      at: (px, py) => {
        view.turn += (px - last[0]) * 0.01;
        view.tilt = Math.max(0.05, Math.min(1.5, view.tilt + (py - last[1]) * 0.008));
        last = [px, py];
        draw();
      },
    };
    root.addEventListener("keydown", (event) => {
      const go = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[event.key];
      if (!go) return;
      event.preventDefault();
      view.turn += go[0];
      view.tilt = Math.max(0.05, Math.min(1.5, view.tilt + go[1]));
      draw();
    });
    draw();
    return root;
  }

  function map(W) {
    const pad = { l: 34, r: 16, t: 20, b: 34 };
    const w = W - pad.l - pad.r;
    const h = Math.min(300, w * Math.min(1.2, (y[1] - y[0]) / (x[1] - x[0])));
    const H = h + pad.t + pad.b;
    const px = (a) => pad.l + ((a - x[0]) / (x[1] - x[0])) * w;
    const py = (b) => pad.t + ((y[1] - b) / (y[1] - y[0])) * h;
    const root = svg("svg", {
      width: W,
      height: H,
      viewBox: `0 0 ${W} ${H}`,
      role: "img",
      "aria-label": `${options.aria || "Surface"}, seen from above as contour lines`,
      "font-family": "system-ui, sans-serif",
    });
    root.style.display = "block";
    const cw = w / N;
    const ch = h / N;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const value = (grid[i][j] + grid[i + 1][j] + grid[i + 1][j + 1] + grid[i][j + 1]) / 4;
        if (!Number.isFinite(value)) continue;
        root.append(
          svg("rect", {
            x: pad.l + i * cw,
            y: pad.t + h - (j + 1) * ch,
            width: cw + 0.6,
            height: ch + 0.6,
            fill: tint(value),
            opacity: 0.75,
          }),
        );
      }
    const levels = options.levels ?? kit.ticks(z[0], z[1], 9);
    for (const value of levels) {
      let d = "";
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
          const v = c.map(([a, b]) => grid[a][b] - value);
          if (!v.every(Number.isFinite)) continue;
          const at = (a, b) =>
            f(x[0] + ((x[1] - x[0]) * a) / N, y[0] + ((y[1] - y[0]) * b) / N) - value;
          const cuts = [];
          for (let k = 0; k < 4; k++) {
            const m = (k + 1) % 4;
            if (v[k] < 0 === v[m] < 0) continue;
            // Halve the edge until the crossing is exact enough to look smooth.
            const [from, to] = [c[k], c[m]];
            const point = (t) => [
              from[0] + (to[0] - from[0]) * t,
              from[1] + (to[1] - from[1]) * t,
            ];
            let [lo, hi] = [0, 1];
            for (let n = 0; n < 8; n++) {
              const mid = (lo + hi) / 2;
              if (at(...point(mid)) < 0 === v[k] < 0) lo = mid;
              else hi = mid;
            }
            const [a, b] = point((lo + hi) / 2);
            cuts.push([pad.l + a * cw, pad.t + h - b * ch]);
          }
          // Where four lines meet, the middle says which corners belong together.
          if (cuts.length === 4 && at(i + 0.5, j + 0.5) < 0 !== v[0] < 0)
            cuts.push(cuts.shift());
          for (let k = 0; k + 1 < cuts.length; k += 2)
            d += `M${cuts[k].map((n) => n.toFixed(1)).join(" ")}L${cuts[k + 1].map((n) => n.toFixed(1)).join(" ")}`;
        }
      root.append(
        svg("path", { d, stroke: "color-mix(in srgb, var(--ink) 45%, transparent)", "stroke-width": 1, fill: "none" }),
      );
    }
    for (const value of kit.ticks(...x, w / 50))
      root.append(
        svg("text", { x: px(value), y: pad.t + h + 15, "text-anchor": "middle", "font-size": 11, fill: "var(--dim)" }, number(value)),
      );
    for (const value of kit.ticks(...y, h / 40))
      root.append(
        svg("text", { x: pad.l - 5, y: py(value) + 4, "text-anchor": "end", "font-size": 11, fill: "var(--dim)" }, number(value)),
      );
    root.append(
      svg("text", { x: pad.l + w / 2, y: H - 4, "text-anchor": "middle", "font-size": 12, fill: "var(--dim)" }, options.xLabel ?? "x"),
      svg("text", { x: pad.l, y: 13, "text-anchor": "middle", "font-size": 12, fill: "var(--dim)" }, options.yLabel ?? "y"),
    );
    const names = [];
    for (const [n, { points, paint }] of paths.entries()) {
      if (!points.length) continue;
      root.append(
        svg("path", {
          d: points.map(([a, b], k) => `${k ? "L" : "M"}${px(a)} ${py(b)}`).join(""),
          fill: "none",
          stroke: paint,
          "stroke-width": 2.5 + 1.5 * (paths.length - 1 - n),
          "stroke-linejoin": "round",
        }),
      );
      if (points.length < 80)
        for (const [a, b] of points)
          root.append(svg("circle", { cx: px(a), cy: py(b), r: 2.5, fill: paint }));
    }
    for (const { a, b, label, paint } of dots) {
      if (a < x[0] || a > x[1] || b < y[0] || b > y[1]) continue;
      root.append(
        svg("circle", { cx: px(a), cy: py(b), r: 5.5, fill: paint, stroke: "var(--paper)", "stroke-width": 2 }),
      );
      names.push({ x: px(a), y: py(b), text: label && String(label) });
    }
    root.append(...kit.labels(
        names,
        [pad.l, pad.t, pad.l + w, pad.t + h],
        paths.map(({ points }) => points.map(([a, b]) => [px(a), py(b)])),
      ));
    return root;
  }

  const keys = kit.legend(paths.map((p) => ({ label: p.label, color: p.paint })));
  const ramp = el("i", { className: "ramp" });
  ramp.style.background = `linear-gradient(to right, ${[0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((t) => tint(z[0] + (z[1] - z[0]) * t)).join(", ")})`;
  const short = (n) => number(Number(n.toPrecision(3)));
  keys.append(el("span", {}, `${options.zLabel ?? "z"}  ${short(z[0])}`, ramp, short(z[1])));
  return el(
    "div",
    { className: "stack" },
    keys,
    split(width, solid, map),
  );
}
