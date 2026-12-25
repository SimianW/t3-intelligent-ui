function modules(options, width) {
  const { el, svg, color, tint, rich } = kit;
  const W = Math.max(200, Math.floor(width) || 0);
  const files = new Map();
  const groups = (options.groups ?? []).map(([name, list]) => ({
    name: String(name),
    files: list.map(([id, about = "", source]) => {
      if (files.has(id)) throw new Error(`modules: "${id}" appears twice; use a longer name`);
      const file = { id: String(id), about, source, uses: [], users: [], group: name };
      files.set(file.id, file);
      return file;
    }),
  }));
  if (!files.size) throw new TypeError("modules: give groups:[[folder, [[file, about, source], …]], …]");
  const brief = (file) => (/ \/ /.test(file.id) ? file.id : file.id.split("/").pop());
  const find = (id) => {
    const file = files.get(id);
    if (!file) throw new Error(`modules: unknown file "${id}"`);
    return file;
  };
  const edges = (options.edges ?? []).map(([a, b, label = "", dash]) => {
    const edge = { from: find(a), to: find(b), label: String(label), dash };
    edge.from.uses.push(edge);
    edge.to.users.push(edge);
    return edge;
  });
  const marks = new Map(
    Object.entries(options.marks ?? {}).map(([id, c]) => [find(id), color(c, "modules: mark color")]),
  );
  const state = kit.keep({
    open: options.open ?? null,
    was: options.open ?? null,
    route: options.routes?.length ? 0 : undefined,
  });
  if ((options.open ?? null) !== state.value.was)
    state.store({ ...state.value, open: options.open ?? null, was: options.open ?? null, route: undefined });
  const routes = (options.routes ?? []).map(([name, list]) => ({
    name: String(name),
    files: list.map(find),
  }));
  for (const { name, files: list } of routes)
    list.forEach((file, i) => {
      const linked = (a, b) =>
        a === b || a.uses.some((e) => e.to === b) || b.uses.some((e) => e.to === a);
      if (i && !list.slice(0, i).some((earlier) => linked(earlier, file)))
        throw new Error(
          `modules: route "${name}" reaches ${file.id}, but no edge links it to an earlier file`,
        );
    });
  const route = routes[state.value.route];
  const chosen = state.value.open == null ? null : find(state.value.open);
  const steps = new Map();
  route?.files.forEach((file, i) => steps.set(file, [...(steps.get(file) ?? []), i + 1]));
  // Each stop is reached from the latest earlier stop it is linked to, which may be a hub further back.
  const hops = new Set();
  const returns = new Set();
  route?.files.forEach((file, i) => {
    for (let k = i - 1; k >= 0; k--) {
      const near = route.files[k];
      const found = edges.filter((e) => (e.from === near && e.to === file) || (e.to === near && e.from === file));
      if (!found.length) continue;
      found.forEach((edge) => (hops.add(edge), k < i - 1 && returns.add(edge)));
      break;
    }
  });
  const follows = (edge) => hops.has(edge);

  const reach = new Set();
  const spread = (file) => {
    for (const { from } of file.users)
      if (!reach.has(from) && from !== chosen) {
        reach.add(from);
        spread(from);
      }
  };
  if (chosen) spread(chosen);

  const rank = new Map(groups.map((group) => [group.name, 0]));
  for (let pass = 1; pass < groups.length; pass++)
    for (const { from, to } of edges) {
      const [a, b] = [from.group, to.group].map(String);
      if (a !== b && rank.get(b) <= rank.get(a) && rank.get(a) + 1 < groups.length)
        rank.set(b, rank.get(a) + 1);
    }
  const GAP = 30;
  const chipTall = (file, wide) => {
    const lines = (text, font) => Math.ceil(kit.textWidth(text, font) / Math.max(40, wide - 24));
    const name = file.id.replace(`${file.group}/`, "");
    return 12 + 18 * lines(name, "600 13px monospace") + (file.about ? 16 * lines(file.about, "12px system-ui") : 0);
  };
  const tall = (group, wide, across) => {
    const chip = (wide - 24 - 10 * (across - 1)) / across;
    let sum = 36;
    for (let i = 0; i < group.files.length; i += across)
      sum += Math.max(...group.files.slice(i, i + across).map((file) => chipTall(file, chip))) + 10;
    return sum;
  };
  const ordered = [...groups].sort((a, b) => rank.get(a.name) - rank.get(b.name));

  // Try every way to cut the ordered groups into rows, and give each group as many chip columns as fit.
  function plan(from) {
    if (from === ordered.length) return { price: 0, rows: [] };
    if (plan.memo.has(from)) return plan.memo.get(from);
    let best = null;
    for (let to = from + 1; to <= Math.min(ordered.length, from + 6); to++)
      for (const row of rowsOf(ordered.slice(from, to))) {
        const rest = plan(to);
        const price = row.price + rest.price + (rest.rows.length ? GAP : 0);
        if (!best || price < best.price) best = { price, rows: [row, ...rest.rows] };
      }
    plan.memo.set(from, best);
    return best;
  }
  plan.memo = new Map();

  function rowsOf(list) {
    const levels = [...new Set(list.map((group) => rank.get(group.name)))];
    const out = [];
    const cut = (stacks) => {
      const count = stacks.length;
      const room = W - GAP * (count - 1);
      if (room / count < 150 && count > 1) return;
      const widest = stacks.map((stack) => Math.max(...stack.map((group) => group.files.length)));
      const across = stacks.map(() => 1);
      const longest = stacks.map((stack) =>
        Math.max(
          ...stack.flatMap((group) =>
            group.files.map((file) => kit.textWidth(file.id.replace(`${group.name}/`, ""), "600 13px monospace") + 46),
          ),
        ),
      );
      const measure = () => {
        const sum = across.reduce((a, b) => a + b, 0);
        const widths = across.map((n) => (room * n) / sum);
        const heights = stacks.map((stack, i) =>
          stack.reduce((total, group) => total + tall(group, widths[i], Math.min(across[i], group.files.length)), (stack.length - 1) * 14),
        );
        const high = Math.max(...heights);
        const empty = heights.reduce((total, h, i) => total + ((high - h) * widths[i]) / W, 0);
        const thin = widths.some((w, i) => (w - 14) / across[i] - 10 < longest[i]);
        return { stacks, across: [...across], widths, price: high + 0.5 * empty + (thin ? 1e4 : 0) };
      };
      let best = measure();
      for (let more = 0; more < 8; more++) {
        let step = null;
        for (let i = 0; i < count; i++) {
          if (across[i] >= Math.min(5, widest[i])) continue;
          across[i]++;
          const next = measure();
          if (!step || next.price < step.next.price) step = { i, next };
          across[i]--;
        }
        if (!step) break;
        across[step.i]++;
        if (step.next.price < best.price) best = step.next;
      }
      out.push(best);
    };
    cut(levels.map((level) => list.filter((group) => rank.get(group.name) === level)));
    if (levels.length < list.length) cut(list.map((group) => [group]));
    return out;
  }
  const narrow = W < 480;
  const rows = narrow
    ? [{ stacks: [ordered], across: [2], widths: [W] }]
    : plan(0).rows;
  // Within the rows just chosen, put linked folders near each other so lines cross as few cards as they can.
  const wanted = new Map();
  for (const edge of edges) {
    const pair = [String(edge.from.group), String(edge.to.group)];
    if (pair[0] === pair[1]) continue;
    const routed = routes.some(({ files: list }) => list.includes(edge.from) && list.includes(edge.to));
    wanted.set(pair.join("\n"), (wanted.get(pair.join("\n")) ?? 0) + (routed ? 3 : 1));
  }
  const orders = (list) =>
    list.length < 2 ? [list] : list.flatMap((item, i) => orders(list.filter((_, k) => k !== i)).map((rest) => [item, ...rest]));
  function tangle(plan) {
    const boxes = new Map();
    let y = 0;
    for (const [row, { stacks, across, widths }] of plan.entries()) {
      let x = 0;
      let high = 0;
      stacks.forEach((stack, i) => {
        let down = y;
        for (const group of stack) {
          const h = tall(group, widths[i], Math.min(across[i], group.files.length));
          boxes.set(group.name, { x, y: down, w: widths[i], h, row });
          down += h + 14;
        }
        high = Math.max(high, down - y);
        x += widths[i] + GAP;
      });
      y += high + GAP;
    }
    const middle = (b) => [b.x + b.w / 2, b.y + b.h / 2];
    let price = 0;
    for (const [key, weight] of wanted) {
      const [from, to] = key.split("\n");
      const [p, q] = [middle(boxes.get(from)), middle(boxes.get(to))];
      price += weight * Math.hypot(p[0] - q[0], p[1] - q[1]);
      // People read from left to right, so a caller belongs before what it calls.
      if (q[0] < p[0] - 40 && boxes.get(from).row === boxes.get(to).row) price += weight * 1000;
      for (const [name, b] of boxes) {
        if (name === from || name === to) continue;
        for (let t = 0.05; t < 1; t += 0.05) {
          const [x, yy] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
          if (x > b.x && x < b.x + b.w && yy > b.y && yy < b.y + b.h) price += weight * 40;
        }
      }
    }
    return price;
  }
  if (!narrow && wanted.size)
    for (let pass = 0; pass < 2; pass++)
      rows.forEach((row, r) => {
        if (row.stacks.length > 5) return;
        const spots = row.stacks.map((_, i) => i);
        const stacked = row.stacks.map((stack) => (stack.length <= 4 ? orders(stack) : [stack]));
        let best = { price: tangle(rows), row };
        const tryRow = (next) => {
          const price = tangle(rows.map((old, k) => (k === r ? next : old)));
          if (price < best.price - 1) best = { price, row: next };
        };
        for (const order of orders(spots))
          tryRow({ ...row, stacks: order.map((i) => row.stacks[i]), across: order.map((i) => row.across[i]), widths: order.map((i) => row.widths[i]) });
        const base = best.row;
        base.stacks.forEach((stack, i) => {
          if (stack.length > 4) return;
          for (const order of orders(stack)) tryRow({ ...best.row, stacks: best.row.stacks.map((old, k) => (k === i ? order : old)) });
        });
        rows[r] = best.row;
      });
  const board = el("div", { className: narrow ? "modules narrow" : "modules" });
  const homes = new Map();
  for (const { stacks, across, widths } of rows) {
    const line = el("div", { className: "module-row" });
    line.style.gridTemplateColumns = widths.map((w) => `${Math.floor(w)}px`).join(" ");
    stacks.forEach((stack, i) => {
      const column = el("div", { className: "module-stack" });
      line.append(column);
      for (const group of stack) homes.set(group, { column, across: Math.min(across[i], group.files.length) });
    });
    board.append(line);
  }
  const chips = new Map();
  for (const group of ordered) {
    const box = el("div", { className: "module" }, el("b", {}, group.name));
    if (narrow && group.files.length === 1) box.classList.add("half");
    if (!narrow) box.style.gridTemplateColumns = `repeat(${homes.get(group).across}, minmax(0, 1fr))`;
    for (const file of group.files) {
      const chip = el(
        "button",
        { type: "button", title: file.about },
        el("span", {}, file.id.replace(`${group.name}/`, "")),
      );
      if (file.about) chip.append(el("small", {}, file.about));
      const calls = file.uses.filter((e) => !e.dash);
      for (const edge of narrow ? file.uses.filter((e) => e.dash) : [])
        chip.append(
          el("small", {}, `⇢ ${edge.label || "event"} (${brief(edge.to)})`),
        );
      if (narrow && calls.length)
        chip.append(
          el(
            "small",
            { className: "uses" },
            "→ " + [...new Set(calls.map((e) => brief(e.to)))].join(", "),
          ),
        );
      chip.setAttribute("aria-pressed", String(file === chosen && !route));
      const paint = marks.get(file);
      if (paint) {
        chip.style.background = tint(paint, 20);
        chip.style.borderColor = paint;
      }
      if (file === chosen && !route) chip.classList.add("chosen");
      if (route) {
        if (!steps.has(file)) chip.classList.add("quiet");
        else {
          chip.classList.add("on");
          chip.append(el("i", {}, steps.get(file).join(" · ")));
        }
      } else if (chosen && file !== chosen) {
        const near =
          file.uses.some((e) => e.to === chosen) || chosen.uses.some((e) => e.to === file);
        if (!near && !paint && !reach.has(file)) chip.classList.add("quiet");
      }
      chip.addEventListener("click", () =>
        state.set({ ...state.value, route: undefined, open: file === chosen && !route ? null : file.id }),
      );
      chips.set(file, chip);
      box.append(chip);
    }
    homes.get(group).column.append(box);
  }

  const wires = svg("svg", { "aria-hidden": "true" });
  board.prepend(wires);
  kit.mounted(() => {
    const frame = board.getBoundingClientRect();
    if (!frame.width || narrow) return;
    wires.setAttribute("width", frame.width);
    wires.setAttribute("height", frame.height);
    const box = (file) => {
      const r = chips.get(file).getBoundingClientRect();
      return { l: r.left - frame.left, r: r.right - frame.left, t: r.top - frame.top, b: r.bottom - frame.top };
    };
    // Of the ways to draw a line, take the first that passes behind the fewest other files.
    const clearest = (shapes, from, to) => {
      const others = [...chips.keys()].filter((file) => file !== from && file !== to).map(box);
      const probe = svg("path", {});
      const counted = shapes.map((shape) => {
        probe.setAttribute("d", shape);
        const long = probe.getTotalLength();
        let hits = 0;
        for (let at = 0; at <= long; at += 6) {
          const p = probe.getPointAtLength(at);
          if (others.some((b) => p.x > b.l - 2 && p.x < b.r + 2 && p.y > b.t - 2 && p.y < b.b + 2)) hits++;
        }
        return { shape, hits };
      });
      return counted.reduce((best, next) => (next.hits < best.hits ? next : best)).shape;
    };
    const line = (file) => chips.get(file).closest(".module-row");
    const level = (a, b) => line(a) === line(b);
    const lit = (e) => (route ? follows(e) : e.from === chosen || e.to === chosen);
    const sorted = [...edges].sort((a, b) => Number(lit(a)) - Number(lit(b)));
    let lane = 0;
    for (const edge of sorted) {
      const { from, to } = edge;
      if (from === to) continue;
      const hot = lit(edge);
      if (route && !hot) continue;
      const far = !hot && (route || chosen) && !(!route && reach.has(from) && (reach.has(to) || to === chosen));
      const paint = route ? (hot ? "var(--c1)" : "var(--dim)") : to === chosen ? "var(--c2)" : from === chosen ? "var(--c1)" : "color-mix(in srgb, var(--ink) 60%, var(--paper))";
      const [a, b] = [box(from), box(to)];
      let d;
      let tip;
      let turn;
      const [ax, bx] = [(a.l + a.r) / 2, (b.l + b.r) / 2];
      const across = [Math.min(ax, bx), Math.max(ax, bx)];
      const blocked =
        Math.abs(a.t - b.t) < 12 &&
        [...chips.keys()].some((file) => {
          if (file === from || file === to) return false;
          const c = box(file);
          return c.l > across[0] && c.r < across[1] && c.t < a.b && c.b > a.t;
        });
      if (blocked) {
        const low = Math.max(a.b, b.b) + 16;
        d = `M${ax} ${a.b}C${ax} ${low + 8} ${bx} ${low + 8} ${bx} ${b.b + 7}`;
        tip = [bx, b.b];
        turn = -90;
      } else if (b.t > a.b + 24 && Math.abs(ax - bx) > 8 && !level(from, to)) {
        const bend = (b.t - a.b) / 2;
        const turnAt = (y) => {
          const s = Math.sign(bx - ax) * Math.min(10, Math.abs(bx - ax) / 2);
          return `M${ax} ${a.b}V${y - 10}Q${ax} ${y} ${ax + s} ${y}H${bx - s}Q${bx} ${y} ${bx} ${y + 10}V${b.t - 7}`;
        };
        d = clearest(
          [
            `M${ax} ${a.b}C${ax} ${a.b + bend} ${bx} ${b.t - bend} ${bx} ${b.t - 7}`,
            ...(bend > 14 ? [turnAt(b.t - 22), turnAt(a.b + 22)] : []),
          ],
          from,
          to,
        );
        tip = [bx, b.t];
        turn = 90;
      } else if (b.l > a.r + 8 || a.l > b.r + 8) {
        const right = b.l > a.r;
        const [sx, tx] = right ? [a.r, b.l] : [a.l, b.r];
        const [sy, ty] = [(a.t + a.b) / 2, (b.t + b.b) / 2];
        const bend = Math.max(14, Math.abs(tx - sx) / 2) * (right ? 1 : -1);
        const way = right ? 1 : -1;
        const turnAt = (x) => {
          const s = Math.sign(ty - sy) * Math.min(10, Math.abs(ty - sy) / 2);
          return `M${sx} ${sy}H${x - 10 * way}Q${x} ${sy} ${x} ${sy + s}V${ty - s}Q${x} ${ty} ${x + 10 * way} ${ty}H${tx - 7 * way}`;
        };
        d = clearest(
          [
            `M${sx} ${sy}C${sx + bend} ${sy} ${tx - bend} ${ty} ${tx - 7 * way} ${ty}`,
            ...(Math.abs(tx - sx) > 44 && Math.abs(ty - sy) > 4 ? [turnAt(tx - 21 * way), turnAt(sx + 21 * way)] : []),
          ],
          from,
          to,
        );
        tip = [tx, ty];
        turn = right ? 0 : 180;
      } else {
        const down = b.t >= a.b;
        const [sy, ty] = down ? [a.b, b.t] : [a.t, b.b];
        const near = Math.abs(ty - sy) < 30;
        if (near) {
          d = `M${ax} ${sy}L${bx} ${ty - (down ? 7 : -7)}`;
          tip = [bx, ty];
          turn = down ? 90 : -90;
        } else {
          const side = Math.max(a.r, b.r);
          const out = Math.min(frame.width + 6, side + 12 + 6 * (lane++ % 4));
          const [y1, y2] = [(a.t + a.b) / 2, (b.t + b.b) / 2];
          d = `M${a.r} ${y1}C${out} ${y1} ${out} ${y2} ${b.r + 7} ${y2}`;
          tip = [b.r, y2];
          turn = 180;
        }
      }
      wires.append(
        svg("path", { d, fill: "none", stroke: paint, "stroke-width": returns.has(edge) ? 1.75 : hot ? 2.5 : 1.5, "stroke-dasharray": edge.dash ? "5 4" : null, opacity: far ? 0.4 : route && returns.has(edge) ? 0.6 : null }),
        svg("path", {
          d: "M0 0l-8 -4v8z",
          fill: paint,
          transform: `translate(${tip[0]} ${tip[1]}) rotate(${turn})`,
          opacity: far ? 0.4 : route && returns.has(edge) ? 0.6 : null,
        }),
      );
    }
  });

  function source({ id, source: text }) {
    const [body, lines] = Array.isArray(text) && Array.isArray(text[1]) ? text : [text];
    const block = code(body, lines);
    if (block.querySelectorAll("span, mark").length <= 8) return block;
    const fold = el("details", { open: state.value.source === true }, el("summary", {}, id), block);
    fold.addEventListener("toggle", () => state.store({ ...state.value, source: fold.open }));
    return fold;
  }

  const detail = el("div", { className: "module-detail" });
  detail.setAttribute("role", "status");
  if (chosen && !route) {
    const jump = (file) => {
      const button = el("button", { type: "button" }, file.id);
      button.addEventListener("click", () => state.set({ ...state.value, open: file.id }));
      return button;
    };
    const line = (arrow, list, key, paint) =>
      list.length &&
      el(
        "div",
        { className: "module-links" },
        Object.assign(el("b", {}, arrow), { style: `color:${paint}` }),
        ...list.flatMap((edge) => [
          jump(edge[key]),
          ...(edge.label ? [el("small", {}, ...rich(edge.label))] : []),
        ]),
      );
    detail.append(
      ...[
        el("p", { className: "note" }, el("strong", {}, chosen.id), chosen.about ? " · " : "", ...rich(chosen.about)),
        line("→", chosen.uses, "to", "var(--c1)"),
        line("←", chosen.users, "from", "var(--c2)"),
        chosen.source && source(chosen),
      ].filter(Boolean),
    );
  }
  const tabs = el("div", { className: "routes" });
  tabs.append(
    ...routes.map(({ name }, i) => {
      const button = el("button", { type: "button" }, name);
      button.setAttribute("aria-pressed", String(routes[i] === route));
      button.addEventListener("click", () =>
        state.set({ ...state.value, route: routes[i] === route ? undefined : i }),
      );
      return button;
    }),
  );
  const between = (a, b) => {
    const edge = [...a.uses, ...b.uses].find(
      (e) => (e.from === a && e.to === b) || (e.from === b && e.to === a),
    );
    return edge?.dash ? ` ⇢ ${edge.label} ⇢ ` : " → ";
  };
  const path = route && el("p", { className: "path" });
  if (path && !narrow) tabs.append(path);
  route?.files.forEach((file, i) =>
    path.append(
      ...(i ? [between(route.files[i - 1], file)] : []),
      el("b", {}, String(i + 1)), ` ${brief(file)}`,
    ),
  );
  // The files already carry these numbers, so the line only stays when it fits beside the buttons.
  if (path && !narrow)
    kit.mounted(() => {
      const first = tabs.firstChild.getBoundingClientRect();
      const last = path.getBoundingClientRect();
      if (last.top > first.bottom - 4 || last.height > first.height + 4) path.remove();
    });
  return el(
    "div",
    { className: "stack" },
    ...(routes.length ? [tabs] : []),
    board,
    ...(chosen && !route ? [detail] : []),
  );
}
