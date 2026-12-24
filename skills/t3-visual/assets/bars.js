function bars(options, width) {
  const { el, color, textWidth, number } = kit;
  const { items, share } = options;
  const unit = String(options.unit ?? "").trim();
  if (!Array.isArray(items) || !items.length)
    throw new TypeError("bars: give items:[[label, value, color], …]");
  const W = Math.max(160, Math.floor(width) || 0);
  const names = new Map();
  const rows = items.map(([label, value, c]) => {
    const parts = Array.isArray(value)
      ? value
      : [["", value, c ?? 1]];
    const list = parts.map(([name, amount, paint], i) => {
      if (!Number.isFinite(amount) || amount < 0)
        throw new RangeError(`bars: "${name || label}" needs a number ≥ 0`);
      const shade = color(paint ?? (i % 6) + 1, "bars: color");
      if (name) names.set(String(name), shade);
      return { name: String(name), amount, shade };
    });
    return { label: String(label), list, total: list.reduce((s, p) => s + p.amount, 0) };
  });
  const largest = Math.max(...rows.map((row) => row.total), 1e-12);
  // A full track reads as the whole, so percentages are drawn out of 100.
  const percent = unit === "%" && largest <= 100;
  const max = options.max ?? (percent ? 100 : largest);
  const digits = rows.some(({ list }) => list.some(({ amount }) => Math.abs(amount - Math.round(amount)) > 0.004)) ? 1 : 0;
  const rounded = (n) => (n > 0 && n < 0.05 ? "<0.1" : n.toFixed(digits));
  const show = (n) =>
    (percent ? rounded(n) : kit.amount(n)) + (unit ? `\u00a0${unit}` : "");
  const root = el("div", { className: "bars" });
  root.setAttribute("role", "group");
  if (options.aria) root.setAttribute("aria-label", options.aria);
  if (names.size)
    root.append(
      kit.legend([...names].map(([label, paint]) => ({ label, color: paint, dot: true }))),
    );
  for (const { label, list, total } of rows) {
    const whole = share ? total || 1 : max;
    const track = el("div", { className: "bar" });
    const rest = [];
    for (const { amount, shade, name } of list) {
      const part = (amount / whole) * 100;
      const text = share ? `${number(Number(part.toFixed(1)))}%` : show(amount);
      const block = el("span", { title: `${name} ${text}`.trim() });
      block.style.width = `${Math.min(100, part)}%`;
      block.style.background = shade;
      if (list.length > 1 && textWidth(text, "600 12px system-ui") + 10 < (part / 100) * W)
        block.textContent = text;
      else if (list.length > 1 && amount) rest.push(`${name} ${text}`.trim());
      track.append(block);
    }
    root.append(
      el(
        "div",
        {},
        el(
          "div",
          { className: "bar-name" },
          el("span", {}, label),
          ...(share && Math.abs(total - 100) < 0.01 ? [] : [el("b", {}, show(total))]),
        ),
        track,
        ...(rest.length ? [el("div", { className: "bar-rest" }, rest.join(", "))] : []),
      ),
    );
  }
  return root;
}

function crowd(options, width) {
  const { el, svg, color, number } = kit;
  const groups = (options.groups ?? []).map(([label, count, c]) => {
    if (!Number.isInteger(count) || count < 0)
      throw new RangeError(`crowd: "${label}" needs a whole number of cases`);
    return { label: String(label), count, paint: color(c, "crowd: color") };
  });
  const total = groups.reduce((sum, g) => sum + g.count, 0);
  if (options.rows && total) {
    // One line per group, name first, so that equal colors stay apart and lines can be counted against each other.
    const most = Math.max(...groups.map((g) => g.count));
    const W = Math.max(160, Math.floor(width) || 0);
    const names = Math.min(W * 0.5, Math.max(...groups.map((g) => kit.textWidth(g.label, "13px system-ui"))) + 12);
    const step = Math.min(18, Math.max(6, (W - names - 44) / most));
    const fits = Math.max(1, Math.floor((W - names - 44) / step));
    return el(
      "div",
      { className: "crowd-rows", role: "img", "aria-label": options.aria || groups.map((g) => `${g.label}: ${g.count}`).join(", ") },
      ...groups.map(({ label, count, paint }) => {
        const high = Math.max(1, Math.ceil(count / fits));
        const dots = svg("svg", { width: fits * step, height: high * step });
        for (let i = 0; i < count; i++)
          dots.append(
            svg("circle", {
              cx: ((i % fits) + 0.5) * step,
              cy: (Math.floor(i / fits) + 0.5) * step,
              r: step * 0.38,
              fill: paint ?? "color-mix(in srgb, var(--ink) 22%, var(--paper))",
            }),
          );
        const line = el("div", {}, el("span", {}, ...kit.flow(label)), dots, el("b", {}, number(count)));
        line.style.gridTemplateColumns = `${names}px 1fr auto`;
        return line;
      }),
    );
  }
  if (!total || total > 2000) throw new RangeError("crowd: show 1 to 2000 cases");
  const W = Math.max(160, Math.floor(width) || 0);
  const pitch = Math.max(7, Math.min(20, Math.sqrt((W * Math.min(260, 60 + total)) / total)));
  // Rows of ten, twenty or fifty let the reader count, and read a percentage off a hundred.
  const even = [50, 20, 10].find((n) => total % n === 0 && total >= 2 * n && W / n >= pitch * 0.7);
  const cols = options.cols ?? even ?? Math.max(1, Math.floor(W / pitch));
  const step = Math.min(pitch, W / cols);
  const lines = Math.ceil(total / cols);
  const grey = "color-mix(in srgb, var(--ink) 22%, var(--paper))";
  const root = svg("svg", {
    width: cols * step,
    height: lines * step,
    viewBox: `0 0 ${cols * step} ${lines * step}`,
    role: "img",
    "aria-label": options.aria || groups.map((g) => `${g.label}: ${g.count}`).join(", "),
  });
  root.style.display = "block";
  let i = 0;
  for (const { count, paint } of groups) {
    let d = "";
    const r = step * 0.38;
    for (let n = 0; n < count; n++, i++) {
      const cx = ((i % cols) + 0.5) * step;
      const cy = (Math.floor(i / cols) + 0.5) * step;
      d += `M${(cx - r).toFixed(2)} ${cy.toFixed(2)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
    }
    root.append(svg("path", { d, fill: paint ?? grey }));
  }
  const key = kit.legend(
    groups.map((g) => ({
      label: `${g.label}  ${number(g.count)}`,
      color: g.paint ?? grey,
      dot: true,
    })),
  );
  // It holds the counts, so it stays even when a neighbor happens to have the same ones.
  key.classList.add("counts");
  return el("div", { className: "stack" }, key, root);
}
