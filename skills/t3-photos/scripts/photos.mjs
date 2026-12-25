import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const AGENT = "t3-intelligent-ui/1.0 (https://github.com/SimianW/t3-intelligent-ui)";
const KINDS = /^image\/(jpeg|png|webp|gif|avif)\b/;
const LIMIT = 3e6;

async function get(url) {
  for (let left = 2; ; left--) {
    const response = await fetch(url, {
      headers: { "user-agent": AGENT },
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) return response;
    if (!left || ![429, 500, 502, 503, 504].includes(response.status))
      throw new Error(`${response.status} from ${new URL(url).host}`);
    await new Promise((done) => setTimeout(done, 1200));
  }
}

async function ask(host, query) {
  const url = `https://${host}/w/api.php?${new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: 2,
    ...query,
  })}`;
  for (let left = 2; ; left--) {
    const answer = await (await get(url)).json();
    if (!answer.error) return answer.query ?? {};
    if (!left || !/busy|maxlag|ratelimited/.test(answer.error.code)) throw new Error(answer.error.info);
    await new Promise((done) => setTimeout(done, 1500));
  }
}

function plain(html) {
  return String(html ?? "")
    .replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code))
    .replace(/&(amp|quot|lt|gt|nbsp);/g, (_, name) => ({ amp: "&", quot: '"', lt: "<", gt: ">", nbsp: " " })[name])
    .replace(/\s+/g, " ")
    .trim();
}

async function articles(host, items, license = "free") {
  for (let i = 0; i < items.length; i += 50) {
    const batch = items.slice(i, i + 50);
    const found = await ask(host, {
      titles: batch.map((item) => item.title).join("|"),
      prop: "pageimages|description|pageprops",
      piprop: "name",
      pilicense: license,
      pilimit: 50,
      ppprop: "disambiguation",
      redirects: 1,
      converttitles: 1,
    });
    const next = new Map(
      [...(found.normalized ?? []), ...(found.converted ?? []), ...(found.redirects ?? [])].map(({ from, to }) => [from, to]),
    );
    const pages = new Map((found.pages ?? []).map((page) => [page.title, page]));
    for (const item of batch) {
      let title = item.title;
      for (let hops = 0; next.has(title) && hops < 5; hops++) title = next.get(title);
      const page = pages.get(title);
      if (!page || page.missing) item.trouble = `no article "${item.title}"`;
      else if (page.pageprops && "disambiguation" in page.pageprops)
        item.trouble = `"${title}" lists several meanings, name one`;
      else {
        item.article = `${title}${page.description ? ` (${page.description})` : ""}`;
        if (page.pageimage) item.file = page.pageimage;
        else item.trouble = `the article "${title}" has no photo`;
      }
    }
  }
  const bare = license === "free" ? items.filter((item) => item.article && !item.file) : [];
  if (bare.length) {
    for (const item of bare) delete item.trouble;
    await articles(host, bare, "any");
  }
}

async function details(host, items) {
  for (let i = 0; i < items.length; i += 50) {
    const batch = items.slice(i, i + 50);
    const found = await ask(host, {
      titles: batch.map((item) => `File:${item.file}`).join("|"),
      prop: "imageinfo",
      iiprop: "url|user|extmetadata",
      iiurlwidth: 500,
      iiextmetadatafilter: "Artist|LicenseShortName|ImageDescription",
      iiextmetadatalanguage: "en",
    });
    const same = (name) => name.replace(/^[^:]+:/, "").replaceAll("_", " ").trim();
    const pages = new Map((found.pages ?? []).map((page) => [same(page.title), page]));
    for (const item of batch) {
      const info = pages.get(same(`File:${item.file}`))?.imageinfo?.[0];
      if (!info) {
        item.trouble = `no file "${item.file}"`;
        continue;
      }
      const meta = info.extmetadata ?? {};
      item.image = info.thumburl ?? info.url;
      item.page = info.descriptionurl;
      const author = plain(meta.Artist?.value).replace(/^No machine-readable author provided\. (.+?) assumed.*$/, "$1");
      item.credit = [author.slice(0, 60) || (info.user && `via ${info.user}`), plain(meta.LicenseShortName?.value)]
        .filter(Boolean)
        .join(", ");
      item.shows = plain(meta.ImageDescription?.value).slice(0, 140);
    }
  }
}

async function listPage(address) {
  const response = await fetch(address, {
    headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`${response.status} from ${new URL(address).host}`);
  const html = await response.text();
  const found = new Map();
  for (const [tag, kind] of html.matchAll(/<(img|meta)\b[^>]*>/gi)) {
    const read = (name) => plain(new RegExp(`\\s${name}\\s*=\\s*["']([^"']+)`, "i").exec(tag)?.[1]);
    const lead = kind.toLowerCase() === "meta";
    if (lead && !/["'](og|twitter):image["']/i.test(tag)) continue;
    const widest = read("srcset").split(/,\s+/).at(-1).split(" ")[0];
    const source = lead ? read("content") : read("data-src") || read("data-original") || widest || read("src");
    if (!source || /^data:|\.svg\b/i.test(source)) continue;
    const url = new URL(source, response.url).href.replace(/^http:/, "https:");
    if (!found.has(url)) found.set(url, lead ? "lead image" : read("alt"));
  }
  if (!found.size) throw new Error("No images in the page source. It may load them with a script.");
  for (const [url, words] of [...found].slice(0, 40)) console.log(`${url} | ${words.slice(0, 100)}`);
}

async function list(find) {
  if (/^https?:/.test(find)) return listPage(find);
  const { host, title } = locate(find);
  const found = await ask(host, {
    titles: title,
    redirects: 1,
    converttitles: 1,
    generator: "images",
    gimlimit: 100,
    prop: "imageinfo",
    iiprop: "size|mime|extmetadata",
    iiextmetadatafilter: "ImageDescription",
    iiextmetadatalanguage: "en",
  });
  const photos = (found.pages ?? []).filter(
    ({ imageinfo: [info] = [] }) => info && KINDS.test(info.mime) && info.width >= 400,
  );
  for (const { title: name, imageinfo } of photos)
    console.log(
      `${name.replace(/^[^:]+:/, "")} | ${plain(imageinfo[0].extmetadata?.ImageDescription?.value).slice(0, 120)}`,
    );
  if (!photos.length) throw new Error(`No photos in an article called "${title}"`);
}

async function download(item) {
  try {
    if (new URL(item.image).protocol !== "https:") throw new Error("the image address must be https");
    const response = await get(item.image);
    const kind = response.headers.get("content-type") ?? "";
    if (!KINDS.test(kind)) throw new Error(`not a photo (${kind || "unknown type"})`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > LIMIT) throw new Error(`${(bytes.length / 1e6).toFixed(1)} MB is too large`);
    item.data = `data:${kind.split(";")[0]};base64,${bytes.toString("base64")}`;
  } catch (error) {
    item.trouble = error.message;
  }
}

function locate(find) {
  const [, lang = "en", title] = /^(?:([a-z]{2,3}):)?(.+)$/.exec(find);
  return { host: `${lang}.wikipedia.org`, title };
}

function read(text) {
  const { items } = JSON.parse(text);
  if (!Array.isArray(items) || !items.length) throw new Error('Give {"items":[{"name", "find", "note"}, …]}');
  if (items.length > 12) throw new Error("Show at most 12 photos");
  return items.map(({ name, find, file, image, page, credit, note = "", facts = [] }) => {
    if (!name) throw new Error("Every item needs a name");
    if (image && !page) throw new Error(`"${name}" needs page, the address its image comes from`);
    return {
      name: String(name),
      note: String(note),
      facts,
      ...locate(find ?? name),
      file: file?.replace(/^File:/, ""),
      image,
      page,
      credit: credit ?? (page ? new URL(page).host.replace(/^www\./, "") : ""),
      own: Boolean(image),
    };
  });
}

function group(items, key) {
  const groups = new Map();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return [...groups];
}

async function build(input) {
  const items = read(input);
  const wiki = items.filter((item) => !item.own);
  await Promise.all(
    group(wiki.filter((item) => !item.file), (item) => item.host).map(([host, batch]) => articles(host, batch)),
  );
  await Promise.all(
    group(wiki.filter((item) => item.file), (item) => item.host).map(([host, batch]) => details(host, batch)),
  );
  await Promise.all(items.filter((item) => item.image && !item.trouble).map(download));

  for (const { name, article, shows, credit, trouble } of items)
    console.log(
      trouble ? `MISSING ${name}: ${trouble}` : `${name}: ${[article, shows, credit].filter(Boolean).join(" | ")}`,
    );
  const ready = items.filter((item) => item.data);
  if (!ready.length) throw new Error("No photo was found, so there is nothing to show.");
  const cards = ready.map(({ name, note, facts, page, credit, data }) => ({ name, note, facts, page, credit, data }));
  const asset = (name) => readFileSync(new URL(`../assets/${name}`, import.meta.url), "utf8");
  const html = asset("cards.html").replace("/*CARDS*/", () => JSON.stringify(cards).replaceAll("<", "\\u003c"));
  const path = join(mkdtempSync(join(tmpdir(), "t3-photos-")), "view.html");
  writeFileSync(path, html, { mode: 0o600 });
  console.log(path);
}

try {
  const [first, ...words] = process.argv.slice(2);
  if (first === "--list") await list(words.join(" "));
  else await build(readFileSync(first ?? 0, "utf8"));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
