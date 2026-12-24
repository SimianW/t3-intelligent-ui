const { chromium } = require("playwright");
const { spawnSync } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

function photos(input) {
  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, "../skills/t3-photos/scripts/photos.mjs")],
    { input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8" },
  );
  return { ...result, lines: result.stdout.trim().split("\n") };
}

(async () => {
  const made = photos(fs.readFileSync(path.join(__dirname, "../examples/photos/dogs.json"), "utf8"));
  assert.equal(made.status, 0, made.stderr);
  assert.equal(made.lines.length, 7);
  assert(made.lines[1].includes("Japanese dog breed"));

  const browser = await chromium.launch();
  try {
    for (const width of [320, 728]) {
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      const outside = [];
      page.on("request", (request) => /^http/.test(request.url()) && outside.push(request.url()));
      await page.goto(pathToFileURL(made.lines.at(-1)).href);
      const images = page.locator("img");
      assert.equal(await images.count(), 6);
      for (const image of await images.all()) assert(await image.evaluate((i) => i.decode().then(() => i.naturalWidth > 100)));
      assert.equal(await page.locator(".credit a[href^='https://']").count(), 6);
      const card = page.locator("figure").nth(1);
      const small = (await card.boundingBox()).width;
      await card.getByRole("button").click();
      assert((await card.boundingBox()).width > small * 1.8);
      await page.locator("figure").nth(2).getByRole("button").click();
      assert.equal(await page.locator("figure.open").count(), 1);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(outside, []);
      await page.close();
      console.log(width, "six photos load, credit their source and enlarge one at a time");
    }

    const mixed = photos({
      items: [
        { name: "Vague", find: "Mercury" },
        { name: "Nothing", find: "Zzzqqq nothing" },
        { name: "Page", image: "https://www.wikipedia.org/", page: "https://www.wikipedia.org/" },
        { name: "<img src=x onerror=alert(1)></script>", find: "zh:红烧肉", note: "</script><b>raw</b>" },
      ],
    });
    assert.equal(mixed.status, 0, mixed.stderr);
    assert(mixed.lines[0].includes("several meanings"));
    assert(mixed.lines[1].includes("no article"));
    assert(mixed.lines[2].includes("not a photo"));
    const page = await browser.newPage();
    await page.goto(pathToFileURL(mixed.lines.at(-1)).href);
    assert.equal(await page.locator("figure").count(), 1);
    assert.equal(await page.locator("figcaption p").first().innerText(), "</script><b>raw</b>");
    console.log("missing photos are named and markup stays text");
  } finally {
    await browser.close();
  }

  const listed = spawnSync(
    process.execPath,
    [path.join(__dirname, "../skills/t3-photos/scripts/photos.mjs"), "--list", "American crow"],
    { encoding: "utf8" },
  );
  assert.equal(listed.status, 0, listed.stderr);
  const [file] = listed.stdout.split("\n").find((line) => /in flight/i.test(line)).split(" | ");
  assert.equal(photos({ items: [{ name: "Crow", file }] }).status, 0);
  const web = spawnSync(
    process.execPath,
    [path.join(__dirname, "../skills/t3-photos/scripts/photos.mjs"), "--list", "https://en.wikipedia.org/wiki/Shiba_Inu"],
    { encoding: "utf8" },
  );
  const [address] = web.stdout.split("\n").find((line) => line.includes("lead image")).split(" | ");
  assert.equal(photos({ items: [{ name: "Shiba", image: address, page: "https://en.wikipedia.org/wiki/Shiba_Inu" }] }).status, 0);
  console.log("a listed file and a listed web image can be shown");

  for (const [input, message] of [
    ["{}", "Give"],
    [{ items: [{ name: "A", image: "https://example.com/a.jpg" }] }, "needs page"],
    [{ items: [{ name: "A", find: "Zzzqqq nothing" }] }, "No photo was found"],
  ]) {
    const failed = photos(input);
    assert.equal(failed.status, 1);
    assert(failed.stderr.includes(message), failed.stderr);
  }
  console.log("mistakes are explained");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
