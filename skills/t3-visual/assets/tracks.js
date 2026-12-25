function tracks({ x, unit = "", rows, at, aria }, width) {
  const FONT = "12px system-ui, sans-serif";
  const PAD = 8;
  const [lo, hi] = x ?? [];
  if (![lo, hi, hi - lo].every(Number.isFinite) || lo >= hi)
    throw new RangeError("tracks: x must be [min, max] with min < max");
  if (at != null && !Number.isFinite(at))
    throw new RangeError("tracks: at must be a finite number");

  const W = Math.max(160, Math.floor(width) || 0);
  const px = (time) => PAD + ((time - lo) / (hi - lo)) * (W - 2 * PAD);
  const inside = (time) => time >= lo && time <= hi;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const pen = document.createElement("canvas").getContext("2d");
  pen.font = FONT;
  const textWidth = (text) => Math.ceil(pen.measureText(text).width);
  const number = (value) =>
    String(
      Number.isSafeInteger(value) ? value : Number(value.toPrecision(15)),
    ).replaceAll("-", "−");
  const withUnit = (text) => (unit.trim() ? `${text}\u00a0${unit.trim()}` : text);

  function box(style, ...children) {
    const node = document.createElement("div");
    Object.assign(node.style, style);
    node.append(...children);
    return node;
  }

  function rule(time, line, zIndex, top) {
    return box({
      position: "absolute",
      top: `${top}px`,
      bottom: "0",
      left: `${px(time)}px`,
      borderLeft: line,
      transform: "translateX(-50%)",
      zIndex,
    });
  }

  const counted = [lo, hi, ...rows.flatMap(([, list]) => list.flatMap(([start, end]) => [start, end]))].every(Number.isInteger);

  function scale() {
    const place = (time, last) => {
      const text = last ? withUnit(number(time)) : number(time);
      const w = textWidth(text);
      return { time, text, w, left: clamp(px(time) - w / 2, 0, W - w) };
    };
    const start = Math.floor(Math.log10((hi - lo) / W));
    if (!Number.isFinite(start) || start < -307)
      throw new RangeError("tracks: unsupported scale or canvas size");
    for (let k = 3 * start; ; k++) {
      const exponent = Math.floor(k / 3);
      const step = [1, 2, 5][k - 3 * exponent] * 10 ** exponent;
      if (!Number.isFinite(step)) return [place(lo), place(hi, true)];
      if ((step / (hi - lo)) * W < 44 || (step < 1 && counted)) continue;
      const first = Math.ceil(lo / step - 1e-9);
      const last = Math.floor(hi / step + 1e-9);
      if (last <= first) return [place(lo), place(hi, true)];
      const ticks = Array.from({ length: last - first + 1 }, (_, i) =>
        place((first + i) * step, first + i === last),
      );
      if (
        ticks.every(
          (t, i) => !i || t.left - ticks[i - 1].left - ticks[i - 1].w >= 12,
        )
      )
        return ticks;
    }
  }

  const colors = new Map();
  function interval([start, end, name, color]) {
    if (!(Number.isFinite(start) && Number.isFinite(end) && start <= end))
      throw new RangeError(`tracks: "${name}" needs finite start <= end`);
    const label = String(name ?? "");
    if (!colors.has(label)) colors.set(label, (colors.size % 6) + 1);
    color ??= colors.get(label);
    if (![1, 2, 3, 4, 5, 6].includes(color))
      throw new RangeError("tracks: color must be an integer from 1 to 6");
    const instant = start === end;
    const left = px(clamp(start, lo, hi));
    const right = Math.max(left + 3, px(clamp(end, lo, hi)));
    return {
      start,
      end,
      label,
      instant,
      visible: instant ? inside(start) : start < hi && end > lo,
      time: withUnit(
        instant ? number(start) : `${number(start)}–${number(end)}`,
      ),
      from: instant ? left - 7 : left,
      to: instant ? left + 7 : right,
      stroke: `var(--c${color})`,
      fill: instant
        ? `var(--c${color})`
        : `color-mix(in srgb, var(--c${color}) 20%, var(--paper))`,
    };
  }

  // On a phone a name may need two lines to stay inside its block.
  const roomOf = ([start, end]) => px(clamp(end, lo, hi)) - px(clamp(start, lo, hi));
  const doubled = (item, name = String(item[2] ?? "")) => {
    const need = textWidth(name) * 0.92;
    return need + 4 > roomOf(item) && need <= 1.7 * (roomOf(item) - 4);
  };
  const LANE = rows.some(([, list]) => list.some((item) => doubled(item))) ? 38 : 24;
  // Blocks one unit long repeat what the axis already says, so they carry only their name.
  const steps = rows.every(([, list]) => list.every(([start, end, name]) => name && end - start <= 1));
  const ticks = scale();
  const marked = (time) => ticks.some((tick) => Math.abs(tick.time - time) < (hi - lo) / 1e6);
  const caption = ({ label, time, brief }) => {
    if (steps || brief) return [label];
    const value = document.createElement("span");
    value.style.color = "var(--dim)";
    value.style.display = "inline-block";
    value.style.fontVariantNumeric = "tabular-nums";
    value.textContent = time;
    return label ? [`${label} `, value] : [value];
  };

  function mark(item, style) {
    const node = box({
      border: `1px solid ${item.stroke}`,
      background: item.fill,
      ...style,
    });
    if (item.instant) node.style.transform = "rotate(45deg)";
    else node.style.borderRadius = "3px";
    return node;
  }

  function bar(item, lane) {
    const top = lane * LANE + 2;
    if (item.instant)
      return mark(item, {
        position: "absolute",
        zIndex: 2,
        width: "10px",
        height: "10px",
        left: `${item.from + 2}px`,
        top: `${top + 5}px`,
      });
    const node = mark(item, {
      position: "absolute",
      zIndex: 2,
      left: `${item.from}px`,
      top: `${top}px`,
      width: `${item.to - item.from}px`,
      height: `${LANE - 4}px`,
      whiteSpace: "nowrap",
    });
    // The line sits between two blocks. In a step-by-step chart, show which one it has just finished.
    if (steps && at != null) {
      if (item.end === at || (item.start < at && item.end > at))
        Object.assign(node.style, { boxShadow: `0 0 0 1.5px ${item.stroke}`, fontWeight: "600" });
      else if (item.start >= at) node.style.opacity = 0.5;
    }
    if (item.start < lo) node.style.borderLeftStyle = "dashed";
    if (item.end > hi) node.style.borderRightStyle = "dashed";
    let [from, to] = [item.from, item.to];
    const cut = at == null ? -1 : px(at);
    if (cut > from && cut < to)
      [from, to] = cut - from > to - cut ? [from, cut] : [cut, to];
    const fitsIn = (text) => textWidth(text) + (from === cut ? 18 : 14) <= to - from;
    const short = Boolean(item.label) && (steps || (marked(item.start) && marked(item.end)));
    // A tight block takes a slightly smaller name before the name has to move below the bar.
    const tight = short && !fitsIn(item.label) && textWidth(item.label) * 0.92 + 4 <= to - from;
    const two = LANE > 24 && doubled([item.start, item.end, item.label]);
    item.brief = two || (short && (tight || fitsIn(item.label)));
    item.captioned = item.brief || fitsIn(steps ? item.label : `${item.label} ${item.time}`);
    if (item.captioned)
      node.append(
        box(
          {
            position: "absolute",
            left: `${from - item.from + (tight || two ? 1 : from === cut ? 9 : 5)}px`,
            lineHeight: LANE > 24 && !two ? "32px" : two ? "15px" : "18px",
            ...(tight || two ? { fontSize: "11px" } : {}),
            ...(two ? { width: `${item.to - item.from - 4}px`, left: "1px", whiteSpace: "normal", textAlign: "center" } : {}),
          },
          ...caption(item),
        ),
      );
    return node;
  }

  function row([name, intervals]) {
    const items = intervals
      .map(interval)
      .sort((a, b) => a.start - b.start || b.end - a.end);
    const ends = [];
    const track = box({
      position: "relative",
      background: "var(--soft)",
      borderRadius: "4px",
    });
    for (const item of items) {
      if (!item.visible) continue;
      let lane = ends.findIndex((end) => end <= item.start);
      if (lane < 0) lane = ends.length;
      ends[lane] = item.end;
      track.append(bar(item, lane));
    }
    track.style.height = `${Math.max(1, ends.length) * LANE}px`;
    const over = {
      position: "relative",
      zIndex: 4,
      background: "var(--paper)",
    };
    const keys = items
      .filter((item) => !item.captioned)
      .map((item) =>
        box(
          {
            ...over,
            display: "flex",
            gap: "6px",
            minWidth: "0",
            paddingRight: "4px",
          },
          mark(item, {
            flex: "none",
            width: "9px",
            height: "9px",
            margin: "5px 0 0 2px",
          }),
          box({ minWidth: "0", overflowWrap: "anywhere" }, ...caption(item)),
        ),
      );
    const title = box(
      {
        ...over,
        width: "fit-content",
        maxWidth: "100%",
        paddingRight: "4px",
        fontWeight: "600",
        overflowWrap: "anywhere",
      },
      String(name),
    );
    return box(
      { display: "grid", gap: "3px" },
      title,
      track,
      ...(keys.length
        ? [
            box(
              {
                display: "flex",
                flexWrap: "wrap",
                gap: "2px 12px",
                ...(keys.length === 1
                  ? { marginLeft: `${Math.min(items.find((item) => !item.captioned).from, W - 120)}px` }
                  : {}),
              },
              ...keys,
            ),
          ]
        : []),
    );
  }

  const root = box({
    position: "relative",
    isolation: "isolate",
    width: `${W}px`,
    font: FONT,
    lineHeight: "18px",
    color: "var(--ink)",
  });
  root.setAttribute("role", "group");
  if (aria) root.setAttribute("aria-label", aria);
  const axis = box({ position: "relative", height: "22px" });
  axis.setAttribute("aria-hidden", "true");
  for (const { text, left } of ticks)
    axis.append(
      box(
        {
          position: "absolute",
          left: `${left}px`,
          zIndex: 4,
          whiteSpace: "nowrap",
          background: "var(--paper)",
          color: "var(--dim)",
        },
        text,
      ),
    );
  if (at != null) {
    const time = withUnit(number(at));
    const text = at < lo ? `← ${time}` : at > hi ? `${time} →` : time;
    const w = textWidth(text) + 12;
    const left = clamp(px(at) - w / 2, 0, W - w);
    root.append(
      box(
        {
          marginLeft: `${left}px`,
          width: `${w}px`,
          marginBottom: "4px",
          borderRadius: "4px",
          background: "var(--ink)",
          color: "var(--paper)",
          textAlign: "center",
          whiteSpace: "nowrap",
        },
        text,
      ),
    );
  }
  const top = at == null ? 20 : 42;
  root.append(axis, box({ display: "grid", gap: "12px" }, ...rows.map(row)));
  for (const { time } of ticks)
    root.append(rule(time, "1px solid var(--line)", 1, top));
  if (at != null && inside(at))
    root.append(rule(at, "2px solid var(--ink)", 3, 18));
  return root;
}
