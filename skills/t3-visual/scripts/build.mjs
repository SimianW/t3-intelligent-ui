import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Script } from "node:vm";

function asset(name) {
  return readFileSync(new URL("../assets/" + name, import.meta.url), "utf8");
}

const PARTS = {
  plot: "plot",
  flow: "flow",
  tracks: "tracks",
  plane: "plane",
  cells: "cells",
  tree: "tree",
  memory: "memory",
  modules: "modules",
  bars: "bars",
  crowd: "bars",
  surface: "surface",
  lanes: "lanes",
  network: "network",
  sequence: "sequence",
};

const SHEET = `#app { width: 728px }
.survey { position: relative; width: 728px; margin-bottom: 32px }
.hole { position: absolute; display: grid; place-items: center; border: 2px dashed var(--c5); background: color-mix(in srgb, var(--c5) 14%, transparent); color: var(--c5); font-weight: 600 }
.fold { position: absolute; left: 0; width: 100%; border-top: 2px dashed var(--c2); color: var(--c2); text-align: right }
#sheet { display: grid; grid-template-columns: repeat(auto-fill, 344px); gap: 28px 24px; align-items: start }
.state { display: grid; gap: 12px }
.state > b { padding: 2px 8px; background: var(--ink); color: var(--paper) }
[role="alert"] { color: var(--c5); font-weight: 600; white-space: pre-line }`;

function documentFor(source, sheet) {
  if (!source.trim())
    throw new Error("Supply a view on stdin or pass a .js file.");
  const used = new Set(
    Object.keys(PARTS)
      .filter((name) => new RegExp(`\\b${name}\\b`).test(source))
      .map((name) => PARTS[name]),
  );
  const script = `"use strict";
(() => {
${asset("core.js")}
${[...used].map((name) => asset(name + ".js")).join("\n")}
{
${source}
}
})();
if (!document.getElementById("app").childElementCount) throw Error("Empty view: call show() with a visible result.");`;
  new Script(script, { filename: "view.js" });
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>Interactive explanation</title>
<style>${asset("core.css")}${sheet ? SHEET : ""}</style>
</head>
<body>
<main id="app"></main>
<script>
document.documentElement.lang = navigator.language;
window.addEventListener("error", event => {
  const error = document.createElement("div");
  error.setAttribute("role", "alert");
  error.textContent = event.message;
  document.getElementById("app").replaceChildren(error);
});
</script>
<script>${script.replace(/<(?=!--|\/script)/gi, "\\x3c")}</script>${sheet ? `\n<script>${asset("check.js")}</script>` : ""}
</body>
</html>
`;
}

try {
  const args = process.argv.slice(2);
  if (args.length > 1) throw new Error("Usage: node build.mjs [view.js]");
  const source = readFileSync(args[0] ?? 0, "utf8");
  const folder = mkdtempSync(join(tmpdir(), "t3-visual-"));
  const write = (name, html) => {
    writeFileSync(join(folder, name), html, { mode: 0o600 });
    return join(folder, name);
  };
  write("check.html", documentFor(source, true));
  console.log(write("view.html", documentFor(source)));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
