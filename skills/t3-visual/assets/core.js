const {
  show,
  range,
  choice,
  steps,
  point,
  text,
  cell,
  ask,
  again,
  when,
  random,
  split,
  pair,
  legend,
  note,
  stats,
  code,
  kit,
} = (() => {
  const controls = new WeakSet();
  let nextId = 0;
  let scope;

  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  // Chinese prose takes full-width punctuation. Code spans keep theirs.
  function punctuate(text) {
    const wide = { ",": "，", ":": "：", ";": "；", "?": "？", "!": "！" };
    const han = "[\\u3400-\\u9fff」』）]";
    const after = new RegExp(`(${han}\\**) ?([,:;?!])(\\**) ?`, "g");
    const before = new RegExp(`([,:;?!])(\\**) ?(?=\\**${han})`, "g");
    return text
      .split(/(`[^`]+`)/)
      .map((part) =>
        part[0] === "`"
          ? part
          : part
              .replace(after, (_, a, mark, b) => a + wide[mark] + b)
              .replace(before, (_, mark, b) => wide[mark] + b),
      )
      .join("");
  }

  // Inline emphasis for prose: **bold** and `code`, which may sit inside bold.
  function rich(text) {
    return emphasis(punctuate(String(text)));
  }

  function emphasis(text) {
    return text
      .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
      .filter(Boolean)
      .map((part) => {
        if (/^\*\*[^*]+\*\*$/.test(part))
          return el("strong", {}, ...emphasis(part.slice(2, -2)));
        if (/^`[^`]+`$/.test(part)) return el("code", {}, part.slice(1, -1));
        return part;
      });
  }

  function control(node, read, write, resolve) {
    const result = { node, read, write, resolve };
    controls.add(result);
    return result;
  }

  function decimals(number) {
    const [mantissa, exponent = 0] = String(number).split("e");
    return Math.max(0, (mantissa.split(".")[1] ?? "").length - exponent);
  }

  function range(label, min, max, step = 1, initial = min) {
    if (
      ![min, max, step, initial].every(Number.isFinite) ||
      min >= max ||
      step <= 0 ||
      initial < min ||
      initial > max
    )
      throw new RangeError(
        `range("${label}") needs finite numbers with min < max, step > 0 and initial between min and max`,
      );
    const id = `control-${++nextId}`;
    const digits = Math.max(decimals(min), decimals(step));
    const input = el("input", { type: "range", id });
    Object.assign(input, { min, max, step, value: initial });
    const output = el("output", { htmlFor: id });
    const nudge = (name, path, by) => {
      const button = el("button", { type: "button" }, icon(path));
      button.setAttribute("aria-label", `${name}: ${label}`);
      button.addEventListener("click", () => {
        by < 0 ? input.stepDown() : input.stepUp();
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      return button;
    };
    const less = nudge("Less", "M10 3v10L4 8z", -1);
    const more = nudge("More", "M6 3v10l6-5z", 1);
    const sync = () => {
      const value = input.valueAsNumber;
      output.value = value.toFixed(digits);
      less.disabled = value <= min;
      more.disabled = value + step > max + step / 1e6;
      input.style.setProperty(
        "--filled",
        `${((value - min) / (max - min)) * 100}%`,
      );
    };
    input.addEventListener("input", sync);
    sync();
    return control(
      el(
        "div",
        { className: "control range" },
        el("label", { htmlFor: id }, String(label)),
        output,
        el("div", {}, less, input, more),
      ),
      () => input.valueAsNumber,
      (value) => {
        input.value = value;
        sync();
      },
    );
  }

  // `land` names other controls and the value each option moves them to, as in
  // { step: [3, 8] }.
  function choice(label, options, initial = 0, land = {}) {
    if (!Array.isArray(options) || !options.length)
      throw new TypeError(`choice("${label}") needs an array of options`);
    if (!Number.isInteger(initial) || !(initial in options))
      throw new RangeError(
        `choice("${label}") initial must be an index from 0 to ${options.length - 1}`,
      );
    const name = `control-${++nextId}`;
    const inputs = options.map((_, index) =>
      el("input", { type: "radio", name, checked: index === initial }),
    );
    const group = el(
      "div",
      { className: "choice", role: "radiogroup" },
      ...options.map((option, index) =>
        el("label", {}, inputs[index], el("span", {}, String(option))),
      ),
    );
    group.setAttribute("aria-labelledby", name);
    // Options too long for half a row take a whole one.
    const long =
      options.reduce((sum, o) => sum + kit.textWidth(o, "14px system-ui") + 26, 0) > 330;
    const chosen = () => inputs.findIndex((input) => input.checked);
    const result = control(
      el(
        "div",
        { className: long ? "control long" : "control" },
        el("span", { id: name }, String(label)),
        group,
      ),
      chosen,
    );
    result.land = land;
    return result;
  }

  function icon(d) {
    const node = kit.svg("svg", {
      viewBox: "0 0 16 16",
      width: 16,
      height: 16,
      "aria-hidden": "true",
    });
    node.append(kit.svg("path", { d, fill: "currentColor" }));
    return node;
  }

  // Walks through recorded frames. The view receives the current frame, or its
  // index when only a count is given. A function of the other controls gives
  // each case its own number of frames.
  function steps(frames, start = 0, label = "") {
    if (typeof start === "string") [start, label] = [0, start];
    const read = (source) => {
      const all = Array.isArray(source)
        ? source
        : Array.from({ length: source }, (_, index) => index);
      if (!all.length) throw new TypeError("steps(frames) needs a frame");
      return all;
    };
    const varies = typeof frames === "function";
    let list = varies ? Array.from({ length: start + 1 }) : read(frames);
    let last = list.length - 1;
    const input = el("input", { type: "range" });
    if (!Number.isInteger(start) || !(start in list))
      throw new RangeError(`steps: start must be an index from 0 to ${last}`);
    Object.assign(input, { min: 0, max: Math.max(1, last), step: 1, value: start });
    input.setAttribute("aria-label", label || "Step");
    const output = el("output", {});
    let timer = 0;
    const button = (name, path, run) => {
      const node = el("button", { type: "button" }, icon(path));
      node.setAttribute("aria-label", name);
      node.addEventListener("click", run);
      return node;
    };
    const go = (index) => {
      input.value = Math.max(0, Math.min(last, index));
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const stop = () => {
      clearInterval(timer);
      timer = 0;
      play.replaceChildren(icon("M4 2.5v11l9-5.5z"));
      play.setAttribute("aria-label", "Play");
    };
    const back = button("Previous step", "M12 3v10L6 8zM3 3h2v10H3z", () => {
      stop();
      go(input.valueAsNumber - 1);
    });
    const next = button("Next step", "M4 3v10l6-5zM11 3h2v10h-2z", () => {
      stop();
      go(input.valueAsNumber + 1);
    });
    const play = button("Play", "M4 2.5v11l9-5.5z", () => {
      if (timer) return stop();
      if (input.valueAsNumber >= last) go(0);
      play.replaceChildren(icon("M4 3h3v10H4zM9 3h3v10H9z"));
      play.setAttribute("aria-label", "Pause");
      timer = setInterval(() => {
        if (!play.isConnected || input.valueAsNumber >= last) return stop();
        go(input.valueAsNumber + 1);
        if (input.valueAsNumber >= last) stop();
      }, 1100);
    });
    const sync = () => {
      const index = Math.min(last, input.valueAsNumber);
      // Counts from zero, so the number shown is the frame index.
      output.value = `${index} / ${last}`;
      input.style.setProperty("--filled", `${(index / (last || 1)) * 100}%`);
      back.disabled = index === 0;
      next.disabled = index === last;
    };
    input.addEventListener("input", sync);
    input.addEventListener("pointerdown", () => timer && stop());
    sync();
    return control(
      el(
        "div",
        { className: "control steps" },
        ...(label ? [el("span", {}, String(label))] : []),
        el("div", {}, back, play, next, input, output),
      ),
      () => list[Math.min(last, input.valueAsNumber)],
      (value) => {
        stop();
        if (varies) input.max = Math.max(input.max, value);
        else value = Math.min(last, value);
        input.value = value;
        if (!varies) sync();
      },
      varies &&
        ((values) => {
          list = read(frames(values));
          last = list.length - 1;
          const now = Math.min(last, input.valueAsNumber);
          input.max = Math.max(1, last);
          input.value = now;
          sync();
          return list[now];
        }),
    );
  }

  // A draggable position. Pass the value to a component's `drag` list.
  function point(label, x, y, step = 0.1) {
    if (![x, y, step].every(Number.isFinite) || step <= 0)
      throw new RangeError(`point("${label}") needs finite x, y and step > 0`);
    let value = [x, y];
    const digits = decimals(step);
    const output = el("output", {});
    const node = el(
      "div",
      { className: "control" },
      el("span", {}, String(label)),
      output,
    );
    const snap = (n) => Number((Math.round(n / step) * step).toFixed(digits));
    const grab = {
      step,
      move(nx, ny) {
        value = [snap(nx), snap(ny)];
        sync();
        node.dispatchEvent(new Event("input", { bubbles: true }));
      },
    };
    const sync = () => {
      output.value = `(${value.map((n) => kit.number(n)).join(", ")})`;
    };
    sync();
    return control(node, () =>
      Object.defineProperty([...value], "grab", { value: grab }),
    );
  }

  // Typed input. `parse` turns it into a value or throws an Error that says what
  // to type instead. The last good value stays in use meanwhile.
  function text(label, initial, parse = (typed) => typed) {
    const id = `control-${++nextId}`;
    const input = el("input", { type: "text", id, value: String(initial) });
    input.autocomplete = "off";
    input.spellcheck = false;
    const hint = el("p", { className: "hint" });
    hint.setAttribute("role", "status");
    let value = parse(String(initial));
    const take = () => {
      try {
        value = parse(input.value);
        hint.textContent = "";
      } catch (error) {
        hint.textContent = error.message;
      }
      input.toggleAttribute("aria-invalid", Boolean(hint.textContent));
    };
    input.addEventListener("input", take);
    return control(
      el(
        "div",
        { className: "control text" },
        el("label", { htmlFor: id }, String(label)),
        input,
        hint,
      ),
      () => value,
      (next) => {
        input.value = next;
        take();
      },
    );
  }

  // The cell last picked in cells({pick}), as [row, column].
  function cell(label, row, column) {
    let value = [row, column];
    const node = el("div", { className: "control" }, el("span", {}, String(label)));
    const move = (next) => {
      value = next;
      node.dispatchEvent(new Event("input", { bubbles: true }));
    };
    return control(
      node,
      () => Object.defineProperty([...value], "move", { value: move }),
      (next) => (value = next),
    );
  }

  // A question to answer before the explanation. Gives the picked index, or -1.
  function ask(question, options, right, why = "") {
    if (!Array.isArray(options) || !(right in options))
      throw new RangeError(
        "ask(question, options, rightIndex, why) needs a valid rightIndex",
      );
    let picked = -1;
    const reply = el("p", { className: "reply" });
    reply.setAttribute("role", "status");
    const node = el(
      "div",
      { className: "control ask" },
      el("p", {}, ...rich(question)),
    );
    const buttons = options.map((option, index) => {
      const button = el("button", { type: "button" }, ...rich(option));
      button.addEventListener("click", () => {
        picked = index;
        buttons.forEach((other, i) => {
          other.setAttribute("aria-pressed", String(i === index));
          other.classList.toggle("right", i === right);
          other.classList.toggle("wrong", i === index && i !== right);
        });
        reply.replaceChildren(
          el("strong", {}, index === right ? "✓ " : "✗ "),
          ...rich(why),
        );
        node.dispatchEvent(new Event("input", { bubbles: true }));
      });
      return button;
    });
    node.append(el("div", {}, ...buttons), reply);
    return control(node, () => picked);
  }

  // A button that counts its presses, for drawing a fresh random sample.
  function again(label) {
    let count = 0;
    const button = el("button", { type: "button" }, String(label));
    const node = el("div", { className: "control again" }, button);
    button.addEventListener("click", () => {
      count++;
      node.dispatchEvent(new Event("input", { bubbles: true }));
    });
    return control(node, () => count);
  }

  // Hides a control in cases where it has no effect.
  function when(input, applies) {
    if (!controls.has(input) || typeof applies !== "function")
      throw new TypeError("when(control, ({other}) => true or false)");
    input.applies = applies;
    return input;
  }

  // Repeatable uniform numbers in [0, 1), so a redraw keeps the same sample.
  function random(seed = 1) {
    let state = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), state | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A plain wrapper around several items would keep their rows from lining up.
  function parts(view) {
    const items = [view].flat(Infinity).filter((item) => item != null && item !== false);
    const [only] = items;
    const plain =
      items.length === 1 &&
      only.tagName === "DIV" &&
      !only.className &&
      !only.getAttribute("style") &&
      only.childElementCount > 1 &&
      only.childElementCount === only.childNodes.length;
    return plain ? [...only.children] : items;
  }

  // Two views side by side when they fit, stacked when they do not.
  // Once an option needs full-width code, every option keeps that layout.
  let wideCode = false;

  function split(width, left, right, share = 0.5, side = width >= 560) {
    const gap = side && width < 560 ? 12 : 24;
    const room = width - gap;
    const a = side ? Math.floor(room * share) : width;
    const b = side ? room - a : width;
    const node = el(
      "div",
      { className: "split" },
      el("div", {}, ...parts(left(a))),
      el("div", {}, ...parts(right(b))),
    );
    // Code that would wrap in its column goes above or below instead.
    if (side && width >= 560) {
      const widths = [a, b].flatMap((room, i) =>
        [...node.children[i].querySelectorAll(".code")].map((c) => codeWidth(c) > room),
      );
      wideCode ||= widths.includes(true);
      if (wideCode && widths.length) return split(width, left, right, share, false);
    }
    if (side) {
      node.style.gridTemplateColumns = `${a}px ${b}px`;
      node.style.columnGap = `${gap}px`;
      // Matching rows line up even when one caption is longer.
      const [one, two] = node.children;
      const rows = one.childElementCount;
      if (rows > 1 && rows === two.childElementCount)
        for (const column of [one, two])
          Object.assign(column.style, {
            gridRow: `span ${rows}`,
            gridTemplateRows: "subgrid",
          });
    }
    return node;
  }

  const codeWidth = (node) =>
    64 +
    Math.max(
      ...node.textContent.split("\n").map((line) => kit.textWidth(line, "12px monospace")),
    );

  // Two small views to compare, side by side even on a phone.
  function pair(width, left, right) {
    return split(width, left, right, 0.5, true);
  }

  function show(inputs, view) {
    if (typeof inputs === "function") [inputs, view] = [{}, inputs];
    if (typeof view !== "function")
      throw new TypeError("show(controls, view) needs a view function");
    const entries = Object.entries(inputs);
    for (const [key, input] of entries)
      if (!controls.has(input))
        throw new TypeError(
          `show control "${key}" must be made by range(), choice(), steps(), point(), text(), cell(), ask() or again()`,
        );

    for (const [key, { land = {}, node, read }] of entries)
      for (const [target, values] of Object.entries(land)) {
        const write = inputs[target]?.write;
        if (!write)
          throw new TypeError(`choice "${key}" cannot move a control named "${target}"`);
        node.addEventListener("input", () => {
          const value = values[read()];
          if (value != null) write(value);
        });
        // A preset looks chosen only while its slider still stands on it.
        const slider = inputs[target].node.querySelector("input[type=range]");
        if (slider && new Set(values).size === values.length && !inputs[target].resolve)
          inputs[target].node.addEventListener("input", () =>
            node.classList.toggle("left", slider.valueAsNumber !== values[read()]),
          );
        node.addEventListener("input", () => node.classList.remove("left"));
      }

    const output = el("div", { className: "view" });
    const section = el("section", { className: "visual" }, output);
    const slots = [];
    let width = 0;

    function draw() {
      if (!width) return;
      try {
        render();
      } catch (error) {
        output.replaceChildren(
          el("div", { role: "alert" }, String(error.message ?? error)),
        );
        console.error(error);
      }
    }

    // Text after a narrow figure fills the space to its right.
    function beside(items) {
      if (width < 560) return items;
      const out = [];
      const span = (item) => Number(item?.getAttribute?.("width")) || Infinity;
      for (let i = 0; i < items.length; i++) {
        // Short code stands beside the figure it drives.
        if (
          items[i].matches?.(".code") &&
          Number.isFinite(span(items[i + 1])) &&
          !(wideCode ||= codeWidth(items[i]) + span(items[i + 1]) + 28 > width)
        ) {
          const [source, drawn] = [items[i], items[i + 1]];
          const keys = [];
          i++;
          while (items[i + 1]?.matches?.(".legend")) keys.push(items[++i]);
          drawn.style.margin = "0";
          const row = el("div", { className: "beside" }, source, el("div", {}, drawn, ...keys));
          // Equal halves keep the code still while the figure changes width.
          const half = (width - 28) / 2;
          row.style.gridTemplateColumns =
            codeWidth(source) <= half && span(drawn) <= half
              ? "repeat(2, minmax(0, 1fr))"
              : `minmax(0, 1fr) ${span(drawn)}px`;
          out.push(row);
          continue;
        }
        const drawn = Number(items[i].getAttribute?.("width"));
        const text = [];
        const keys = [];
        while (
          drawn &&
          drawn < width * 0.55 &&
          items[i + 1]?.matches?.(".note, .stats, .legend, .code") &&
          !(items[i + 1].matches(".code") && codeWidth(items[i + 1]) + drawn + 28 > width)
        )
          (items[i + 1].matches(".legend") ? keys : text).push(items[++i]);
        // A note right before another figure is that figure's heading.
        const next = items[i + 1];
        if (next && text.at(-1)?.matches(".note") && items[i] === text.at(-1)) {
          text.pop();
          i--;
        }
        const figure = items[i - text.length - keys.length];
        if (!text.length) out.push(figure, ...keys);
        else {
          figure.style.margin = "0";
          out.push(
            el(
              "div",
              { className: "beside" },
              el("div", {}, figure, ...keys),
              el("div", {}, ...text),
            ),
          );
        }
      }
      return out;
    }

    function render() {
      const values = Object.fromEntries(
        entries.map(([key, input]) => [key, input.read()]),
      );
      for (const [key, input] of entries)
        if (input.resolve) values[key] = input.resolve(values);
      for (const [, input] of entries)
        if (input.applies) input.node.hidden = !input.applies(values);
      scope = { slots, next: 0, draw, mounted: [] };
      const { mounted } = scope;
      const items = [view(values, width)]
        .flat(Infinity)
        .filter((item) => item != null && item !== false);
      if (
        !items.length ||
        !items.every((item) => item instanceof Node || typeof item === "string")
      )
        throw new TypeError(
          "show view must return DOM elements, such as [plot(...), note(...)]",
        );
      const held = output.contains(document.activeElement)
        ? [...output.querySelectorAll("[tabindex],button")].indexOf(
            document.activeElement,
          )
        : -1;
      output.replaceChildren(
        ...beside(
          items.map((item) => (typeof item === "string" ? note(item) : item)),
        ),
      );
      for (const run of mounted) run();
      if (held >= 0)
        output
          .querySelectorAll("[tabindex],button")
          [held]?.focus({ preventScroll: true });
    }

    output.addEventListener("pointerdown", (event) => {
      const start = event.target.closest?.("[data-grab]")?.grab;
      if (!start) return;
      event.preventDefault();
      output.setPointerCapture(event.pointerId);
      const box = start.frame.getBoundingClientRect();
      const move = (e) =>
        start.at(e.clientX - box.left, e.clientY - box.top, e);
      const end = () => {
        output.removeEventListener("pointermove", move);
        output.removeEventListener("pointerup", end);
        output.removeEventListener("pointercancel", end);
      };
      start.begin?.(event.clientX - box.left, event.clientY - box.top);
      output.addEventListener("pointermove", move);
      output.addEventListener("pointerup", end);
      output.addEventListener("pointercancel", end);
    });

    function resize() {
      if (output.clientWidth === width) return;
      width = output.clientWidth;
      wideCode = false;
      draw();
    }

    if (entries.length) {
      const panel = el(
        "div",
        { className: "controls" },
        ...entries.map(([, input]) => input.node),
      );
      panel.addEventListener("input", draw);
      section.prepend(panel);
    }
    document.getElementById("app").append(section);
    resize();
    new ResizeObserver(() => requestAnimationFrame(resize)).observe(output);
  }

  function note(text) {
    return el("p", { className: "note" }, ...rich(text));
  }

  function legend(rows) {
    return kit.legend(
      rows.map(([label, value]) => ({
        label,
        color: kit.color(value, "legend: color"),
        dot: true,
      })),
    );
  }

  // A value may be a matrix, given as rows of entries.
  function matrix(rows) {
    const grid = el(
      "span",
      { className: "matrix" },
      ...rows.flat().map((entry) => el("span", {}, kit.number(entry))),
    );
    grid.style.gridTemplateColumns = `repeat(${rows[0].length}, auto)`;
    return grid;
  }

  function stats(rows) {
    const list = el(
      "dl",
      { className: "stats" },
      ...rows.map(([label, value]) =>
        el(
          "div",
          {},
          el("dt", {}, String(label)),
          el(
            "dd",
            {},
            Array.isArray(value?.[0])
              ? matrix(value)
              : typeof value === "number"
                ? kit.number(Number(value.toPrecision(4)))
                : String(value),
          ),
        ),
      ),
    );
    // Full rows only: four values stand as four or as two by two, never 3 + 1.
    const count = rows.length;
    list.style.setProperty("--wide", count <= 5 ? count : Math.ceil(count / 2));
    list.style.setProperty("--narrow", count <= 3 ? count : count % 3 ? 2 : 3);
    return list;
  }

  function code(source, highlighted = []) {
    const lines = Array.isArray(source)
      ? source
      : String(source)
          .replace(/^\n|\n\s*$/g, "")
          .split("\n");
    for (const line of highlighted)
      if (!Number.isInteger(line) || line < 1 || line > lines.length)
        throw new RangeError(
          `code highlighted line ${line} must be from 1 to ${lines.length}`,
        );
    return el(
      "pre",
      { className: "code" },
      el(
        "code",
        {},
        ...lines.map((line, index) =>
          el(
            highlighted.includes(index + 1) ? "mark" : "span",
            {},
            `${line}\n`,
          ),
        ),
      ),
    );
  }

  // Shared by the drawing components.
  const kit = (() => {
    const FONT = "12px system-ui, sans-serif";
    const pen = document.createElement("canvas").getContext("2d");

    function svg(name, attributes = {}, ...children) {
      const node = document.createElementNS("http://www.w3.org/2000/svg", name);
      for (const key in attributes)
        if (attributes[key] != null) node.setAttribute(key, attributes[key]);
      node.append(...children);
      return node;
    }

    function textWidth(text, font = FONT) {
      pen.font = font;
      return pen.measureText(String(text)).width;
    }

    function fit(value, room, font) {
      const text = String(value);
      if (textWidth(text, font) <= room) return text;
      const letters = Array.from(text);
      while (
        letters.length &&
        textWidth(letters.join("") + "…", font) > room
      )
        letters.pop();
      return letters.join("").trimEnd() + "…";
    }

    function color(value, name = "color") {
      if (value == null) return null;
      if (![1, 2, 3, 4, 5, 6].includes(value))
        throw new RangeError(`${name} must be an integer from 1 to 6`);
      return `var(--c${value})`;
    }

    const tint = (paint, percent = 18) =>
      `color-mix(in srgb, ${paint} ${percent}%, var(--paper))`;

    const number = (value) =>
      typeof value === "number"
        ? String(Number(value.toPrecision(6))).replace("-", "−")
        : String(value);

    function ticks(lo, hi, count) {
      const rough = (hi - lo) / Math.max(1, count);
      const power = 10 ** Math.floor(Math.log10(rough));
      const step = [1, 2, 5, 10].find((n) => n * power >= rough) * power;
      const out = [];
      for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + 1e-9; i++)
        out.push(Number((i * step).toPrecision(12)) + 0);
      return out;
    }

    function pair(value, name) {
      if (
        !Array.isArray(value) ||
        !value.slice(0, 2).every(Number.isFinite) ||
        value[0] >= value[1]
      )
        throw new RangeError(`${name} must be [min, max] with min < max`);
      return value;
    }

    // Puts each label beside its anchor, clear of earlier labels and anchors.
    // Lines are pixel polylines that labels should not cover.
    function labels(items, [left, top, right, bottom], lines = []) {
      const overlap = (a, b) =>
        Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
        Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
      const taken = [];
      const ink = [];
      for (const line of lines)
        for (let i = 1; i < line.length; i++) {
          const [a, b] = [line[i - 1], line[i]];
          const count = Math.min(200, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
          for (let k = 0; k <= count; k++) {
            const t = count ? k / count : 0;
            ink.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
          }
        }
      for (const { x, y } of items) taken.push([x - 6, y - 6, x + 6, y + 6]);
      return items
        .filter((item) => item.text)
        .map((item) => {
          const w = textWidth(item.text, "600 13px system-ui, sans-serif");
          let best;
          const away = item.away ?? [1, -1];
          for (const [dx, dy] of [
            away,
            [1, -1],
            [1, 1],
            [-1, -1],
            [-1, 1],
            [0, -1.4],
            [0, 1.4],
            [2.4, 0],
            [-2.4, 0],
            [2, -2],
            [2, 2],
            [-2, -2],
            [-2, 2],
          ]) {
            const wantX = item.x + dx * 8 + (dx > 0 ? 0 : dx < 0 ? -w : -w / 2);
            const wantY = item.y + dy * 12 - 8;
            const l = Math.min(right - w - 1, Math.max(left + 1, wantX));
            const t = Math.min(bottom - 17, Math.max(top, wantY));
            const box = [l, t, l + w, t + 16];
            let cost = (Math.abs(l - wantX) + Math.abs(t - wantY)) * 4;
            cost += Math.hypot(dx, dy) * 4;
            for (const other of taken) cost += overlap(box, other);
            for (const [px, py] of ink)
              if (px > l - 2 && px < l + w + 2 && py > t && py < t + 16) cost += 24;
            if (!best || cost < best.cost - 0.5) best = { cost, box };
          }
          taken.push(best.box);
          return svg(
            "text",
            {
              x: best.box[0],
              y: best.box[1] + 13,
              fill: item.color ?? "var(--ink)",
              stroke: "var(--paper)",
              "stroke-width": 4,
              "stroke-linejoin": "round",
              "paint-order": "stroke",
              "font-size": 13,
              "font-weight": 600,
              "pointer-events": "none",
            },
            item.text,
          );
        });
    }

    function arrow(x1, y1, x2, y2, paint, attributes = {}) {
      const length = Math.hypot(x2 - x1, y2 - y1);
      const group = svg("g", { "pointer-events": "none" });
      if (length < 1) return group;
      const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
      const head = Math.min(9, length * 0.6);
      const [bx, by] = [x2 - ux * head, y2 - uy * head];
      group.append(
        svg("path", {
          d: `M${x1} ${y1}L${bx} ${by}`,
          stroke: paint,
          "stroke-width": 2.5,
          fill: "none",
          ...attributes,
        }),
        svg("path", {
          d: `M${x2} ${y2}L${bx - uy * head * 0.45} ${by + ux * head * 0.45}L${bx + uy * head * 0.45} ${by - ux * head * 0.45}z`,
          fill: paint,
        }),
      );
      return group;
    }

    function legend(items) {
      const named = items.filter((item) => item.label);
      return el(
        "div",
        { className: "legend" },
        ...named.map(({ label, color: paint, dash, dot }) => {
          const key = svg("svg", {
            width: dot ? 12 : 20,
            height: 12,
            "aria-hidden": "true",
          });
          key.append(
            dot
              ? svg("circle", { cx: 6, cy: 6, r: 5, fill: paint })
              : svg("path", {
                  d: "M0 6H20",
                  stroke: paint,
                  "stroke-width": 2.5,
                  "stroke-dasharray": dash ? "5 3" : null,
                }),
          );
          return el("span", {}, key, el("span", {}, String(label)));
        }),
      );
    }

    // State that outlives a redraw, matched by call order within one show().
    function keep(initial) {
      const { slots, draw } = scope;
      const index = scope.next++;
      if (!(index in slots)) slots[index] = initial;
      return {
        value: slots[index],
        set(value) {
          slots[index] = value;
          draw();
        },
        store(value) {
          slots[index] = value;
        },
      };
    }

    const mounted = (run) => scope.mounted.push(run);

    return {
      el,
      svg,
      rich,
      textWidth,
      fit,
      color,
      tint,
      number,
      ticks,
      pair,
      labels,
      arrow,
      legend,
      keep,
      mounted,
      FONT,
    };
  })();

  return {
    show,
    range,
    choice,
    steps,
    point,
    text,
    cell,
    ask,
    again,
    when,
    random,
    split,
    pair,
    legend,
    note,
    stats,
    code,
    kit,
  };
})();
