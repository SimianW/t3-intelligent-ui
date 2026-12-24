function lanes(options, width) {
  const { el, color } = kit;
  const { rows, empty = "–" } = options;
  if (!Array.isArray(rows) || !rows.length)
    throw new TypeError("lanes: give rows:[[name, [item, …], color], …]");
  const root = el("div", { className: "lanes" });
  root.setAttribute("role", "group");
  const widest = Math.max(...rows.map(([name]) => kit.textWidth(name, "13px system-ui, sans-serif")));
  root.style.setProperty("--name", `${Math.ceil(widest) + 4}px`);
  const crowded = rows.some(([, items]) => {
    const need = (items ?? []).reduce((sum, item) => sum + kit.textWidth([item].flat()[0], "600 13px system-ui") + 30, 0);
    return need > (width || Infinity) - widest - 40;
  });
  // Once the rows had to stack, they stay stacked, so stepping does not make them jump.
  const was = kit.keep(false);
  if (document.documentElement.clientWidth < 480 && (crowded || was.value)) {
    was.store(true);
    root.classList.add("stacked");
  }
  if (options.aria) root.setAttribute("aria-label", options.aria);
  for (const [name, items, paint] of rows) {
    if (!Array.isArray(items))
      throw new TypeError(`lanes: "${name}" needs a list of items`);
    const list = el("ol", {});
    list.setAttribute("aria-label", String(name));
    for (const item of items) {
      const [text, own] = Array.isArray(item) ? item : [item];
      const chip = el("li", {}, String(text));
      const shade = own ?? paint;
      if (shade) chip.style.setProperty("--shade", color(shade, "lanes: color"));
      list.append(chip);
    }
    if (!items.length) list.append(el("li", { className: "none" }, empty));
    root.append(el("div", {}, el("span", {}, String(name)), list));
  }
  return root;
}
