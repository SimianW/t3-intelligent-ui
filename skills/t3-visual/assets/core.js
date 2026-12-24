const { show, range, choice, note, stats, code } = (() => {
  const controls = new WeakSet();
  let nextId = 0;

  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function control(node, read) {
    const result = { node, read };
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
    const sync = () => {
      const value = input.valueAsNumber;
      output.value = value.toFixed(digits);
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
        { className: "control" },
        el("label", { htmlFor: id }, String(label)),
        output,
        input,
      ),
      () => input.valueAsNumber,
    );
  }

  function choice(label, options, initial = 0) {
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
    return control(
      el(
        "div",
        { className: "control" },
        el("span", { id: name }, String(label)),
        group,
      ),
      () => inputs.findIndex((input) => input.checked),
    );
  }

  function show(inputs, view) {
    if (typeof inputs === "function") [inputs, view] = [{}, inputs];
    if (typeof view !== "function")
      throw new TypeError("show(controls, view) needs a view function");
    const entries = Object.entries(inputs);
    for (const [key, input] of entries)
      if (!controls.has(input))
        throw new TypeError(
          `show control "${key}" must be created by range() or choice()`,
        );

    const output = el("div", { className: "view" });
    const section = el("section", { className: "visual" }, output);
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

    function render() {
      const values = Object.fromEntries(
        entries.map(([key, input]) => [key, input.read()]),
      );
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
      output.replaceChildren(...items);
    }

    function resize() {
      if (output.clientWidth === width) return;
      width = output.clientWidth;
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
    return el("p", { className: "note" }, String(text));
  }

  function stats(rows) {
    return el(
      "dl",
      { className: "stats" },
      ...rows.map(([label, value]) =>
        el("div", {}, el("dt", {}, String(label)), el("dd", {}, String(value))),
      ),
    );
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

  return { show, range, choice, note, stats, code };
})();
