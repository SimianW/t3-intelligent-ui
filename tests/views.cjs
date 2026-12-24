const { chromium } = require("playwright");
const { spawnSync } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { pathToFileURL } = require("node:url");
const repo = path.resolve(__dirname, "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "visual-check-"));

function build(input, ...files) {
  const result = spawnSync(
    process.execPath,
    ["skills/t3-visual/scripts/build.mjs", ...files],
    {
      input,
      encoding: "utf8",
      cwd: repo,
      env: { ...process.env, TMPDIR: temp },
    },
  );
  assert.equal(result.status, 0, result.stderr);
  return pathToFileURL(result.stdout.trim()).href;
}
function example(name) {
  return build("", "examples/views/" + name + ".js");
}
async function fit(page) {
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    page.url(),
  );
  assert.equal(await page.getByRole("alert").count(), 0);
}
async function exercise(page, pages) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(pages.secant);
  const step = page.getByRole("slider");
  for (const [key, slope] of [
    ["End", "3.00"],
    ["Home", "1.00"],
    ["End", "3.00"],
  ]) {
    await step.press(key);
    assert.equal(await page.locator("dd").first().textContent(), slope);
    assert.equal((await page.locator("svg circle").count()) >= 2, true);
    await fit(page);
  }
  await step.evaluate((input) => {
    input.value = 0;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.equal(await page.locator("dd").first().textContent(), "Undefined");
  assert(!(await page.getByText("Secant", { exact: true }).count()));
  assert(await step.evaluate((s) => document.activeElement === s));
  await step.press("ArrowLeft");
  assert.equal(await page.locator("dd").first().textContent(), "1.95");
  await page.goto(pages.cache);
  for (const [option, text, fragment] of [
    ["Overlapping", "Two reads", "db.read"],
    ["Warm", "No reads", "cache.has"],
    ["Cold", "One read", "cache.set"],
  ]) {
    await page.getByText(option, { exact: true }).click();
    assert((await page.locator("main").innerText()).includes(text));
    assert(
      (await page.locator("mark").allTextContents())
        .join("")
        .includes(fragment),
    );
    await fit(page);
  }
  await page.goto(pages.build);
  await page.getByText("Change a value", { exact: true }).click();
  assert(
    (await page.locator("main").innerText()).includes(
      "without another model call",
    ),
  );
  await fit(page);
  await page.goto(pages.overlap);
  const delay = page.getByRole("slider");
  const values = () => page.locator("dd").allTextContents();
  assert.deepEqual(await values(), ["2", "80 ms"]);
  await page.getByText("Shared promise", { exact: true }).click();
  assert.deepEqual(await values(), ["1", "50 ms"]);
  await fit(page);
  await delay.press("End");
  assert.deepEqual(await values(), ["1", "0 ms"]);
  await page.getByText("Results", { exact: true }).click();
  for (let i = 0; i < 8; i++) await delay.press("ArrowLeft");
  assert.deepEqual(await values(), ["1", "0 ms"]);
  await delay.press("ArrowLeft");
  assert.deepEqual(await values(), ["2", "80 ms"]);
  await fit(page);
  await page.goto(pages.gaps);
  const strokes = await page
    .locator("svg svg path")
    .evaluateAll((paths) => paths.map((path) => path.getAttribute("d")));
  assert.equal(strokes.length, 3);
  for (const [i, expected] of [2, 2, 1].entries()) {
    assert.equal(strokes[i].split("M").length - 1, expected);
    assert(!/NaN|Infinity/.test(strokes[i]));
  }
  await fit(page);
  await page.goto(pages.literal);
  assert.equal(await page.locator("p").innerText(), '</script><img src="x">');
  assert.equal(await page.locator("img").count(), 0);
  assert.deepEqual(errors, []);
}
async function boundaries(browser) {
  const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
  const open = async (source) => page.goto(build(source));
  const alert = page.getByRole("alert");
  const failures = [];
  async function verify(name, job) {
    try {
      await job();
    } catch (e) {
      failures.push(name + ": " + e.message.slice(0, 160));
    }
  }
  await verify("HTML source", async () => {
    const html = "<!--\n<script src=x>\n</script>";
    await open("show({},()=>code(" + JSON.stringify(html) + "))");
    assert.equal(
      (await page.locator("code").allTextContents())[0]?.trim(),
      html,
    );
  });
  await verify("empty output", async () => {
    await open("const unused=1");
    assert.equal(await alert.count(), 1);
  });
  await verify("recover", async () => {
    await open(
      'show({n:range("n",0,2)},({n})=>{if(n===1)throw Error("bad value");return note(n)})',
    );
    const slider = page.getByRole("slider");
    await slider.press("ArrowRight");
    assert.equal(await alert.count(), 1);
    assert.equal(await slider.count(), 1);
    await slider.press("ArrowRight");
    assert.equal(await alert.count(), 0);
    assert.equal(await page.locator("p").textContent(), "2");
  });
  await verify("intervals", async () => {
    await open(
      'show({},(_,w)=>tracks({x:[0,1000],rows:[["Item",[[0,1,"one"],[1,2,"two"],[2,3,"three"]]]]},w))',
    );
    const height = await page
      .locator("main")
      .evaluate((node) => node.offsetHeight);
    await open(
      'show({},(_,w)=>tracks({x:[0,1000],rows:[["Item",[[0,1,"one"],[0,2,"two"],[0,3,"three"]]]]},w))',
    );
    assert(
      height <
        (await page.locator("main").evaluate((node) => node.offsetHeight)),
    );
  });
  await verify("large integers", async () => {
    await open(
      'show({},(_,w)=>tracks({x:[1700000000000000,1700000000000010],rows:[["time",[[1700000000000002,1700000000000004,"item"]]]]},w))',
    );
    assert.match(
      await page.locator("main").innerText(),
      /1700000000000002.*1700000000000004/,
    );
  });
  const trace = (active) =>
    open(
      `show({},(_,w)=>flow({nodes:[["a","A"],["b","B"]],edges:[["a","b","yes"],["a","b","no"]],active:${JSON.stringify(active)}},w))`,
    );
  await verify("missing edge", async () => {
    await trace(["b", "a"]);
    assert.equal(await alert.count(), 1);
  });
  await verify("ambiguous edge", async () => {
    await trace(["a", "b"]);
    assert.equal(await alert.count(), 1);
  });
  await verify("named edge", async () => {
    await trace(["a", ["b", "yes"]]);
    assert.equal(await page.getByRole("img").count(), 1);
    assert.equal(
      await page.locator('[data-edge="active"]').textContent(),
      "yes",
    );
  });
  await verify("large diagram", async () => {
    await open(
      "show({},(_,w)=>flow({nodes:Array.from({length:60},(_,i)=>[i,String(i)])},w))",
    );
    assert.equal(await alert.count(), 1);
  });
  await page.close();
  assert.deepEqual(failures, []);
  console.log("boundary checks OK");
}

async function main() {
  const browser = await chromium.launch();
  try {
    await boundaries(browser);
    assert.throws(() => build("show({}"), /Unexpected|missing/i);
    assert.throws(() => build(" "), /Supply a view/);
    build('throw new Error("Only execute this in a browser")');
    const pages = {
      secant: example("secant"),
      cache: example("cache"),
      build: example("build"),
      overlap: example("overlap"),
      gaps: build(`show({},(_,w)=>plot({x:[-2,2],y:[-3,3],lines:[
        {fn:x=>1/(x-0.17)},
        {points:[[-2,2],[-1,1],null,[1,-1],[2,-2]]},
        {fn:x=>Math.tanh(1000*x)}
      ]},w))`),
      literal: build(`show({},()=>[note('</script><img src="x">')])`),
    };
    assert.notEqual(pages.secant, example("secant"));
    for (const width of [320, 390, 728]) {
      for (const colorScheme of ["light", "dark"]) {
        const page = await browser.newPage({
          viewport: { width, height: 1000 },
          colorScheme,
        });
        await exercise(page, pages);
        await page.close();
        console.log("views", width, colorScheme, "OK");
      }
    }
  } finally {
    await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
