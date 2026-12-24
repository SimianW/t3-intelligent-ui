// Turns a built view into a sheet of its states at phone width.
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    const app = document.getElementById("app");
    const sheet = document.createElement("div");
    sheet.id = "sheet";
    const outputs = () => [...app.querySelectorAll(".view")].map((v) => v.innerHTML).join("");
    const fire = (input) => input.dispatchEvent(new Event("input", { bubbles: true }));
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

    // Positions where moving a slider leaves the picture as it was.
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
    // Every caption of every option along the main slider, as text.
    for (const radio of groups.length ? groups.flat() : [null]) {
      reset();
      if (radio) pick(radio);
      const lead = sliders.findLast((s) => !s.closest("[hidden]"));
      const count = lead ? Math.round((lead.max - lead.min) / lead.step) : 0;
      const lines = [];
      for (let i = 0; i <= Math.min(count, 24); i++) {
        if (lead) put(lead, Number(lead.min) + i * lead.step);
        const said = [...app.querySelectorAll(".view .note")].map((n) => n.textContent);
        lines.push(`${lead ? lead.value : ""}: ${said.join(" / ").slice(0, 160)}`);
      }
      // The preview shortens long messages, so send a few steps at a time.
      for (let i = 0; i < lines.length; i += 3)
        console.log(`[${radio?.parentNode.textContent.trim() ?? "all"}] ${lines.slice(i, i + 3).join(" | ")}`);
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
    app.remove();
    if (problems.length) {
      const list = document.createElement("p");
      list.setAttribute("role", "alert");
      list.textContent = problems.join("\n");
      document.body.append(list);
      console.warn(list.textContent);
    }
    document.body.append(sheet);
  }),
);
