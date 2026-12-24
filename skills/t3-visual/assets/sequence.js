function sequence(options, width) {
  const { svg, color, tint, textWidth } = kit;
  const FONT = "13px system-ui, sans-serif";
  const BIG = "600 14px system-ui, sans-serif";
  const LINE = 17;
  const W = Math.max(240, Math.floor(width) || 0);
  const actors = (options.actors ?? []).map((source) => {
    const [name, paint] = Array.isArray(source) ? source : [source];
    return { name: String(name), paint: color(paint, "sequence: actor color") };
  });
  const messages = options.messages ?? [];
  if (actors.length < 2) throw new TypeError("sequence: give at least two actors");
  if (actors.length > 6) throw new RangeError("sequence: show at most 6 actors");
  const now = options.at ?? messages.length;
  if (!Number.isInteger(now) || now < 0 || now > messages.length)
    throw new RangeError(`sequence: at counts the messages sent so far, from 0 to ${messages.length}`);

  function wrap(text, room, font) {
    const lines = [];
    let line = "";
    const pieces = kit.words(String(text)).flatMap((word) => word.match(/\S+\s*|\s+/g) ?? []);
    const add = (piece) => {
      if (line && textWidth((line + piece).trim(), font) > room) {
        lines.push(line.trim());
        line = "";
      }
      if (textWidth(piece.trim(), font) > room && piece.length > 1) for (const letter of piece) letterwise(letter);
      else line += piece;
    };
    const letterwise = (letter) => {
      if (line && textWidth(line + letter, font) > room) {
        lines.push(line.trim());
        line = "";
      }
      line += letter;
    };
    pieces.forEach(add);
    if (line.trim()) lines.push(line.trim());
    return lines;
  }

  // Break into lines of like length, so no single letter is left over on the last one.
  function even(words, room, font) {
    const lines = wrap(words, room, font);
    if (lines.length < 2) return lines;
    for (let tight = textWidth(words, font) / lines.length; tight < room; tight += 5) {
      const next = wrap(words, tight, font);
      if (next.length <= lines.length) return next;
    }
    return lines;
  }

  const GUTTER = 22;
  const n = actors.length;
  const most = Math.min(150, (W - GUTTER) / n - 8);
  for (const actor of actors) {
    const whole = textWidth(actor.name, BIG);
    const squeezed = whole > most - 14 && whole * 0.8 <= most - 8;
    actor.font = squeezed ? Math.min(14, Math.floor((14 * (most - 8)) / whole)) : 14;
    actor.lines = squeezed ? [actor.name] : wrap(actor.name, most - 14, BIG);
    actor.w = Math.max(44, Math.min(most, Math.max(...actor.lines.map((l) => textWidth(l, BIG))) + 18));
  }
  const left = GUTTER + actors[0].w / 2 + 2;
  const right = W - actors[n - 1].w / 2 - 2;
  const step = Math.min(250, (right - left) / (n - 1));
  const shift = (right - left - step * (n - 1)) / 2;
  actors.forEach((actor, i) => (actor.x = left + shift + i * step));
  const find = (name, i) => {
    const index = actors.findIndex((a) => a.name === String(name));
    if (index < 0) throw new Error(`sequence: message ${i + 1} names unknown actor "${name}"`);
    return index;
  };

  const headTall = Math.max(...actors.map((a) => a.lines.length)) * 18 + 12;
  let y = headTall + 12;
  const rows = messages.map(([from, to, label, paint, extra = {}], i) => {
    const [a, b] = [find(from, i), find(to, i)];
    const later = extra.lands ?? 0;
    if (!Number.isInteger(later) || later < 0 || i + later > messages.length)
      throw new RangeError(`sequence: message ${i + 1} lands must be a count of later messages`);
    const row = { a, b, i, paint: color(paint, "sequence: message color"), extra, later };
    if (a === b) {
      const x = actors[a].x;
      const lo = a ? actors[a - 1].x + 8 : GUTTER;
      const hi = a < n - 1 ? actors[a + 1].x - 8 : W - 2;
      row.lines = even(label ?? "", Math.min(210, hi - lo) - 16, FONT);
      row.w = Math.max(40, ...row.lines.map((l) => textWidth(l, FONT) + 16));
      row.x = Math.max(lo, Math.min(hi - row.w, x - row.w / 2));
      row.h = row.lines.length * LINE + 10;
      row.y = y + 4;
      y += row.h + 14;
    } else {
      row.lines = even(label ?? "", Math.abs(actors[a].x - actors[b].x) * (later ? 0.8 : 1) - 18, FONT);
      row.y = y + row.lines.length * LINE + (extra.lost ? 9 : 6);
      y = row.y + 14;
    }
    return row;
  });
  const h = y + 8;
  const levelOf = (i) => {
    const row = rows[i];
    return !row ? h - 6 : row.a === row.b ? row.y + row.h / 2 : row.y;
  };

  const chart = svg("svg", {
    width: W,
    height: h,
    viewBox: `0 0 ${W} ${h}`,
    role: "img",
    "aria-label":
      options.aria ||
      messages.slice(0, now).map(([a, b, label]) => `${a} to ${b}: ${label}`).join(". ").slice(0, 500) ||
      "Message sequence",
    "font-family": "system-ui, sans-serif",
  });
  chart.style.display = "block";
  chart.dataset.graph = "";
  const write = (words, x, ty, attributes) =>
    svg(
      "text",
      {
        x,
        y: ty,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        "font-size": 13,
        fill: "var(--ink)",
        ...attributes,
      },
      words,
    );
  for (const actor of actors) {
    chart.append(
      svg("path", {
        d: `M${actor.x} ${headTall}V${h}`,
        stroke: "color-mix(in srgb, var(--ink) 35%, var(--paper))",
        "stroke-width": 1.5,
        "stroke-dasharray": "2 4",
      }),
      svg("rect", {
        x: actor.x - actor.w / 2,
        y: 2,
        width: actor.w,
        height: headTall - 4,
        rx: 8,
        fill: actor.paint ? tint(actor.paint, 22) : "var(--soft)",
        stroke: actor.paint ?? "none",
        "stroke-width": 2,
      }),
      ...actor.lines.map((line, k) =>
        write(line, actor.x, headTall / 2 + (k - (actor.lines.length - 1) / 2) * 18, {
          "font-size": actor.font,
          "font-weight": 600,
        }),
      ),
    );
  }
  for (const { a, b, i, paint, extra, later, lines, ...row } of rows) {
    const ahead = i >= now;
    const newest = i === now - 1;
    const ink = paint ?? "color-mix(in srgb, var(--ink) 70%, var(--paper))";
    const group = svg("g", ahead ? { opacity: 0.4, "aria-hidden": "true" } : {});
    group.append(
      write(String(i + 1), 8, a === b ? row.y + row.h / 2 : row.y, {
        "font-size": 12,
        "font-weight": newest ? 700 : 400,
        fill: newest ? "var(--ink)" : "var(--dim)",
      }),
    );
    if (a === b) {
      group.append(
        svg("rect", {
          x: row.x,
          y: row.y,
          width: row.w,
          height: row.h,
          rx: 6,
          fill: paint ? tint(paint, 18) : "var(--soft)",
          stroke: ink,
          "stroke-width": newest ? 2.5 : 1.25,
        }),
        ...lines.map((line, k) =>
          write(line, row.x + row.w / 2, row.y + 5 + LINE * (k + 0.5), { "font-weight": newest ? 600 : 400 }),
        ),
      );
      chart.append(group);
      continue;
    }
    const way = Math.sign(b - a);
    const box = later && rows[i + later];
    const boxed = box && box.a === b && box.b === b;
    const x1 = actors[a].x + way * 2;
    const x2 = boxed ? (way > 0 ? box.x - 1 : box.x + box.w + 1) : actors[b].x - way * 2;
    const y2 = later ? levelOf(i + later) : row.y;
    const flown = Math.min(1, later && !ahead ? Math.max(0.2, (now - 1 - i) / later) : 1) * (extra.lost ? 0.55 : 1);
    const [ex, ey] = [x1 + (x2 - x1) * flown, row.y + (y2 - row.y) * flown];
    const long = Math.hypot(ex - x1, ey - row.y);
    const [ux, uy] = [(ex - x1) / long, (ey - row.y) / long];
    const arrived = !extra.lost && flown === 1;
    const head = 10;
    group.append(
      svg("path", {
        d: `M${x1} ${row.y}L${arrived ? ex - ux * head : ex} ${arrived ? ey - uy * head : ey}`,
        stroke: ink,
        "stroke-width": newest ? 3 : 2,
        "stroke-dasharray": extra.dash ? "6 4" : null,
      }),
    );
    if (arrived)
      group.append(
        svg("path", {
          d: `M${ex} ${ey}l${-ux * head - uy * 5} ${-uy * head + ux * 5}l${uy * 10} ${-ux * 10}z`,
          fill: ink,
        }),
      );
    else if (extra.lost)
      group.append(
        svg("path", {
          d: `M${ex - 6} ${ey - 6}l12 12m0 -12l-12 12`,
          stroke: "var(--c5)",
          "stroke-width": 3,
          "stroke-linecap": "round",
        }),
      );
    else group.append(svg("circle", { cx: ex, cy: ey, r: 5, fill: ink }));
    // A slanted line has its own row at the start, so its words stand level there and meet no others.
    const half = Math.max(0, ...lines.map((line) => textWidth(line, FONT))) / 2;
    const [cx, cy] = [later ? x1 + way * Math.min(half + 6, Math.abs(x2 - x1) / 2) : (x1 + x2) / 2, row.y];
    const words = svg("g", {});
    lines.forEach((line, k) =>
      words.append(
        // A plain ground, or the dashed lifelines show between the letters.
        svg("rect", {
          x: cx - textWidth(line, FONT) / 2 - 3,
          y: cy - (extra.lost ? 14 : 11) - (lines.length - 1 - k) * LINE - 7,
          width: textWidth(line, FONT) + 6,
          height: 14,
          fill: "var(--paper)",
        }),
        write(line, cx, cy - (extra.lost ? 14 : 11) - (lines.length - 1 - k) * LINE, {
          "font-weight": newest ? 600 : 400,
          stroke: "var(--paper)",
          "stroke-width": 4,
          "stroke-linejoin": "round",
          "paint-order": "stroke",
        }),
      ),
    );
    group.append(words);
    chart.append(group);
  }
  return chart;
}
