// Measures the figure the way a reader meets it, before the sheet of states below.
function survey(app) {
  const WIDE = 728;
  // Leaves room under the figure for the first lines of the reply.
  const SCREEN = 560;
  const CELL = 8;
  const origin = app.getBoundingClientRect();
  const tall = Math.ceil(app.scrollHeight);
  const view = app.querySelector(".view");
  const place = (box) => [box.left - origin.left, box.top - origin.top, box.right - origin.left, box.bottom - origin.top];
  const shown = (node) => node.getClientRects().length > 0;

  const ink = [];
  const sizes = new Map();
  const walk = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    if (!node.textContent.trim() || node.parentElement.closest("[hidden]")) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const boxes = [...range.getClientRects()].filter((b) => b.width > 1);
    if (!boxes.length) continue;
    boxes.forEach((b) => ink.push(place(b)));
    const scale = node.parentElement.ownerSVGElement?.getScreenCTM()?.a ?? 1;
    const size = Math.round(parseFloat(getComputedStyle(node.parentElement).fontSize) * scale);
    if (!sizes.has(size)) sizes.set(size, node.textContent.trim().slice(0, 24));
  }
  for (const node of app.querySelectorAll("input, button, .bar, .lanes li, .module button"))
    if (shown(node) && !node.closest("[hidden]")) ink.push(place(node.getBoundingClientRect()));
  for (const chart of app.querySelectorAll("svg[role=img], svg[role=group], svg:has([role=button])")) {
    const parts = [...chart.children].map((part) => part.getBoundingClientRect()).filter((b) => b.width || b.height);
    if (!parts.length) continue;
    const frame = chart.getBoundingClientRect();
    ink.push(
      place({
        left: Math.max(frame.left, Math.min(...parts.map((b) => b.left))),
        top: Math.max(frame.top, Math.min(...parts.map((b) => b.top))),
        right: Math.min(frame.right, Math.max(...parts.map((b) => b.right))),
        bottom: Math.min(frame.bottom, Math.max(...parts.map((b) => b.bottom))),
      }),
    );
  }

  const [cols, rows] = [Math.ceil(WIDE / CELL), Math.ceil(tall / CELL)];
  const full = Array.from({ length: rows }, () => new Uint8Array(cols));
  const fill = ([l, t, r, b], pad) => {
    for (let y = Math.max(0, Math.floor((t - pad) / CELL)); y < Math.min(rows, Math.ceil((b + pad) / CELL)); y++)
      for (let x = Math.max(0, Math.floor((l - pad) / CELL)); x < Math.min(cols, Math.ceil((r + pad) / CELL)); x++)
        full[y][x] = 1;
  };
  ink.forEach((box) => fill(box, 12));
  const used = full.reduce((sum, line) => sum + line.reduce((a, b) => a + b, 0), 0) / (rows * cols);

  const holes = [];
  for (let round = 0; round < 3; round++) {
    let best = null;
    const run = new Array(cols).fill(0);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) run[x] = full[y][x] ? 0 : run[x] + 1;
      for (let x = 0; x < cols; x++) {
        let low = run[x];
        for (let k = x; k >= 0 && low; k--) {
          low = Math.min(low, run[k]);
          const [w, h] = [(x - k + 1) * CELL, low * CELL];
          if (w >= 160 && h >= 96 && (!best || w * h > best.w * best.h))
            best = { x: k * CELL, y: (y - low + 1) * CELL, w, h };
        }
      }
    }
    if (!best || best.w * best.h < 28000) break;
    holes.push(best);
    fill([best.x, best.y, best.x + best.w, best.y + best.h], 0);
  }

  const names = ["controls", "headline", "lead", "note", "stats", "legend", "panels", "beside", "split", "lanes", "bars", "code", "stack", "tracks", "scroll"];
  const nameOf = (node) =>
    node.querySelector?.(".modules") ? "modules" : names.find((name) => node.classList?.contains(name)) ??
      (node.getAttribute?.("aria-label") || node.querySelector?.("[aria-label]")?.getAttribute("aria-label") || node.tagName.toLowerCase()).slice(0, 34);
  const blocks = [];
  const add = (node, depth) => {
    if (!shown(node)) return;
    const [l, t, r, b] = place(node.getBoundingClientRect()).map(Math.round);
    const name = node.matches(".panel") ? `panel "${node.querySelector("h3")?.textContent ?? ""}"` : nameOf(node);
    let line = `${"  ".repeat(depth)}${name} ${r - l}x${b - t} at ${l},${t}`;
    if (node.matches(".panel")) {
      const end = Math.max(...[...node.children].map((kid) => kid.getBoundingClientRect().bottom)) - origin.top;
      if (b - end > 70) line += `, ${Math.round(b - end - 14)} of its height is blank`;
    }
    blocks.push(line);
    if (node.matches(".panels, .split, .beside")) [...node.children].forEach((kid) => add(kid, depth + 1));
  };
  const panel = app.querySelector(".controls");
  if (panel) add(panel, 0);
  [...(view?.children ?? [])].forEach((node) => add(node, 0));

  const advice = [];
  if (tall > SCREEN) advice.push(`${tall} tall is ${(tall / SCREEN).toFixed(1)} screens. Aim for one, ${SCREEN}: put blocks side by side, or drop one.`);
  for (const hole of holes) {
    const near = blocks.length && [...(view?.children ?? [])].find((node) => {
      const [, t, , b] = place(node.getBoundingClientRect());
      return hole.y + hole.h / 2 >= t && hole.y + hole.h / 2 <= b;
    });
    advice.push(`empty ${hole.w}x${hole.h} at ${hole.x},${hole.y}${near ? ` in the row of ${nameOf(near)}` : ""}. Move a block there, or let its neighbor grow.`);
  }
  // A centered drawing splits its spare room in two, so no single gap looks large. Judge the row as a whole.
  const lonely = [...(view?.children ?? [])].filter((node) => {
    const box = node.getBoundingClientRect();
    return node.matches("svg") && box.height > 60 && box.width < WIDE * 0.62;
  });
  for (const node of lonely) {
    const [l, t, r, b] = place(node.getBoundingClientRect()).map(Math.round);
    advice.push(`${nameOf(node)} uses ${r - l} of ${WIDE} across for ${b - t} of height. Put it into the panel it belongs to, or beside another block in panels.`);
    if (!holes.some((hole) => hole.y < b && hole.y + hole.h > t)) {
      if (l > 60) holes.push({ x: 0, y: t, w: l - 12, h: b - t });
      if (WIDE - r > 60) holes.push({ x: r + 12, y: t, w: WIDE - r - 12, h: b - t });
    }
  }
  const blank = [...(view?.querySelectorAll("[data-blank]") ?? [])].filter((grid) => grid.dataset.blank > 0.5);
  if (blank.length && app.querySelector(".steps"))
    advice.push(`${Math.round(Math.max(...blank.map((grid) => grid.dataset.blank)) * 100)}% of a grid or chart is blank when the figure opens. Start on a later step, where the difference shows.`);
  for (const card of view?.querySelectorAll(".panel") ?? []) {
    const end = Math.max(...[...card.children].map((kid) => kid.getBoundingClientRect().bottom));
    const spare = Math.round(card.getBoundingClientRect().bottom - end - 14);
    if (spare > 80)
      advice.push(`the lower ${spare} of panel "${card.querySelector("h3")?.textContent ?? ""}" is blank. Move a small block in there, or give this content a flat strip of its own.`);
  }
  if (panel?.offsetHeight > 104)
    advice.push(`controls take ${panel.offsetHeight} of the height. Keep them to two rows: drop the control that proves least, or make it an option of another.`);
  const small = [...sizes].filter(([size]) => size < 11);
  if (small.length) advice.push(`text of ${small.map(([size, words]) => `${size}px "${words}"`).join(", ")} is too small to read.`);

  console.log(`LAYOUT at ${WIDE}: ${tall} tall, ${Math.round(used * 100)}% filled\n${blocks.join("\n")}`.slice(0, 480));
  // T3 Code adds a gutter of 8 above and below. A height even one pixel short locks the frame and makes it scroll inside.
  console.log(`HEIGHT for html_render: ${Math.ceil((tall + 20) / 10) * 10}`);
  console.log(advice.length ? `FIX ${advice.join("\nFIX ")}`.slice(0, 480) : "LAYOUT fits one screen with no large gap.");

  const copy = app.cloneNode(true);
  copy.removeAttribute("id");
  copy.className = "state";
  const from = app.querySelectorAll("input");
  copy.querySelectorAll("input").forEach((input, i) => {
    input.name = "";
    input.value = from[i].value;
    input.checked = from[i].checked;
  });
  const board = document.createElement("div");
  board.className = "survey";
  const mark = (className, style, words) => {
    const node = document.createElement("div");
    node.className = className;
    Object.assign(node.style, style);
    node.textContent = words;
    board.append(node);
  };
  board.append(copy);
  for (const { x, y, w, h } of holes)
    mark("hole", { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }, `empty ${w}x${h}`);
  if (tall > SCREEN) mark("fold", { top: `${SCREEN}px` }, "one screen ends here");
  return board;
}

const twice = (run) => requestAnimationFrame(() => requestAnimationFrame(run));
twice(() => {
  const board = survey(document.getElementById("app"));
  document.getElementById("app").style.width = "344px";
  twice(() => {
    const app = document.getElementById("app");
    const sheet = document.createElement("div");
    sheet.id = "sheet";
    const outputs = () => [...app.querySelectorAll(".view")].map((v) => v.innerHTML).join("");
    const figures = new Map();
    const keys = new Map();
    // A key whose color is drawn nowhere sends the reader looking for something that is not there.
    const matchKeys = () => {
      const all = [...app.querySelectorAll(".view .legend > span")].map((key) => [
        key.textContent.trim(),
        key.querySelector("circle, path")?.getAttribute("fill") || key.querySelector("path")?.getAttribute("stroke") || "",
      ]);
      if (!all.some(([name]) => !keys.get(name))) return;
      const rest = app.querySelector(".view").cloneNode(true);
      rest.querySelectorAll(".legend").forEach((node) => node.remove());
      const drawn = rest.innerHTML;
      for (const [name, paint] of all) if (!keys.get(name)) keys.set(name, !/^var\(--c\d\)$/.test(paint) || drawn.includes(paint));
    };
    const fire = (input) => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
      matchKeys();
      for (const cell of app.querySelectorAll(".view .stats > div")) {
        const label = cell.firstChild.textContent;
        if (!figures.has(label)) figures.set(label, new Set());
        figures.get(label).add(cell.lastChild.textContent);
      }
    };
    const name = (input) => {
      const box = input.closest(".control");
      return (box.querySelector("label:not(.choice label), span")?.textContent ?? "").trim() || "step";
    };
    const sliders = [...app.querySelectorAll("input[type=range]")];
    const groups = [...app.querySelectorAll("[role=radiogroup]")].map((g) => [
      ...g.querySelectorAll("input"),
    ]);
    const put = (slider, value) => {
      slider.value = value;
      fire(slider);
    };
    const pick = (radio) => {
      radio.checked = true;
      fire(radio);
    };
    const start = {
      sliders: sliders.map((s) => s.value),
      radios: groups.map((g) => g.find((r) => r.checked)),
    };
    const reset = () => {
      start.radios.forEach(pick);
      sliders.forEach((s, i) => put(s, start.sliders[i]));
    };
    const problems = [];

    function snap(title) {
      const copy = app.cloneNode(true);
      copy.removeAttribute("id");
      copy.className = "state";
      const from = app.querySelectorAll("input");
      copy.querySelectorAll("input").forEach((input, i) => {
        input.name = "";
        input.value = from[i].value;
        input.checked = from[i].checked;
      });
      const head = document.createElement("b");
      head.textContent = title;
      copy.prepend(head);
      if (app.scrollWidth > app.clientWidth + 1) problems.push(`${title}: wider than a phone`);
      sheet.append(copy);
    }

    function still(slider, where) {
      if (slider.closest("[hidden]")) return;
      const count = Math.round((slider.max - slider.min) / slider.step);
      if (count > 60) return;
      let last = null;
      const same = [];
      for (let i = 0; i <= count; i++) {
        put(slider, Number(slider.min) + i * slider.step);
        const now = outputs();
        if (now === last) same.push(slider.value);
        last = now;
      }
      if (same.length)
        problems.push(`${name(slider)}${where}: nothing changes at ${same.join(", ")}`);
    }

    snap("Start");
    for (const radio of groups.length ? groups.flat() : [null]) {
      reset();
      if (radio) pick(radio);
      const lead = sliders.findLast((s) => !s.closest("[hidden]"));
      const count = lead ? Math.round((lead.max - lead.min) / lead.step) : 0;
      const lines = [];
      for (let i = 0; i <= Math.min(count, 24); i++) {
        if (lead) put(lead, Number(lead.min) + i * lead.step);
        lines.push([lead ? lead.value : "", [...app.querySelectorAll(".view .note")].map((n) => n.textContent)]);
      }
      const moving = lines.map(([at, said]) => {
        const news = said.filter((words, k) => !k || lines.some(([, other]) => other[k] !== words));
        return `${at}: ${news.join(" / ").slice(0, 160)}`;
      });
      // The preview shortens long messages, so send a few steps at a time.
      for (let i = 0; i < moving.length; i += 3)
        console.log(`[${radio?.parentNode.textContent.trim() ?? "all"}] ${moving.slice(i, i + 3).join(" | ")}`);
    }
    reset();
    const cases = groups.length
      ? groups.flatMap((group) => group.map((radio) => radio))
      : [null];
    for (const radio of cases) {
      reset();
      if (radio) pick(radio);
      const label = radio ? radio.parentNode.textContent.trim() : "";
      for (const button of app.querySelectorAll(".again:not([hidden]) button")) {
        const before = outputs();
        button.click();
        if (outputs() === before)
          problems.push(`${button.textContent}${label && ` (${label})`}: pressing it changes nothing`);
      }
      const main = sliders[sliders.length - 1];
      if (!main) {
        if (radio && radio !== start.radios[groups.findIndex((g) => g.includes(radio))]) snap(label);
        continue;
      }
      still(main, label && ` (${label})`);
      for (const end of ["min", "max"]) {
        put(main, main[end]);
        if (sheet.childElementCount < 9)
          snap(`${label ? label + ", " : ""}${name(main)} ${main.closest(".control").querySelector("output").value}`);
      }
    }
    for (const slider of sliders.slice(0, -1)) {
      reset();
      still(slider, "");
      for (const end of ["min", "max"]) {
        put(slider, slider[end]);
        if (sheet.childElementCount < 9 && !slider.closest("[hidden]"))
          snap(`${name(slider)} ${slider.value}`);
      }
    }
    matchKeys();
    for (const [name, drawn] of keys)
      if (!drawn) problems.push(`legend "${name}": nothing in the figure has its color. Give both the same color number`);
    if (sliders.length + groups.length)
      for (const [label, values] of figures)
        if (values.size === 1)
          problems.push(`"${label}" is always ${[...values][0]}: no control moves it, so say it in the reply and give the drawing its room`);
    app.remove();
    if (problems.length) {
      const list = document.createElement("p");
      list.setAttribute("role", "alert");
      list.textContent = problems.join("\n");
      document.body.append(list);
      console.warn(list.textContent);
    }
    document.body.append(board, sheet);
  });
});
