function network(options, width) {
  const { svg, color, tint, textWidth, number } = kit;
  const { directed = true, row = false, place, at = {} } = options;
  const BIG = "600 14px system-ui, sans-serif";
  const SMALL = "600 12px system-ui, sans-serif";
  const W = Math.max(200, Math.floor(width) || 0);
  const H = 34;

  const byId = new Map();
  const nodes = (options.nodes ?? []).map((source) => {
    const [id, name, paint, under] = Array.isArray(source) ? source : [source];
    const label = typeof (name ?? id) === "number" ? number(name ?? id) : String(name ?? id);
    const note = under == null ? "" : String(under);
    const node = {
      id: String(id),
      label,
      note,
      paint: color(paint, "network: node color"),
      w: Math.max(36, textWidth(label, BIG) + 20),
      tags: [],
    };
    if (byId.has(node.id)) throw new Error(`network: duplicate node "${id}"`);
    byId.set(node.id, node);
    return node;
  });
  if (!nodes.length) throw new TypeError("network: give nodes:[[id, label, color, note], …]");
  if (nodes.length > 30) throw new RangeError("network: show at most 30 nodes");
  const find = (id, where) => {
    const node = byId.get(String(id));
    if (!node) throw new Error(`network: unknown node "${id}" in ${where}`);
    return node;
  };
  for (const [name, id] of Object.entries(at)) if (id != null) find(id, "at").tags.push(name);
  const edges = (options.edges ?? []).map(([a, b, label, paint, dash]) => ({
    a: find(a, "edges"),
    b: find(b, "edges"),
    label: label == null ? "" : typeof label === "number" ? number(label) : String(label),
    paint: color(paint, "network: edge color"),
    dash,
  }));
  const size = new Map(nodes.map((n, i) => [n, i]));
  const links = [
    ...new Set(
      edges
        .filter(({ a, b }) => a !== b)
        .map(({ a, b }) => [size.get(a), size.get(b)].sort((x, y) => x - y).join()),
    ),
  ].map((key) => key.split(",").map(Number));

  function spread() {
    const n = nodes.length;
    if (n === 1) return [[0, 0]];
    const far = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
    );
    for (const [a, b] of links) far[a][b] = far[b][a] = 1;
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) far[i][j] = Math.min(far[i][j], far[i][k] + far[k][j]);
    const apart = 1 + Math.max(1, ...far.flat().filter(Number.isFinite)) / 2;
    for (const line of far) line.forEach((d, j) => (line[j] = Number.isFinite(d) ? d : apart));
    const crosses = ([p, q], [r, s]) => {
      const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
      return side(p, q, r) !== side(p, q, s) && side(r, s, p) !== side(r, s, q);
    };
    const room = (W - 90) / 330;
    const cost = (spots) => {
      let total = 0;
      links.forEach(([a, b], i) => {
        for (const [c, d] of links.slice(i + 1))
          if (![a, b].includes(c) && ![a, b].includes(d) && crosses([spots[a], spots[b]], [spots[c], spots[d]]))
            total += 6;
        spots.forEach((spot, k) => {
          if (k !== a && k !== b) total += 5 * Math.max(0, 0.45 - gap(spot, spots[a], spots[b])) ** 0.5;
        });
      });
      const [wide, tall] = [0, 1].map(
        (axis) => Math.max(...spots.map((s) => s[axis])) - Math.min(...spots.map((s) => s[axis])),
      );
      return total + 1.5 * Math.max(0, tall / room - wide) + 0.6 * tall + spots[0][0] * 0.4 + spots[0][1] * 0.3;
    };
    const chance = random(7);
    let best;
    for (let round = 0; round < 24; round++) {
      let spots = nodes.map((_, i) =>
        round
          ? [chance() * 3 - 1.5, chance() * 3 - 1.5]
          : [-Math.cos((2 * Math.PI * i) / n), -Math.sin((2 * Math.PI * i) / n)],
      );
      for (let turn = 0; turn < 70; turn++)
        for (let i = 0; i < n; i++) {
          let [x, y, sum] = [0, 0, 0];
          for (let j = 0; j < n; j++) {
            if (i === j) continue;
            const [dx, dy] = [spots[i][0] - spots[j][0], spots[i][1] - spots[j][1]];
            const long = Math.hypot(dx, dy) || 1e-6;
            const weight = far[i][j] ** -2;
            x += weight * (spots[j][0] + (dx * far[i][j]) / long);
            y += weight * (spots[j][1] + (dy * far[i][j]) / long);
            sum += weight;
          }
          spots[i] = [x / sum, y / sum];
        }
      for (let step = 0; step < 24; step++) {
        const [c, s] = [Math.cos((step * Math.PI) / 12), Math.sin((step * Math.PI) / 12)];
        for (const flip of [1, -1]) {
          const turned = spots.map(([x, y]) => [x * c - y * s, (x * s + y * c) * flip]);
          const price = cost(turned);
          if (!best || price < best.price - 1e-6) best = { price, spots: turned };
        }
      }
    }
    return best.spots;
  }

  function gap([x, y], [x1, y1], [x2, y2]) {
    const long = (x2 - x1) ** 2 + (y2 - y1) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / long));
    return Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1));
  }

  const widest = Math.max(...nodes.map((n) => n.w));
  const spare = edges.some((e) => e.label) ? 26 + Math.max(...edges.map((e) => textWidth(e.label, SMALL))) : 26;
  if (row) {
    const all = nodes.reduce((sum, n) => sum + n.w, 0);
    const between = Math.max(spare, Math.min(72, (W - 8 - all) / Math.max(1, nodes.length - 1)));
    let x = 4;
    for (const node of nodes) {
      node.x = x + node.w / 2;
      node.y = 0;
      x += node.w + between;
    }
  } else {
    let spots;
    let upright = false;
    if (place)
      spots = nodes.map((node) => {
        const spot = place[node.id];
        if (!spot?.every?.(Number.isFinite))
          throw new Error(`network: place needs [column, row] for "${node.id}"`);
        return spot;
      });
    else {
      const memo = (network.memo ??= new Map());
      const key = JSON.stringify([W, nodes.map((n) => n.id), links]);
      if (!memo.has(key)) memo.set(key, spread());
      spots = memo.get(key);
    }
    // On a phone, words on a level edge need room between its nodes. If they lack it, turn the graph upright.
    if (W < 480) {
      const across = Math.max(...spots.map((s) => s[0])) - Math.min(...spots.map((s) => s[0]));
      const down = Math.max(...spots.map((s) => s[1])) - Math.min(...spots.map((s) => s[1]));
      const unit = Math.min(150, (W - widest - 12) / (across || 1));
      const squeezed = edges.some(({ a, b, label }) => {
        const [p, q] = [spots[size.get(a)], spots[size.get(b)]];
        const flat = Math.abs(p[1] - q[1]) < 0.3 * Math.abs(p[0] - q[0]);
        return label && flat && Math.abs(p[0] - q[0]) * unit < (a.w + b.w) / 2 + textWidth(label, SMALL) + 16;
      });
      if (squeezed && down < across) {
        spots = spots.map(([x, y]) => [y, x]);
        upright = true;
      }
    }
    const low = [0, 1].map((axis) => Math.min(...spots.map((s) => s[axis])));
    const span = [0, 1].map((axis) => Math.max(...spots.map((s) => s[axis])) - low[axis]);
    const stretch = span[0] ? Math.min(place ? 150 : 140, (W - widest - 12) / span[0]) : 0;
    const rise = upright ? 66 : Math.min(place ? 92 : 104, Math.max(76, stretch || 92));
    nodes.forEach((node, i) => {
      node.x = (spots[i][0] - low[0]) * stretch + widest / 2 + 4;
      node.y = (spots[i][1] - low[1]) * rise;
    });
  }

  const boxOf = (n, pad = 0) => [n.x - n.w / 2 - pad, n.y - H / 2 - pad, n.x + n.w / 2 + pad, n.y + H / 2 + pad];
  const inside = ([x, y], [l, t, r, b]) => x > l && x < r && y > t && y < b;
  const share = new Map();
  for (const edge of edges) {
    const key = [size.get(edge.a), size.get(edge.b)].sort((x, y) => x - y).join();
    if (!share.has(key)) share.set(key, []);
    share.get(key).push(edge);
  }
  const extent = [Infinity, Infinity, -Infinity, -Infinity];
  const grow = (l, t, r, b) => {
    extent[0] = Math.min(extent[0], l);
    extent[1] = Math.min(extent[1], t);
    extent[2] = Math.max(extent[2], r);
    extent[3] = Math.max(extent[3], b);
  };
  for (const node of nodes) grow(...boxOf(node, 2));

  function trace(edge, bend) {
    const { a, b } = edge;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = Math.hypot(dx, dy) || 1;
    const control = [(a.x + b.x) / 2 + (dy / long) * bend * 2, (a.y + b.y) / 2 - (dx / long) * bend * 2];
    const points = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const p = [0, 1].map(
        (k) =>
          (1 - t) ** 2 * [a.x, a.y][k] + 2 * t * (1 - t) * control[k] + t ** 2 * [b.x, b.y][k],
      );
      if (!inside(p, boxOf(a, 2)) && !inside(p, boxOf(b, 3))) points.push(p);
    }
    return points;
  }
  for (const group of share.values())
    group.forEach((edge, i) => {
      if (edge.a === edge.b) return;
      const forward = size.get(edge.a) < size.get(edge.b) ? 1 : -1;
      const lane = (i - (group.length - 1) / 2) * 22;
      const twoWay = group.some((other) => other.a !== group[0].a);
      const base = twoWay && group.length === 2 ? 10 : lane * forward;
      const others = nodes.filter((n) => n !== edge.a && n !== edge.b);
      const hits = (bend) =>
        trace(edge, bend).filter((p) => others.some((n) => inside(p, boxOf(n, 6)))).length;
      const tries = [base, ...[34, 48, 64, 84, 110].flatMap((d) => (row ? [d] : [d, -d]))];
      const bend = tries.find((d) => !hits(d)) ?? base;
      edge.points = trace(edge, bend);
      if (edge.points.length < 2) edge.points = [[edge.a.x, edge.a.y], [edge.b.x, edge.b.y]];
    });

  const inks = [];
  const taken = nodes.map((n) => boxOf(n, 3));
  const clash = (a, b) =>
    Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
    Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const crowding = (box) => {
    let price = Math.max(0, 2 - box[0], box[2] - W + 2) * 40;
    for (const other of taken) price += 2 * clash(box, other);
    // Lines and arrowheads have width, so touching the edge of the words counts too.
    const near = [box[0] - 5, box[1] - 4, box[2] + 5, box[3] + 4];
    for (const p of inks) price += inside(p, box) ? 20 : inside(p, near) ? 9 : 0;
    return price;
  };
  const cheapest = (list) => list.reduce((best, next) => (next.price < best.price ? next : best));
  const lay = (points) => {
    for (const [x, y] of points) {
      grow(x - 5, y - 5, x + 5, y + 5);
      inks.push([x, y]);
    }
  };
  for (const edge of edges) if (edge.points) lay(edge.points);
  const hang = [];
  for (const node of nodes) {
    if (!node.note) continue;
    const font = "13px system-ui, sans-serif";
    const wide = textWidth(node.note, font) / 2 + 2;
    const spot = cheapest(
      [
        [0, H / 2 + 11],
        [0, -H / 2 - 11],
        [node.w / 2 + wide + 3, 0],
        [-node.w / 2 - wide - 3, 0],
      ].map(([dx, dy], i) => {
        const [x, y] = [node.x + dx, node.y + dy];
        const box = [x - wide, y - 8, x + wide, y + 8];
        return { x, y, box, price: crowding(box) + i * 8 };
      }),
    );
    node.below = spot.y > node.y;
    taken.push(spot.box);
    grow(...spot.box);
    hang.push({ words: node.note, x: spot.x, y: spot.y, paint: "var(--ink)", font });
  }
  for (const edge of edges) {
    if (edge.points) continue;
    const { x, y, w } = edge.a;
    const { points, box } = cheapest(
      [[0, -1], [1, 0], [-1, 0], [0, 1]].map(([dx, dy], i) => {
        const [cx, cy] = [x + dx * (w / 2 + 11), y + dy * (H / 2 + 11)];
        const turn = Math.atan2(dy, dx);
        const points = Array.from({ length: 25 }, (_, k) => {
          const angle = turn - 2.3 + (4.6 * k) / 24;
          return [cx + 13 * Math.cos(angle), cy + 13 * Math.sin(angle)];
        });
        const box = [cx - 13, cy - 13, cx + 13, cy + 13].map((n, k) => n + (k % 2 ? dy : dx) * 6);
        return { points, box, price: crowding(box) + i };
      }),
    );
    edge.points = points;
    taken.push(box);
    lay(points);
  }
  for (const node of nodes) {
    if (!node.tags.length) continue;
    const name = node.tags.join(", ");
    const font = "600 13px system-ui, sans-serif";
    const wide = textWidth(name + " ↓", font) / 2 + 2;
    const under = H / 2 + (node.below ? 28 : 12);
    const spot = cheapest(
      [
        [0, -H / 2 - 12, `${name} ↓`],
        [0, under, `↑ ${name}`],
        [-node.w / 2 - wide - 3, 0, `${name} →`],
        [node.w / 2 + wide + 3, 0, `← ${name}`],
        [node.w / 2 + wide * 0.5, -H / 2 - 12, `↙ ${name}`],
        [-node.w / 2 - wide * 0.5, -H / 2 - 12, `${name} ↘`],
        [node.w / 2 + wide * 0.5, under, `↖ ${name}`],
        [-node.w / 2 - wide * 0.5, under, `${name} ↗`],
      ].map(([dx, dy, words], i) => {
        const [x, y] = [node.x + dx, node.y + dy];
        const box = [x - wide, y - 8, x + wide, y + 8];
        return { x, y, words, box, price: crowding(box) + i * 8 };
      }),
    );
    taken.push(spot.box);
    grow(...spot.box);
    hang.push({ ...spot, paint: "var(--c1)", font });
  }
  for (const edge of edges) {
    if (!edge.label) continue;
    const wide = textWidth(edge.label, SMALL) / 2 + 2;
    let best;
    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
      const i = Math.round((edge.points.length - 1) * t);
      const [x, y] = edge.points[i];
      const [p, q] = [edge.points[Math.max(0, i - 1)], edge.points[Math.min(edge.points.length - 1, i + 1)]];
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const [nx, ny] = [(q[1] - p[1]) / long, -(q[0] - p[0]) / long];
      for (const side of [1, -1]) {
        const reach = Math.abs(nx) * wide + Math.abs(ny) * 8 + 4;
        const [cx, cy] = [x + nx * reach * side, y + ny * reach * side];
        const box = [cx - wide, cy - 8, cx + wide, cy + 8];
        const price = Math.abs(t - 0.5) * 60 + (side < 0 ? 6 : 0) + crowding(box);
        if (!best || price < best.price) best = { price, box, cx, cy };
      }
    }
    taken.push(best.box);
    grow(...best.box);
    hang.push({ words: edge.label, x: best.cx, y: best.cy, paint: edge.paint ?? "var(--ink)", font: SMALL });
  }

  const reach = kit.keep(null);
  const mine = JSON.stringify([W, nodes.map((n) => [n.id, n.x, n.y])]);
  const [top, bottom] =
    reach.value?.mine === mine
      ? [Math.min(reach.value.top, extent[1]), Math.max(reach.value.bottom, extent[3])]
      : [extent[1], extent[3]];
  reach.store({ mine, top, bottom });
  const left = Math.min(0, extent[0] - 2);
  const w = Math.max(...nodes.map((n) => n.x + n.w / 2 + 4), extent[2] + 2) - left;
  const h = bottom - top + 4;
  const chart = svg("svg", {
    width: w,
    height: h,
    viewBox: `${left} ${top - 2} ${w} ${h}`,
    role: "img",
    "aria-label":
      options.aria ||
      `Network: ${edges.map((e) => `${e.a.label} to ${e.b.label}`).join(", ")}`.slice(0, 400),
    "font-family": "system-ui, sans-serif",
  });
  chart.style.display = "block";
  chart.dataset.graph = "";
  chart.style.margin = "0 auto";
  const quiet = "color-mix(in srgb, var(--ink) 55%, var(--paper))";
  for (const { points, paint, dash } of [...edges].sort((a, b) => Boolean(a.paint) - Boolean(b.paint))) {
    const stroke = paint ?? quiet;
    const thick = paint ? 3 : 1.75;
    let line = points;
    if (directed) {
      const tip = points.at(-1);
      const back = points.findLastIndex((p) => Math.hypot(p[0] - tip[0], p[1] - tip[1]) >= 8);
      const from = points[Math.max(0, back)];
      const long = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1;
      const [ux, uy] = [(tip[0] - from[0]) / long, (tip[1] - from[1]) / long];
      const head = paint ? 11 : 9;
      const [bx, by] = [tip[0] - ux * head, tip[1] - uy * head];
      line = [...points.slice(0, Math.max(1, back + 1)), [bx, by]];
      chart.append(
        svg("path", {
          d: `M${tip}L${bx - uy * head * 0.5} ${by + ux * head * 0.5}L${bx + uy * head * 0.5} ${by - ux * head * 0.5}z`,
          fill: stroke,
        }),
      );
    }
    chart.append(
      svg("path", {
        d: `M${line.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}`,
        fill: "none",
        stroke,
        "stroke-width": thick,
        "stroke-dasharray": dash ? "5 4" : null,
      }),
    );
  }
  for (const node of nodes) {
    const [l, t] = boxOf(node);
    chart.append(
      svg("rect", {
        x: l,
        y: t,
        width: node.w,
        height: H,
        rx: H / 2,
        fill: node.paint ? tint(node.paint, 26) : "var(--soft)",
        stroke: node.paint ?? quiet,
        "stroke-width": node.paint ? 2.5 : 1.25,
      }),
      svg(
        "text",
        {
          x: node.x,
          y: node.y + 0.5,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-size": 14,
          "font-weight": 600,
          fill: "var(--ink)",
        },
        node.label,
      ),
    );
  }
  for (const { words, x, y, paint, font } of hang)
    chart.append(
      svg(
        "text",
        {
          x,
          y,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          fill: paint,
          stroke: "var(--paper)",
          "stroke-width": 4,
          "stroke-linejoin": "round",
          "paint-order": "stroke",
          style: `font: ${font}`,
        },
        words,
      ),
    );
  if (w <= W + 0.5) return chart;
  // Labels at the rim can push a drawing past its room. Shrink it a little before asking for a scroll.
  if (w * 0.74 <= W) {
    chart.setAttribute("width", W);
    chart.setAttribute("height", (h * W) / w);
    return chart;
  }
  const box = kit.el("div", { className: "scroll" }, chart);
  box.tabIndex = 0;
  return box;
}
