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
  panels,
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

  function widenChineseMarks(text) {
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

  // Chinese has no spaces, so browsers may break inside a word. Mark the places between words instead.
  const reader = globalThis.Intl?.Segmenter && new Intl.Segmenter("zh", { granularity: "word" });
  function words(text) {
    if (!reader || !/[\u3400-\u9fff]/.test(text)) return [text];
    const parts = [];
    for (const { segment } of reader.segment(text)) {
      const last = parts.at(-1) ?? "";
      const joins =
        !parts.length ||
        /^[\s，。、；：！？）」』”’%.,:;!?)\]]/.test(segment) ||
        /[（「『“‘(\[]$/.test(last) ||
        // Keep a number with its unit and short latin runs whole.
        (/[\dA-Za-z.,+−-]$/.test(last) && /^[\dA-Za-z.,%_]/.test(segment)) ||
        (/\d\s?$/.test(last) && /^[\u3400-\u9fff]/.test(segment) && segment.length <= 2) ||
        // The dictionary misses some words and returns them letter by letter.
        (/^[\u3400-\u9fff]$/.test(last) && /^[\u3400-\u9fff]{1,3}$/.test(segment));
      if (joins) parts[Math.max(0, parts.length - 1)] = last + segment;
      else parts.push(segment);
    }
    return parts;
  }
  const flow = (text) => words(text).flatMap((part, i) => (i ? [document.createElement("wbr"), part] : [part]));

  function rich(text) {
    return emphasis(widenChineseMarks(String(text).replace(/\n\s*\n/g, "\n")));
  }

  function emphasis(text) {
    return text
      .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
      .filter(Boolean)
      .map((part) => {
        if (/^\*\*[^*]+\*\*$/.test(part))
          return el("strong", {}, ...emphasis(part.slice(2, -2)));
        if (/^`[^`]+`$/.test(part)) return el("code", {}, part.slice(1, -1));
        return flow(part);
      })
      .flat();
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

  function range(label, min, max, step = 1, initial = min, marks = []) {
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
    if (!Array.isArray(marks) || !marks.every((at) => at >= min && at <= max && Math.abs((at - min) / step - Math.round((at - min) / step)) < 1e-6))
      throw new RangeError(`range("${label}") marks must be values the slider can stop at`);
    const id = `control-${++nextId}`;
    const digits = Math.max(decimals(min), decimals(step));
    const input = el("input", { type: "range", id });
    Object.assign(input, { min, max, step, value: initial });
    const output = el("output", { htmlFor: id });
    const track = rail(input);
    const nudge = (name, path, by) => {
      const button = el("button", { type: "button" }, icon(path));
      button.setAttribute("aria-label", `${name}: ${label}`);
      button.addEventListener("click", () => {
        by < 0 ? input.stepDown() : input.stepUp();
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      return button;
    };
    const less = nudge("Less", "M4 7.25h8v1.5H4z", -1);
    const more = nudge("More", "M7.25 4h1.5v3.25H12v1.5H8.75V12h-1.5V8.75H4v-1.5h3.25z", 1);
    // Values the reply speaks of stand under the line, one press away.
    const spots = marks.map((value) => {
      const name = String(Number(value.toFixed(digits))).replace("-", "−");
      const spot = el("button", { type: "button", className: "spot" }, name);
      spot.setAttribute("aria-label", `${label}: ${name}`);
      spot.style.setProperty("--stop", (value - min) / (max - min));
      spot.addEventListener("click", () => {
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      return spot;
    });
    track.node.append(...spots);
    const sync = () => {
      const value = input.valueAsNumber;
      spots.forEach((spot, i) => spot.classList.toggle("on", Math.abs(marks[i] - value) < step / 2));
      output.value = value.toFixed(digits);
      less.disabled = value <= min;
      more.disabled = value + step > max + step / 1e6;
      track.fill((value - min) / (max - min));
    };
    input.addEventListener("input", sync);
    sync();
    return control(
      el(
        "div",
        { className: marks.length ? "control range spotted" : "control range", style: roomFor(label, 220) },
        el("label", { htmlFor: id }, ...flow(String(label))),
        track.node,
        el("div", { className: "nudge" }, less, output, more),
      ),
      () => input.valueAsNumber,
      (value) => {
        input.value = value;
        sync();
      },
    );
  }

  // A long name takes a wider share of the row instead of squeezing its slider.
  const roomFor = (label, track) =>
    `--basis: ${Math.ceil(Math.min(300, kit.textWidth(label, "13px system-ui")) + track)}px`;

  // A slider drawn as a line with a knob. Dots mark the stops while there are few enough to aim at.
  function rail(input) {
    const node = el("span", { className: "rail" }, input);
    return {
      node,
      fill: (part) => node.style.setProperty("--at", part),
      stops(count) {
        node.querySelectorAll("i").forEach((dot) => dot.remove());
        if (count < 2 || count > 24) return;
        for (let i = 0; i <= count; i++) {
          const dot = el("i");
          dot.style.setProperty("--stop", i / count);
          input.before(dot);
        }
      },
    };
  }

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
    const track = rail(input);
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
    const back = button("Previous step", "M12 3.5v9L5.5 8zM3.5 3.5H5v9H3.5z", () => {
      stop();
      go(input.valueAsNumber - 1);
    });
    const next = button("Next step", "M4 3.5v9L10.5 8zM11 3.5h1.5v9H11z", () => {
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
      output.value = `${index} / ${last}`;
      track.fill(index / (last || 1));
      if (track.count !== last) track.stops((track.count = last));
      back.disabled = index === 0;
      next.disabled = index === last;
    };
    input.addEventListener("input", sync);
    input.addEventListener("pointerdown", () => timer && stop());
    sync();
    return control(
      el(
        "div",
        { className: "control steps", style: roomFor(label, 300) },
        ...(label ? [el("span", {}, ...flow(String(label)))] : []),
        el("div", { className: "player" }, back, play, next),
        track.node,
        output,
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
    const node =
      el(
        "div",
        { className: "control text" },
        el("label", { htmlFor: id }, String(label)),
        input,
        hint,
      );
    const room = Math.max(8, Array.from(String(initial)).length + 1) * 8.5 + kit.textWidth(label, "13px system-ui") + 34;
    node.style.flexBasis = `${Math.ceil(room)}px`;
    return control(
      node,
      () => value,
      (next) => {
        input.value = next;
        take();
      },
    );
  }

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

  function when(input, applies) {
    if (!controls.has(input) || typeof applies !== "function")
      throw new TypeError("when(control, ({other}) => true or false)");
    input.applies = applies;
    return input;
  }

  function random(seed = 1) {
    let state = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), state | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function unwrapped(view) {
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

  let codeStaysWide = false;

  function split(width, left, right, share = 0.5, side = width >= 560) {
    const gap = side && width < 560 ? 12 : 24;
    const room = width - gap;
    const a = side ? Math.floor(room * share) : width;
    const b = side ? room - a : width;
    const node = el(
      "div",
      { className: "split" },
      el("div", {}, ...unwrapped(left(a))),
      el("div", {}, ...unwrapped(right(b))),
    );
    if (side && width >= 560) {
      const widths = [a, b].flatMap((room, i) =>
        [...node.children[i].querySelectorAll(".code")].map((c) => codeWidth(c) > room),
      );
      codeStaysWide ||= widths.includes(true);
      if (codeStaysWide && widths.length) return split(width, left, right, share, false);
    }
    if (side) {
      node.style.gridTemplateColumns = `${a}px ${b}px`;
      node.style.columnGap = `${gap}px`;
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
    50 +
    Math.max(
      ...node.textContent.split("\n").map((line) => kit.textWidth(line, "12px monospace")),
    );

  function pair(width, left, right) {
    return split(width, left, right, 0.5, true);
  }

  function panels(width, ...columns) {
    const parts = columns.map((column) => {
      const [title, make, share] = column;
      if (typeof make !== "function")
        throw new TypeError('panels: give each panel as ["Title", w => [shapes], share]');
      return { title, make, share };
    });
    const GAP = 14;
    const EDGE = 30;
    const count = parts.length;
    const side = count > 1 && width >= (count > 2 ? 640 : 560);
    const room = width - GAP * (count - 1);
    const draw = (widths, talls = []) =>
      parts.map(({ title, make }, i) => {
        kit.tall = talls[i];
        const made = [make(Math.floor(widths[i]) - EDGE)]
          .flat(Infinity)
          .filter((item) => item != null && item !== false)
          .map((item) => (typeof item === "string" ? note(item) : item));
        kit.tall = undefined;
        return el("section", { className: "panel" }, ...(title ? [el("h3", {}, ...rich(title))] : []), ...made);
      });
    const board = el("div", { className: "panels" });
    board.style.gap = `${GAP}px`;
    const chosen = kit.keep(null);
    const now = scope.next;
    if (!side) {
      board.append(...draw(parts.map(() => width)));
      return board;
    }
    const makeup = (panel) =>
      [...panel.children].map((node) => node.tagName + (node.getAttribute("class") ?? "")).join();
    const alike = (cards) => new Set(cards.map(makeup)).size === 1;
    const split = (weights) => {
      const sum = weights.reduce((a, b) => a + b, 0);
      return weights.map((weight) => (room * weight) / sum);
    };
    let weights = parts.map(({ share }) => share ?? 1);
    if (new Set(weights).size === 1) {
      if (chosen.value?.width !== width) {
        const options =
          count === 2
            ? [[1, 1], [4, 5], [5, 4], [2, 3], [3, 2], [1, 2], [2, 1]]
            : [weights, ...weights.map((_, i) => weights.map((_, k) => (k === i ? 1.6 : 1)))];
        const ruler = el("div", { className: "ruler" });
        document.body.append(ruler);
        const hooks = scope.mounted.length;
        let best;
        for (const option of options) {
          const widths = split(option);
          const drawn = draw(widths);
          scope.next = now;
          // Cards built from the same parts are there to be compared, so they stay equal.
          if (best && alike(drawn)) break;
          drawn.forEach((panel, i) => (panel.style.width = `${widths[i]}px`));
          ruler.replaceChildren(...drawn);
          const heights = drawn.map((panel) => panel.offsetHeight);
          // A lone plot can grow to the height of its neighbor instead of leaving the card half empty.
          const talls = drawn.map((panel, i) => {
            const blank = Math.max(...heights) - heights[i];
            return panel.querySelectorAll(".plot").length === 1 && blank > 24 ? 240 + Math.min(blank, 130) : undefined;
          });
          const cut = drawn.reduce(
            (total, panel) =>
              total +
              [...panel.querySelectorAll(".scroll")].reduce((t, s) => t + s.scrollWidth - s.clientWidth, 0) +
              [...panel.querySelectorAll(".code")].reduce(
                (t, block) => {
                  const over = codeWidth(block) - block.clientWidth;
                  // Code a little too wide is set slightly smaller, which costs less than a small drawing.
                  return t + (over <= 0 ? 0 : block.clientWidth / codeWidth(block) > 0.88 ? 6 : 15 + over);
                },
                0,
              ),
            0,
          );
          // A chart or a graph can always shrink, so the lowest layout would squeeze it. It carries the point, so it keeps its half.
          const pinched = drawn.reduce(
            (sum, panel, i) => sum + (panel.querySelector(".plot, [data-graph]") ? Math.max(0, 1 / count - widths[i] / room) * 600 : 0),
            0,
          );
          const price =
            Math.max(...heights) + 0.3 * (Math.max(...heights) - Math.min(...heights)) + cut * 4 + pinched;
          if (!best || price < best.price - 6) best = { price, option, talls };
        }
        ruler.remove();
        scope.mounted.length = hooks;
        chosen.store({ width, ...best });
      }
      weights = scope.slots[now - 1].option;
    }
    const widths = split(weights);
    board.style.gridTemplateColumns = widths.map((w) => `${w}px`).join(" ");
    board.append(...draw(widths, scope.slots[now - 1]?.talls));
    // Compared cards share their rows, so a longer caption on one side does not push its drawing lower.
    const cards = [...board.children];
    const lines = cards[0].childElementCount;
    if (alike(cards) && cards.every((card) => card.childElementCount === lines)) {
      board.style.rowGap = "0";
      for (const card of cards)
        Object.assign(card.style, { display: "grid", gridRow: `span ${lines}`, gridTemplateRows: "subgrid", rowGap: "12px" });
    }
    // A drawing much shorter than its card sits in the middle. Drawings of like height share a top edge.
    scope.mounted.push(() => {
      if (alike([...board.children])) {
        // Grids of different length start at the same place, so equal positions sit across from each other.
        for (let k = 0; k < lines; k++) {
          const grids = cards.map((card) => card.children[k]);
          // Keys that need a different number of lines would push one chart lower than the other.
          const keys = grids.map((node) => node.querySelector(":scope > .plot-names"));
          if (keys.every(Boolean)) {
            const tallest = Math.max(...keys.map((key) => key.offsetHeight));
            for (const key of keys) key.style.minHeight = `${tallest}px`;
          }
          if (!grids.every((node) => node.matches("svg[data-grid]"))) continue;
          const most = Math.max(...grids.map((node) => node.clientWidth));
          for (const node of grids) node.style.marginInline = `${Math.max(0, (node.parentNode.clientWidth - 28 - most) / 2)}px auto`;
        }
        return;
      }
      for (const panel of board.children) {
        const drawings = panel.querySelectorAll(":scope > :not(h3)");
        if (drawings.length === 1 && drawings[0].matches("svg") && drawings[0].getBoundingClientRect().height < panel.clientHeight * 0.55)
          drawings[0].classList.add("alone");
      }
    });
    return board;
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

    const looked = new Set();
    for (const [key, { land = {}, node, read }] of entries) {
      // Options that only move sliders are named by those numbers. Once a slider moves away, none is chosen.
      const sliders = Object.entries(land)
        .map(([target, values]) => ({
          values,
          moved: inputs[target],
          slider: inputs[target]?.resolve ? null : inputs[target]?.node.querySelector("input[type=range]"),
        }))
        .filter(({ slider }) => slider);
      const count = Math.max(0, ...sliders.map(({ values }) => values.length));
      const places = Array.from({ length: count }, (_, i) => sliders.map(({ values }) => values[i]).join());
      if (count && new Set(places).size === count)
        for (const { moved } of sliders)
          moved.node.addEventListener("input", () =>
            node.classList.toggle(
              "left",
              !looked.has(key) && sliders.some(({ slider, values }) => values[read()] != null && slider.valueAsNumber !== values[read()]),
            ),
          );
      for (const [target, values] of Object.entries(land)) {
        const write = inputs[target]?.write;
        if (!write)
          throw new TypeError(`choice "${key}" cannot move a control named "${target}"`);
        node.addEventListener("input", () => {
          const value = values[read()];
          if (value != null) write(value);
        });
        node.addEventListener("input", () => node.classList.remove("left"));
      }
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

    // A key whose color is not on screen at this step steps back, and returns when the color does.
    function dimAbsent() {
      const keys = [...output.querySelectorAll(".legend > span")];
      if (keys.length < 3) return;
      const rest = output.cloneNode(true);
      rest.querySelectorAll(".legend").forEach((node) => node.remove());
      const drawn = rest.innerHTML;
      for (const key of keys) {
        const paint = key.querySelector("circle, path")?.getAttribute("fill");
        if (/^var\(--c\d\)$/.test(paint ?? "") && !drawn.includes(paint)) key.classList.add("absent");
      }
    }

    function mergeNames() {
      // "Split tax" on the curve and "Split tax: only the part above" in a legend are one entry.
      const drawn = [...output.querySelectorAll(".plot-names > span")];
      for (const key of output.querySelectorAll(".legend > span")) {
        const long = key.textContent.trim();
        const paint = key.querySelector("circle, path")?.getAttribute("fill") ?? "";
        const same = drawn.find((name) => {
          const short = name.textContent.trim();
          return long.length > short.length && long.startsWith(short) && name.querySelector("path").getAttribute("stroke") === paint;
        });
        if (!same) continue;
        same.lastChild.replaceChildren(...flow(long));
        key.remove();
      }
    }

    function dropRepeatedNames() {
      mergeNames();
      const named = new Set(
        [...output.querySelectorAll(".plot-names > span")].map((key) => key.textContent),
      );
      for (const legend of output.querySelectorAll(".legend:not(.counts)")) {
        for (const key of [...legend.children]) {
          if (named.has(key.textContent)) key.remove();
          named.add(key.textContent);
        }
        if (!legend.childElementCount) legend.remove();
      }
    }

    function beside(items) {
      if (width < 560) return items;
      const out = [];
      const span = (item) => Number(item?.getAttribute?.("width")) || Infinity;
      for (let i = 0; i < items.length; i++) {
        if (
          items[i].matches?.(".code") &&
          Number.isFinite(span(items[i + 1])) &&
          !(codeStaysWide ||= codeWidth(items[i]) + span(items[i + 1]) + 28 > width)
        ) {
          const [source, drawn] = [items[i], items[i + 1]];
          const keys = [];
          i++;
          while (items[i + 1]?.matches?.(".legend")) keys.push(items[++i]);
          drawn.style.margin = "0";
          const row = el("div", { className: "beside" }, source, el("div", {}, drawn, ...keys));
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

    // Two short drawings in a row, each under its own heading, read better as a pair.
    function couple(items) {
      if (width < 560) return items;
      const limit = (width - 14) / 2 - 30;
      const small = (node) => node?.matches?.("svg") && Number(node.getAttribute("width")) <= limit;
      const out = [];
      for (let i = 0; i < items.length; i++) {
        const [title, one, next, two] = items.slice(i, i + 4);
        const heading = (node) => node?.matches?.(".note") && node.textContent.length < 60;
        if (!heading(title) || !small(one) || !heading(next) || !small(two)) {
          out.push(items[i]);
          continue;
        }
        const card = (head, drawing) =>
          el("section", { className: "panel" }, el("h3", {}, ...head.childNodes), drawing);
        const board = el("div", { className: "panels" }, card(title, one), card(next, two));
        Object.assign(board.style, { gap: "14px", gridTemplateColumns: "repeat(2, minmax(0, 1fr))" });
        out.push(board);
        i += 3;
      }
      return out;
    }

    // The key goes under the drawing it explains, so the drawing comes right after the conclusion.
    function sink(items) {
      const out = [...items];
      const drawing = (node) => node.matches?.("svg, .stack, .panels, .split, .scroll, .plot, .lanes");
      if (width < 560) {
        // A phone shows one drawing at a time, so its key comes first, above the drawings it covers and their titles.
        for (let i = 1; i < out.length; i++) {
          if (!out[i].matches?.(".legend") || !drawing(out[i - 1])) continue;
          let to = i - 1;
          while (to > 1 && (drawing(out[to - 1]) || out[to - 1].matches?.(".note"))) to--;
          if (to === 1 && drawing(out[0])) to = 0;
          out.splice(to, 0, ...out.splice(i, 1));
        }
        return out;
      }
      if (out.filter(drawing).length > 1) return out;
      for (let i = 0; i < out.length - 1; i++)
        if (out[i].matches?.(".legend") && out[i + 1].matches?.("svg, .stack, .panels, .split, .scroll")) {
          [out[i], out[i + 1]] = [out[i + 1], out[i]];
          i++;
        }
      return out;
    }

    function arrange(all) {
      const [lead, ...others] = sink(all);
      const items = [lead, ...couple(others)];
      const [first, second, ...rest] = items;
      if (!first.matches?.(".note")) return beside(items);
      first.classList.add("lead");
      if (second?.matches?.(".stats") && width < 560 && !second.querySelector(".matrix")) {
        const cells = [...second.children];
        const room = width / Math.min(3, cells.length) - 14;
        const tight = cells.some(
          (cell) =>
            kit.textWidth(cell.firstChild.textContent, "13px system-ui") > room ||
            kit.textWidth(cell.lastChild.textContent, "600 20px system-ui") > room,
        );
        if (tight || held.get("lines")) {
          held.set("lines", true);
          second.classList.add("lines");
        }
      }
      if (!second?.matches?.(".stats") || width < 560 || second.childElementCount > 3)
        return [first, ...beside(items.slice(1))];
      // Numbers with short names sit beside the conclusion. Longer names would wrap and lose their line,
      // so they get a row of their own.
      const room = [...second.children].reduce(
        (sum, cell) =>
          sum +
          22 +
          Math.max(
            kit.textWidth(cell.firstChild.textContent, "13px system-ui"),
            kit.textWidth(cell.lastChild.textContent, "600 20px system-ui"),
          ),
        0,
      );
      const long = held.get("strip") || room > width * 0.46;
      if (long) held.set("strip", true);
      if (long && !second.querySelector(".matrix")) {
        second.classList.add("strip");
        return [first, second, ...beside(rest)];
      }
      return [el("div", { className: "headline" }, first, second), ...beside(rest)];
    }

    // Captions differ in length from step to step. Hold the tallest so the figure stays still.
    const held = new Map();
    function settle() {
      for (const name of [".lead", ".headline .stats"]) {
        const node = output.querySelector(name);
        if (!node) continue;
        const key = `${name} ${width}`;
        const [w, h] = held.get(key) ?? [0, 0];
        const box = [Math.max(w, name === ".lead" ? 0 : node.offsetWidth), Math.max(h, node.offsetHeight)];
        held.set(key, box);
        if (box[0]) node.style.minWidth = `${box[0]}px`;
        node.style.minHeight = `${box[1]}px`;
      }
    }

    function render() {
      const values = Object.fromEntries(
        entries.map(([key, input]) => [key, input.read()]),
      );
      // Note which options the figure itself looks at. The others only move sliders.
      for (const [key, { land }] of entries) {
        if (!land) continue;
        const value = values[key];
        Object.defineProperty(values, key, { enumerable: true, get: () => (looked.add(key), value) });
      }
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
      const focused = output.contains(document.activeElement)
        ? [...output.querySelectorAll("[tabindex],button")].indexOf(
            document.activeElement,
          )
        : -1;
      output.replaceChildren(
        ...arrange(items.map((item) => (typeof item === "string" ? note(item) : item))),
      );
      settle();
      dropRepeatedNames();
      for (const box of output.querySelectorAll(".scroll")) {
        const mark = () =>
          box.classList.toggle("more", box.scrollLeft + box.clientWidth < box.scrollWidth - 4);
        box.addEventListener("scroll", mark, { passive: true });
        mark();
      }
      for (const block of output.querySelectorAll(".code")) {
        // A slightly smaller size is easier to read than a line that breaks.
        const need = codeWidth(block);
        const have = block.clientWidth;
        if (have && need > have && have / need > 0.8) block.style.fontSize = `${Math.floor((120 * have) / need) / 10}px`;
      }
      for (const run of mounted) run();
      dimAbsent();
      if (focused >= 0)
        output
          .querySelectorAll("[tabindex],button")
          [focused]?.focus({ preventScroll: true });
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

    // Marks close to each other move their names apart, within the line. The ticks stay where the values are.
    function spreadSpots() {
      for (const line of section.querySelectorAll(".spotted .rail")) {
        const control = line.closest(".control");
        const spots = [...line.querySelectorAll(".spot")]
          .map((node) => ({
            node,
            stop: Number(node.style.getPropertyValue("--stop")),
            half: kit.textWidth(node.textContent, "600 11px system-ui") / 2 + 4,
          }))
          .sort((a, b) => a.stop - b.stop);
        const need = (list) => list.reduce((sum, { half }) => sum + 2 * half, 0);
        // On a phone the slider takes the whole line when its marks need the room.
        control.classList.remove("own-line");
        control.classList.toggle("own-line", width < 480 && need(spots) > line.clientWidth);
        const long = line.clientWidth;
        const knob = parseFloat(getComputedStyle(line).getPropertyValue("--knob")) || 16;
        for (const spot of spots) {
          spot.at = spot.x = knob / 2 + (long - knob) * spot.stop;
          spot.node.classList.remove("bare");
        }
        const shown = [...spots];
        while (shown.length > 2 && need(shown) > long + 8) {
          // Still too many: the mark closest to its neighbors keeps its tick and loses its name.
          let tight = 1;
          const span = (k) => shown[k + 1].at - shown[k - 1].at;
          for (let k = 2; k < shown.length - 1; k++) if (span(k) < span(tight)) tight = k;
          shown.splice(tight, 1)[0].node.classList.add("bare");
        }
        for (let pass = 0; pass < 24; pass++) {
          for (let k = 1; k < shown.length; k++) {
            const [a, b] = [shown[k - 1], shown[k]];
            const lap = a.x + a.half - (b.x - b.half);
            if (lap > 0) {
              a.x -= lap / 2;
              b.x += lap / 2;
            }
          }
          for (const spot of shown) spot.x = Math.max(spot.half - 4, Math.min(long - spot.half + 4, spot.x));
        }
        for (const { node, at, x } of spots) node.style.setProperty("--shift", `${(x - at).toFixed(1)}px`);
      }
    }

    // T3 Code sizes the frame when the figure opens. A step that grows later would scroll inside it,
    // so walk the steps once and keep room for the tallest.
    function reserve() {
      section.style.minHeight = "";
      const sliders = [...section.querySelectorAll(".controls input[type=range]")];
      const groups = [...section.querySelectorAll(".controls [role=radiogroup]")].map((group) => [
        ...group.querySelectorAll("input"),
      ]);
      if (!sliders.length && !groups.length) return;
      const start = { sliders: sliders.map((s) => s.value), radios: groups.map((g) => g.find((r) => r.checked)) };
      const fire = (input) => input.dispatchEvent(new Event("input", { bubbles: true }));
      const words = [...section.querySelectorAll(".controls input[type=text]")].map((input) => [input, input.value]);
      const open = section.offsetHeight;
      const until = performance.now() + 250;
      let most = open;
      const at = (slider, share) => {
        if (performance.now() > until || slider.closest("[hidden]")) return;
        const [min, max, step] = [slider.min, slider.max, slider.step].map(Number);
        slider.value = min + Math.round(((max - min) * share) / step) * step;
        fire(slider);
        most = Math.max(most, section.offsetHeight);
      };
      const cases = [null, ...groups.flatMap((group, i) => group.map((radio) => [radio, start.radios[i]]))];
      // The landing and last steps of every case come first, the steps between only while there is time.
      for (const shares of [[1], [0.5, 0], [0.75, 0.25], [0.9, 0.6, 0.4, 0.1]])
        for (const one of cases) {
          if (performance.now() > until) break;
          if (one) {
            one[0].checked = true;
            fire(one[0]);
            most = Math.max(most, section.offsetHeight);
          }
          const lead = sliders.findLast((slider) => !slider.closest("[hidden]"));
          if (lead) for (const share of shares) at(lead, share);
          if (!one) {
            for (const slider of sliders)
              if (slider !== lead)
                for (const share of shares) {
                  const was = slider.value;
                  at(slider, share);
                  slider.value = was;
                  fire(slider);
                }
            continue;
          }
          one[1].checked = true;
          fire(one[1]);
        }
      for (const radio of start.radios) {
        radio.checked = true;
        fire(radio);
      }
      for (const [input, value] of words)
        if (input.value !== value) {
          input.value = value;
          fire(input);
        }
      sliders.forEach((slider, i) => {
        slider.value = start.sliders[i];
        fire(slider);
      });
      section.querySelectorAll(".left").forEach((node) => node.classList.remove("left"));
      slots.length = 0;
      draw();
      if (most > section.offsetHeight) section.style.minHeight = `${Math.min(most, open + 220)}px`;
    }

    // Two sliders in a row are usually compared, so they share a line if that costs no height.
    function pairSliders() {
      const panel = section.querySelector(":scope > .controls");
      if (!panel) return;
      panel.querySelectorAll(":scope > .turn").forEach((node) => node.remove());
      if (width < 560) return;
      const top = (node) => Math.round(node.getBoundingClientRect().top + node.offsetHeight / 2);
      const nodes = [...panel.children].filter((node) => node.offsetHeight);
      for (const node of nodes) node.classList.remove("half");
      nodes.forEach((one, i) => {
        const two = nodes[i + 1];
        if (!two?.matches(".range") || !one.matches(".range") || top(one) === top(two)) return;
        // Long names keep two sliders apart although half a line each would do.
        const fits = [one, two].every(
          (node) => kit.textWidth(node.querySelector("label").textContent, "13px system-ui") + 200 < width / 2,
        );
        if (!fits || one.matches(".half")) return;
        const height = panel.offsetHeight;
        for (const node of [one, two]) node.classList.add("half");
        if (panel.offsetHeight >= height) for (const node of [one, two]) node.classList.remove("half");
      });
      for (let i = 1; i < nodes.length - 1; i++) {
        const [before, one, two] = nodes.slice(i - 1, i + 2);
        if (!one.matches(".range") || !two.matches(".range") || before.matches(".range")) continue;
        if (Math.abs(top(before) - top(one)) > 6 || Math.abs(top(one) - top(two)) < 6) continue;
        const height = panel.offsetHeight;
        const turn = el("i", { className: "turn" });
        one.before(turn);
        if (panel.offsetHeight > height + 6 || Math.abs(top(one) - top(two)) > 6) turn.remove();
      }
    }

    function resize() {
      if (output.clientWidth === width) return;
      width = output.clientWidth;
      pairSliders();
      spreadSpots();
      codeStaysWide = false;
      draw();
      reserve();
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
      rows.map(([label, value, dash]) => ({
        label,
        color: kit.color(value, "legend: color"),
        dash,
        dot: !dash,
      })),
    );
  }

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
          el("dt", {}, ...flow(String(label))),
          el(
            "dd",
            {},
            Array.isArray(value?.[0])
              ? matrix(value)
              : typeof value === "number"
                ? kit.amount(value)
                : String(value).replace(/^[-−](?=0(\.0*)?$)/, ""),
          ),
        ),
      ),
    );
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
    // An entry is a line number, or [number, "part"] when only a part of the line runs, such as a callback.
    const lit = new Map(highlighted.map((entry) => (Array.isArray(entry) ? entry : [entry, null])));
    for (const [line, part] of lit) {
      if (!Number.isInteger(line) || line < 1 || line > lines.length)
        throw new RangeError(
          `code highlighted line ${line} must be from 1 to ${lines.length}`,
        );
      if (part && !lines[line - 1].includes(part))
        throw new RangeError(`code line ${line} has no "${part}"`);
    }
    return el(
      "pre",
      { className: "code" },
      el(
        "code",
        {},
        ...lines.map((line, index) => {
          const part = lit.get(index + 1);
          if (!part) return el(lit.has(index + 1) ? "mark" : "span", {}, `${line}\n`);
          const at = line.indexOf(part);
          return el(
            "mark",
            { className: "part" },
            line.slice(0, at),
            el("b", {}, part),
            `${line.slice(at + part.length)}\n`,
          );
        }),
      ),
    );
  }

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

    // Whole numbers stay exact, others keep four digits. Long ones get separators.
    const amount = (value) => {
      const n = Number.isInteger(value) && Math.abs(value) < 1e15 ? value : Number(value.toPrecision(4));
      return Math.abs(n) >= 1e4 && Math.abs(n) < 1e15
        ? n.toLocaleString("en-US").replace("-", "−")
        : number(n);
    };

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
          return el("span", {}, key, el("span", {}, ...flow(String(label))));
        }),
      );
    }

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
      words,
      amount,
      flow,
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
    panels,
    legend,
    note,
    stats,
    code,
    kit,
  };
})();
