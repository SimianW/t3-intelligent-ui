// A project map. Choosing a file shows what it uses, who uses it and its source.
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
  // A control that names another file wins over the last click.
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
  const follows = (edge) =>
    route?.files.some((file, i) => {
      const next = route.files[i + 1];
      return (
        next &&
        ((edge.from === file && edge.to === next) || (edge.to === file && edge.from === next))
      );
    });

  const reach = new Set();
  const spread = (file) => {
    for (const { from } of file.users)
      if (!reach.has(from) && from !== chosen) {
        reach.add(from);
        spread(from);
      }
  };
  if (chosen) spread(chosen);

  // Folders stand left to right in the order they call each other.
  const rank = new Map(groups.map((group) => [group.name, 0]));
  for (let pass = 1; pass < groups.length; pass++)
    for (const { from, to } of edges) {
      const [a, b] = [from.group, to.group].map(String);
      if (a !== b && rank.get(b) <= rank.get(a) && rank.get(a) + 1 < groups.length)
        rank.set(b, rank.get(a) + 1);
    }
  const ranks = [...new Set(rank.values())].sort((a, b) => a - b);
  const room = Math.max(1, Math.min(options.cols ?? 4, Math.floor((W + 40) / 200)));
  const columns = Math.min(room, ranks.length);
  const board = el("div", { className: columns === 1 ? "modules narrow" : "modules" });
  const stacks = Array.from({ length: columns }, () => el("div", { className: "module-stack" }));
  board.append(...stacks);
  const chips = new Map();
  for (const group of [...groups].sort((a, b) => rank.get(a.name) - rank.get(b.name))) {
    const box = el("div", { className: "module" }, el("b", {}, group.name));
    for (const file of group.files) {
      const chip = el(
        "button",
        { type: "button", title: file.about },
        // The box already names the folder.
        el("span", {}, file.id.replace(`${group.name}/`, "")),
      );
      if (file.about) chip.append(el("small", {}, file.about));
      const calls = file.uses.filter((e) => !e.dash);
      for (const edge of columns === 1 ? file.uses.filter((e) => e.dash) : [])
        chip.append(
          el("small", {}, `⇢ ${edge.label || "event"} (${edge.to.id.split("/").pop()})`),
        );
      if (columns === 1 && calls.length)
        chip.append(
          el(
            "small",
            { className: "uses" },
            "→ " + [...new Set(calls.map((e) => e.to.id.split("/").pop()))].join(", "),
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
    const place = ranks.indexOf(rank.get(group.name));
    stacks[Math.floor((place * columns) / ranks.length)].append(box);
  }

  const wires = svg("svg", { "aria-hidden": "true" });
  board.prepend(wires);
  kit.mounted(() => {
    const frame = board.getBoundingClientRect();
    if (!frame.width || columns === 1) return;
    wires.setAttribute("width", frame.width);
    wires.setAttribute("height", frame.height);
    const box = (file) => {
      const r = chips.get(file).getBoundingClientRect();
      return { l: r.left - frame.left, r: r.right - frame.left, t: r.top - frame.top, b: r.bottom - frame.top };
    };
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
      if (b.l > a.r + 8 || a.l > b.r + 8) {
        const right = b.l > a.r;
        const [sx, tx] = right ? [a.r, b.l] : [a.l, b.r];
        const [sy, ty] = [(a.t + a.b) / 2, (b.t + b.b) / 2];
        const bend = Math.max(14, Math.abs(tx - sx) / 2) * (right ? 1 : -1);
        d = `M${sx} ${sy}C${sx + bend} ${sy} ${tx - bend} ${ty} ${tx - (right ? 7 : -7)} ${ty}`;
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
        svg("path", { d, fill: "none", stroke: paint, "stroke-width": hot ? 2.5 : 1.5, "stroke-dasharray": edge.dash ? "5 4" : null, opacity: far ? (route ? 0.16 : 0.4) : null }),
        svg("path", {
          d: "M0 0l-8 -4v8z",
          fill: paint,
          transform: `translate(${tip[0]} ${tip[1]}) rotate(${turn})`,
          opacity: far ? (route ? 0.16 : 0.4) : null,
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
  board.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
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
  route?.files.forEach((file, i) =>
    path.append(
      ...(i ? [between(route.files[i - 1], file)] : []),
      el("b", {}, String(i + 1)), ` ${file.id.split("/").pop()}`,
    ),
  );
  return el(
    "div",
    { className: "stack" },
    ...(routes.length ? [tabs] : []),
    ...(path ? [path] : []),
    board,
    ...(chosen && !route ? [detail] : []),
  );
}
