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
};

function documentFor(source) {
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
<style>${asset("core.css")}</style>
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
<script>${script.replace(/<(?=!--|\/script)/gi, "\\x3c")}</script>
</body>
</html>
`;
}

try {
  const args = process.argv.slice(2);
  if (args.length > 1) throw new Error("Usage: node build.mjs [view.js]");
  const html = documentFor(readFileSync(args[0] ?? 0, "utf8"));
  const output = join(mkdtempSync(join(tmpdir(), "t3-visual-")), "view.html");
  writeFileSync(output, html, { mode: 0o600 });
  console.log(output);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
