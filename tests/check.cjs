const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

function url(file) {
  return pathToFileURL(path.resolve(__dirname, "..", file)).href;
}

async function check(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url("docs/architecture.html"));
  for (const [button, detail] of [
    ["Text only", "What is UTC?"],
    ["Preview error", "The chart overflows"],
    ["Interactive", "Why do star trails curve?"],
  ]) {
    await page.getByRole("button", { name: button }).click();
    assert.equal(
      await page.getByRole("button", { pressed: true }).innerText(),
      button,
    );
    assert.equal(await page.locator("aside b").innerText(), detail);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await page.goto(url("examples/star-trails.html"));
  const slider = page.getByRole("slider");
  const frames = new Set();
  for (const [key, time, angle] of [
    ["Home", "Instant", "0.0°"],
    ["ArrowRight", "5 min", "1.3°"],
    ["End", "6 h", "90.2°"],
  ]) {
    await slider.press(key);
    assert.equal((await page.locator("#duration").innerText()).trim(), time);
    assert.equal(await page.locator("#angle").innerText(), angle);
    frames.add(await page.locator("canvas").evaluate((c) => c.toDataURL()));
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  assert.equal(frames.size, 3);
  assert.deepEqual(errors, []);
}

async function main() {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390, 728]) {
      for (const colorScheme of ["light", "dark"]) {
        const page = await browser.newPage({
          viewport: { width, height: 880 },
          colorScheme,
        });
        await check(page);
        console.log(width, colorScheme, "OK");
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
