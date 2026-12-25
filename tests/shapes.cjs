const { chromium } = require("playwright");
const { spawnSync } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

function build(source) {
  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, "../skills/t3-visual/scripts/build.mjs")],
    { input: source, encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  return pathToFileURL(result.stdout.trim()).href;
}

const cases = {
  async "steps walk frames and keep to the ends"(open) {
    const page = await open(
      `show({f:steps([{v:"one"},{v:"two"},{v:"three"}])},({f})=>note(f.v))`,
    );
    const text = () => page.locator(".note").innerText();
    assert.equal(await text(), "one");
    assert(await page.getByRole("button", { name: "Previous step" }).isDisabled());
    await page.getByRole("button", { name: "Next step" }).click();
    assert.equal(await text(), "two");
    await page.getByRole("slider").press("End");
    assert.equal(await text(), "three");
    assert(await page.getByRole("button", { name: "Next step" }).isDisabled());
    await page.getByRole("button", { name: "Play" }).click();
    assert.equal(await text(), "one");
    await page.getByText("three").waitFor({ timeout: 4000 });
  },
  async "steps can open in the middle"(open) {
    const page = await open(`show({f:steps(["a","b","c"],1)},({f})=>note(f))`);
    assert.equal(await page.locator(".note").innerText(), "b");
    assert.equal(await page.locator("output").innerText(), "1 / 2");
  },
  async "a pair stays side by side"(open) {
    const page = await open(`show({},(v,w)=>pair(w,()=>note("L"),()=>note("R")))`);
    const [a, b] = await Promise.all(
      ["L", "R"].map((t) => page.getByText(t, { exact: true }).boundingBox()),
    );
    assert(a.y === b.y && a.x < b.x);
  },
  async "an option lands on its own step"(open) {
    const page = await open(
      `show({m:choice("Case",["A","B"],0,{n:[2,4]}),n:range("n",0,5,1,2)},({m,n})=>note(m+"/"+n))`,
    );
    const text = () => page.locator(".note").innerText();
    await page.getByText("B", { exact: true }).click();
    assert.equal(await text(), "1/4");
    await page.getByRole("slider").press("Home");
    assert.equal(await text(), "1/0");
    await page.getByText("A", { exact: true }).click();
    assert.equal(await text(), "0/2");
  },
  async "Chinese captions get full-width marks outside code"(open) {
    const page = await open('show({},()=>note("**跑飞**:x 没了,y 变大, `a, b` 与 m=1,3"))');
    assert.equal(await page.locator(".note").innerText(), "跑飞：x 没了，y 变大，a, b 与 m=1,3");
  },
  async "each case keeps its own number of steps"(open) {
    const page = await open(
      `const F=[["a1","a2","a3","a4"],["b1","b2"]];show({m:choice("Case",["A","B"],0,{f:[2,0]}),f:steps(({m})=>F[m],2)},({f})=>note(f))`,
    );
    const seen = async () => [
      await page.locator(".note").innerText(),
      await page.locator("output").innerText(),
    ];
    assert.deepEqual(await seen(), ["a3", "2 / 3"]);
    await page.getByText("B", { exact: true }).click();
    assert.deepEqual(await seen(), ["b1", "0 / 1"]);
    await page.getByRole("slider").press("End");
    assert.deepEqual(await seen(), ["b2", "1 / 1"]);
    await page.getByText("A", { exact: true }).click();
    assert.deepEqual(await seen(), ["a3", "2 / 3"]);
  },
  async "a plot without a range keeps every point inside"(open) {
    const page = await open(
      `show({n:range("n",1,20,1,20)},({n},w)=>{const p=[];let s=0;for(let k=1;k<=n;k++){s+=(-1)**(k+1)*1.5**k/k;p.push([k,s])}return plot({x:[0,20],lines:[{points:p}],dots:[p[n-1]]},w)})`,
    );
    const inside = () =>
      page.evaluate(() => {
        const box = document.querySelector("svg[role=img]").getBoundingClientRect();
        const dot = document.querySelector("svg circle")?.getBoundingClientRect();
        return Boolean(dot) && dot.top >= box.top && dot.bottom <= box.bottom;
      });
    assert(await inside());
    await page.getByRole("slider").press("Home");
    assert(await inside());
  },
  async "typed input keeps the last good value"(open) {
    const page = await open(
      `const list=s=>{const a=s.split(",").map(Number);if(a.some(Number.isNaN))throw Error("Type numbers");return a};show({m:choice("Preset",["One","Two"],0,{a:["1,2","3,4,5"]}),a:text("List","1,2",list)},({a},w)=>[cells({values:a},w),note(a.join("+"))])`,
    );
    const said = () => page.locator(".note").innerText();
    const box = page.getByRole("textbox");
    await box.fill("7,8,9");
    assert.equal(await said(), "7+8+9");
    await box.fill("7,x");
    assert.equal(await said(), "7+8+9");
    assert.equal(await page.locator(".hint").innerText(), "Type numbers");
    await page.getByText("Two", { exact: true }).click();
    assert.equal(await said(), "3+4+5");
    assert.equal(await page.locator(".hint").innerText(), "");
  },
  async "a clicked cell is picked"(open) {
    const page = await open(
      `show({p:cell("Pick a cell",0,0)},({p},w)=>[cells({rows:[[1,2],[3,4]],marks:[[...p,1]],pick:p},w),note(p.join())])`,
    );
    const target = page.locator("svg [role=button]");
    const box = await target.boundingBox();
    await target.click({ position: { x: box.width * 0.75, y: box.height * 0.75 } });
    assert.equal(await page.locator(".note").innerText(), "1,1");
    await page.keyboard.press("ArrowUp");
    assert.equal(await page.locator(".note").innerText(), "0,1");
  },
  async "the shared list example shows both names on one list"(open) {
    const page = await open(fs.readFileSync(__dirname + "/../examples/views/shared-list.js", "utf8"));
    const said = page.locator(".note").first();
    assert.equal(await said.innerText(), "2 lands in the list that a already names.");
    assert.equal(await said.locator("strong code").innerText(), "a");
    await page.getByText("bag=None", { exact: true }).click();
    assert.equal(await said.innerText(), "2 goes into a new list.");
  },
  async "the saddle example leaves only from off the ridge"(open) {
    const page = await open(fs.readFileSync(__dirname + "/../examples/views/saddle.js", "utf8"));
    const y = () => page.locator("dd").nth(1).innerText();
    assert.equal(await y(), "1.145");
    await page.getByText("(1, 0)", { exact: true }).click();
    assert.equal(await y(), "0");
  },
  async "a waiting line lists its items in order"(open) {
    const page = await open(
      `show({m:choice("Case",["Full","Empty"])},({m})=>lanes({rows:[["Tasks",m?[]:["one",["two",2]],1]]}))`,
    );
    const line = page.getByRole("list", { name: "Tasks" });
    assert.deepEqual(await line.getByRole("listitem").allInnerTexts(), ["one", "two"]);
    const height = (await line.boundingBox()).height;
    await page.getByText("Empty", { exact: true }).click();
    assert.deepEqual(await line.getByRole("listitem").allInnerTexts(), ["–"]);
    assert(Math.abs((await line.boundingBox()).height - height) < 1);
  },
  async "long code in one option keeps the layout of the next"(open) {
    const page = await open(
      `const S=["x = 1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + 10 + 11 + 12","x = 1"];show({m:choice("Case",["Long","Short"])},({m},w)=>split(w,()=>code(S[m]),()=>note("Beside")))`,
    );
    const below = async () =>
      (await page.locator(".note").boundingBox()).y >
      (await page.locator(".code").boundingBox()).y + 10;
    const first = await below();
    await page.getByText("Short", { exact: true }).click();
    assert.equal(await below(), first);
  },
  async "the zero contour of a saddle runs straight through the middle"(open) {
    const page = await open(
      `show({},(v,w)=>surface({f:(x,y)=>x*x-y*y,x:[-1,1.33],y:[-1,1.33],levels:[0],aria:"Saddle"},w))`,
    );
    const worst = await page.evaluate(() => {
      const map = document.querySelector('svg[aria-label$="contour lines"]');
      const line = [...map.querySelectorAll("path")].find((p) => p.getAttribute("fill") === "none");
      const box = line.getBBox();
      const points = line.getAttribute("d").match(/[-\d.]+ [-\d.]+/g).map((p) => p.split(" ").map(Number));
      return Math.max(
        ...points.map(([px, py]) => {
          const x = -1 + (2.33 * (px - box.x)) / box.width;
          const y = 1.33 - (2.33 * (py - box.y)) / box.height;
          return Math.abs(Math.abs(x) - Math.abs(y));
        }),
      );
    });
    assert(worst < 0.01, String(worst));
  },
  async "a legend skips names the plot already shows"(open) {
    const page = await open(
      `show({},(v,w)=>[plot({x:[0,1],y:[0,1],lines:[{fn:x=>x,label:"Line"}]},w),legend([["Line",1],["Dot",2]]),legend([["Line",1]])])`,
    );
    assert.equal(await page.getByText("Line", { exact: true }).count(), 1);
    assert.equal(await page.getByText("Dot", { exact: true }).count(), 1);
    assert.equal(await page.locator(".legend").count(), 1);
  },
  async "a control hides where it does nothing"(open) {
    const page = await open(
      `show({m:choice("Mode",["Fixed","Random"]),n:when(again("New"),({m})=>m===1)},({m,n})=>note(m+"/"+n))`,
    );
    const button = page.getByRole("button", { name: "New" });
    assert.equal(await button.isVisible(), false);
    await page.getByText("Random", { exact: true }).click();
    await button.click();
    assert.equal(await page.locator(".note").innerText(), "1/1");
  },
  async "a heading stays above its own figure"(open) {
    const page = await open(
      `show({},(v,w)=>[cells({values:[1,2]},w),note("Heading"),cells({values:[3,4]},w),note("After")])`,
    );
    const top = async (t) => (await page.getByText(t, { exact: true }).boundingBox()).y;
    const [one, two] = await page.locator("svg[role=img]").all();
    const [a, b] = [await one.boundingBox(), await two.boundingBox()];
    assert((await top("Heading")) >= a.y + a.height && (await top("Heading")) < b.y);
  },
  async "a given range still holds the marked point"(open) {
    const page = await open(
      `show({},(v,w)=>plot({x:[0,10],y:[-4,4],lines:[{points:[[0,0],[9,30]]}],dots:[[9,30,"now"]]},w))`,
    );
    const box = await page.locator("svg[role=img]").boundingBox();
    const dot = await page.locator("svg circle").boundingBox();
    assert(dot.y >= box.y && dot.y + dot.height <= box.y + box.height);
  },
  async "a point follows the pointer and the arrow keys"(open) {
    const page = await open(
      `show({p:point("P",1,1,0.5)},({p},w)=>[plane({x:[-2,2],y:[-2,2],drag:[p]},w),note(p.join())])`,
    );
    const handle = page.locator("[data-grab]");
    const box = await handle.boundingBox();
    const marks = await page.locator("svg[role=img] text", { hasText: /^−1$/ }).all();
    const [p, q] = await Promise.all(marks.map((m) => m.boundingBox()));
    const [across, up] = p.y > q.y ? [p, q] : [q, p];
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(across.x + across.width / 2, up.y + up.height / 2, { steps: 4 });
    await page.mouse.up();
    assert.equal(await page.locator(".note").innerText(), "-1,-1");
    await handle.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.locator(".note").innerText(), "0,-1");
  },
  async "a question withholds the outcome until answered"(open) {
    const page = await open(
      `show({q:ask("Which?",["A","B"],1,"Because")},({q})=>note(q<0?"hidden":"picked "+q))`,
    );
    assert.equal(await page.locator(".note").innerText(), "hidden");
    await page.getByRole("button", { name: "A" }).click();
    assert.equal(await page.locator(".note").innerText(), "picked 0");
    assert((await page.getByRole("status").innerText()).includes("Because"));
  },
  async "a new sample changes and a redraw repeats"(open) {
    const page = await open(
      `show({n:again("New"),k:range("k",0,1)},({n})=>note(random(n)().toFixed(6)))`,
    );
    const text = () => page.locator(".note").innerText();
    const first = await text();
    await page.getByRole("slider").press("End");
    assert.equal(await text(), first);
    await page.getByRole("button", { name: "New" }).click();
    assert.notEqual(await text(), first);
  },
  async "a heap keeps its gap and values keep their marks"(open) {
    const page = await open(
      `show({},(v,w)=>[tree({heap:[8,7,5,3,null,4],marks:{0:1}},w),cells({values:[4,5],at:{l:0,r:1},marks:[[1,2]]},w)])`,
    );
    const svg = page.locator("svg[role=img]");
    assert.deepEqual(
      (await svg.nth(0).locator("text[font-weight]").allTextContents()).filter(Boolean),
      ["8", "7", "3", "5", "4"],
    );
    assert.equal(await svg.nth(0).locator("rect[stroke-dasharray]").count(), 1);
    assert.deepEqual(await svg.nth(1).locator("text").allTextContents(), ["4", "5", "0", "1", "l", "r"]);
  },
  async "two names can share one object"(open) {
    const page = await open(
      `show({},(v,w)=>memory({frames:[["main",{a:"@x",b:"@x",c:3}]],heap:{x:[1,2]}},w))`,
    );
    assert.equal(await page.locator("svg circle").count(), 2);
    assert.equal(await page.locator("svg path[fill=none]").count(), 2);
  },
  async "a file shows both directions of its links"(open) {
    const page = await open(
      `show({},(v,w)=>modules({groups:[["app",[["a.js","entry"],["b.js","middle","const b = 1"],["c.js",""]]]],edges:[["a.js","b.js","calls"],["b.js","c.js"]]},w))`,
    );
    await page.getByRole("button", { name: /^b\.js/ }).click();
    const links = await page.locator(".module-links").allInnerTexts();
    assert(links[0].includes("c.js") && links[1].includes("a.js"));
    assert((await page.locator("pre").innerText()).includes("const b = 1"));
    await page.locator(".module-links button", { hasText: "a.js" }).click();
    assert.equal(await page.locator(".chosen").innerText().then((t) => t.split("\n")[0]), "a.js");
  },
  async "a named route numbers its files"(open) {
    const page = await open(
      `show({},(v,w)=>modules({groups:[["app",[["a.js"],["b.js"],["c.js"]]]],edges:[["a.js","b.js"],["c.js","b.js"]],routes:[["Go",["a.js","b.js","c.js"]]]},w))`,
    );
    const go = page.getByRole("button", { name: "Go" });
    assert.deepEqual(await page.locator(".module .on i").allTextContents(), ["1", "2", "3"]);
    await go.click();
    assert.equal(await page.locator(".module .on").count(), 0);
  },
  async "four values never leave one alone"(open) {
    const page = await open(
      `show({},()=>stats([["m",[[1,-1],[0,2]]],["b",2],["c",3],["d",4]]))`,
    );
    const tops = await page.locator(".stats > div").evaluateAll((all) =>
      all.map((n) => n.offsetTop),
    );
    const last = tops.filter((top) => top === tops[3]).length;
    assert(last === 4 || last === 2);
    assert.deepEqual(await page.locator(".matrix > span").allTextContents(), ["1", "−1", "0", "2"]);
  },
  async "shares add up and dots match their counts"(open) {
    const page = await open(
      `show({},(v,w)=>[bars({items:[["All",[["x",1,1],["y",3,2]]]],share:true},w),crowd({groups:[["x",7,1],["y",13]]},w)])`,
    );
    assert.deepEqual(await page.locator(".bar span").allTextContents(), ["25%", "75%"]);
    const dots = await page
      .locator("svg[role=img] path")
      .evaluateAll((paths) => paths.map((p) => p.getAttribute("d").split("M").length - 1));
    assert.deepEqual(dots, [7, 13]);
  },
  async "a surface turns from the keyboard"(open) {
    const page = await open(
      `show({},(v,w)=>surface({f:(x,y)=>x*x-y*y,x:[-1,1],y:[-1,1],paths:[{points:[[1,0],[0,0]]}]},w))`,
    );
    const solid = page.locator("svg[tabindex]");
    const before = await solid.innerHTML();
    await solid.press("ArrowRight");
    assert.notEqual(await solid.innerHTML(), before);
  },
  async "a graph keeps words, nodes and edges apart"(open) {
    const page = await open(
      `const E=[["i","l","fetch"],["l","s","ok"],["l","f","error"],["f","l","retry"],["s","l","refresh"],["l","l","progress"]];show({},(v,w)=>network({nodes:[["i","Idle"],["l","Loading",1,"n=3"],["s","Success"],["f","Failed",5]],edges:E,at:{now:"l"}},w))`,
    );
    const clashes = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll("svg[role=img] text")].map((t) => [t.textContent, t.getBoundingClientRect()]);
      const out = [];
      boxes.forEach(([a, p], i) =>
        boxes.slice(i + 1).forEach(([b, q]) => {
          const x = Math.min(p.right, q.right) - Math.max(p.left, q.left);
          const y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
          if (x > 2 && y > 3) out.push(`${a} / ${b}`);
        }),
      );
      return out;
    });
    assert.deepEqual(clashes, []);
    assert.equal(await page.locator("svg[role=img] text").count(), 12);
  },
  async "a list stays in place while its pointers change"(open) {
    const page = await open(
      `show({n:range("n",0,1,1,0)},({n},w)=>network({row:true,nodes:["head","A","B","C"],edges:n?[["head","A"],["A","C"]]:[["head","A"],["A","B"],["B","C"]]},w))`,
    );
    const spots = () =>
      page.locator("svg[role=img] text").evaluateAll((all) => all.map((t) => [t.textContent, t.getAttribute("x"), t.getAttribute("y")]));
    const before = await spots();
    await page.getByRole("slider").press("End");
    assert.deepEqual(await spots(), before);
    const [low, high] = await page.evaluate(() => {
      const line = [...document.querySelectorAll("svg[role=img] path[fill=none]")].map((p) => p.getBBox());
      const b = [...document.querySelectorAll("svg[role=img] rect")][2].getBBox();
      return [Math.min(...line.map((l) => l.y)), b.y];
    });
    assert(low < high, "the new pointer passes over the skipped node");
  },
  async "the shortest path example ends with the right distances"(open) {
    const page = await open(fs.readFileSync(__dirname + "/../examples/views/shortest-path.js", "utf8"));
    assert((await page.locator(".note").innerText()).startsWith("B drops from 4 to 3"));
    await page.getByRole("slider").press("End");
    assert((await page.locator(".note").innerText()).startsWith("D is settled at 4"));
    await page.getByText("costs 2").click();
    await page.getByRole("slider").press("End");
    assert((await page.locator(".note").innerText()).startsWith("D is settled at 3"));
  },
  async "messages appear one at a time without moving"(open) {
    const page = await open(fs.readFileSync(__dirname + "/../examples/views/lost-reply.js", "utf8"));
    const drawn = () =>
      page.locator("svg[role=img] g:not([aria-hidden]) > text").evaluateAll((all) =>
        Object.fromEntries(all.filter((t) => /^\d$/.test(t.textContent)).map((t) => [t.textContent, t.getAttribute("y")])),
      );
    const seven = await drawn();
    assert.equal(Object.keys(seven).length, 7);
    await page.getByRole("button", { name: "Next step" }).click();
    const { 8: added, ...rest } = await drawn();
    assert(Number(added) > Number(seven[7]));
    assert.deepEqual(rest, seven);
    await page.getByText("Retry with a key").click();
    await page.getByRole("slider").press("End");
    assert.equal(await page.locator(".stats dd").innerText(), "$20");
  },
  async "a late message is still on its way, then lands lower"(open) {
    const page = await open(
      `show({n:range("n",0,3,1,1)},({n},w)=>sequence({actors:["A","S"],messages:[["A","S","one",1,{lands:2}],["A","S","two",2],["S","S","last"]],at:n},w))`,
    );
    assert.equal(await page.locator("svg[role=img] circle").count(), 1);
    await page.getByRole("slider").press("End");
    assert.equal(await page.locator("svg[role=img] circle").count(), 0);
  },
  async "panels share one row on a wide screen and stack on a phone"(open) {
    const page = await open(
      `show({n:range("n",0,1,1,0)},({n},w)=>panels(w,["Code",()=>[code("a\\nb\\nc")]],["Stack",w=>[note("inner "+w),lanes({rows:[["q",[n]]]},w)]]))`,
    );
    const boxes = () => page.locator(".panel").evaluateAll((all) => all.map((p) => p.getBoundingClientRect().toJSON()));
    const [a, b] = await boxes();
    if (page.viewportSize().width < 480) assert(b.y > a.bottom && a.width === b.width);
    else {
      assert.equal(a.y, b.y);
      assert.equal(a.height, b.height);
      const inner = Number((await page.getByText("inner").innerText()).slice(6));
      assert(Math.abs(inner - (b.width - 30)) <= 1);
    }
    await page.getByRole("slider").press("End");
    assert.deepEqual((await boxes())[1], b, "panels keep their split while stepping");
  },
  async "a folder with many files spreads out instead of growing one long column"(open) {
    const page = await open(
      `const many=Array.from({length:12},(_,i)=>["p"+i+".js","does "+i]);show({},(v,w)=>modules({groups:[["cli",[["main.js"]]],["core",[["pipe.js"]]],["plugins",many]],edges:[["main.js","pipe.js"],["pipe.js","p0.js"]]},w))`,
    );
    const board = await page.locator(".modules").boundingBox();
    assert.equal(await page.locator(".module button").count(), 14);
    assert(board.height < (page.viewportSize().width < 480 ? 620 : 400), String(board.height));
  },
  async "panels with trees survive a change of window width"(open) {
    const page = await open(
      `show({n:range("n",0,1,1,0)},({n},w)=>panels(w,["A",w=>[tree({heap:[9,7,8+n]},w)]],["B",w=>[tree({heap:[5,4,3]},w)]]))`,
    );
    const before = page.viewportSize();
    for (const width of [360, 900, before.width]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(80);
      await page.getByRole("slider").press("End");
      assert.equal(await page.locator(".panel svg").count(), 2);
      assert.equal(await page.getByRole("alert").count(), 0, `at ${width}`);
    }
  },
  async "panels leave the lines of a map before them alone"(open) {
    const page = await open(
      `show({},(v,w)=>[modules({groups:[["a",[["x"]]],["b",[["y"]]]],edges:[["x","y"]]},w),panels(w,["P",w=>[plot({x:[0,1],lines:[{fn:x=>x}]},w)]],["C",()=>[code(Array(18).fill("line").join("\\n"))]])])`,
    );
    if (page.viewportSize().width < 480) return;
    assert.equal(await page.locator(".modules > svg path").count(), 2);
    const [plot, code] = await page.locator(".panel > :last-child").evaluateAll((all) => all.map((n) => n.getBoundingClientRect().height));
    assert(Math.abs(plot - code) < 24, `the plot fills its card: ${plot} beside ${code}`);
  },
  async "plain curves keep their ends and a pole does not flatten the rest"(open) {
    const top = (page) =>
      page.evaluate(() => Math.max(...[...document.querySelectorAll(".plot svg text")].map((t) => Number(t.textContent.replace("−", "-"))).filter(Number.isFinite)));
    let page = await open(`show({},(v,w)=>plot({x:[0,1],lines:[1,2,3,4,5,6].map(c=>({fn:x=>c*x}))},w))`);
    const cut = await page.evaluate(() => {
      const inner = document.querySelector(".plot svg svg");
      const lines = [...inner.querySelectorAll("path")];
      if (lines.length < 6) return "no lines found";
      return lines.filter((line) => line.getBBox().y < 0).length;
    });
    assert.equal(cut, 0, "every line ends inside the frame");
    page = await open(`show({},(v,w)=>plot({x:[-1,1],lines:[{fn:x=>1/(x*x)}]},w))`);
    assert((await top(page)) < 5000);
  },
  async "compared drawings line up under captions of different length"(open) {
    const page = await open(
      `const side=t=>w=>[note(t),tree({heap:[3,2,1]},w)];show({},(v,w)=>panels(w,["A",side("short")],["B",side("a much longer caption that has to wrap onto a second line in its card")]))`,
    );
    if (page.viewportSize().width < 480) return;
    const [a, b] = await page.locator(".panel svg").evaluateAll((all) => all.map((n) => n.getBoundingClientRect().top));
    assert.equal(a, b);
  },
  async "a route returns to its hub for the next file"(open) {
    const page = await open(
      `show({},(v,w)=>modules({groups:[["a",[["hub.js"]]],["b",[["one.js"],["two.js"]]]],edges:[["hub.js","one.js"],["hub.js","two.js"]],routes:[["All",["hub.js","one.js","two.js"]]]},w))`,
    );
    if (page.viewportSize().width < 480) return;
    assert.equal(await page.locator(".modules > svg path[fill=none]").count(), 2);
  },
  async "a map keeps callers on the left and names events on a phone"(open) {
    const page = await open(
      `show({},(v,w)=>modules({groups:[["core",[["core.js"]]],["jobs",[["job.js / cron.js"]]],["store",[["db.js"]]]],edges:[["core.js","job.js / cron.js","saved",true],["core.js","db.js"]],routes:[["All",["core.js","job.js / cron.js"]]]},w))`,
    );
    const left = (name) => page.locator(".module button", { hasText: name }).first().evaluate((n) => n.getBoundingClientRect().left);
    if (page.viewportSize().width < 480) assert.equal(await page.getByText("⇢ saved (job.js / cron.js)").count(), 1);
    else assert((await left("core.js")) < (await left("job.js")));
  },
  async "Chinese lines break between words and a number keeps its unit"(open) {
    const page = await open(`show({},()=>note("按行遍历时要从内存搬，发 37,000 元比发 36,000 元到手少了 1,410 元"))`);
    const pieces = await page.locator(".note").evaluate((n) => {
      const out = [];
      let part = "";
      for (const node of n.childNodes) {
        if (node.nodeName === "WBR") { out.push(part); part = ""; } else part += node.textContent;
      }
      return [...out, part];
    });
    assert(pieces.includes("遍历") || pieces.some((p) => p.startsWith("遍历")), pieces.join("|"));
    assert(pieces.some((p) => p.includes("1,410 元")), pieces.join("|"));
    assert(pieces.some((p) => p.startsWith("内存")), pieces.join("|"));
  },
  async "a key steps back while its color is not on screen"(open) {
    const page = await open(
      `show({n:range("n",0,1,1,0)},({n},w)=>[cells({values:[1,2,3],marks:n?[[0,1],[1,2],[2,5]]:[[0,1],[1,2]]},w),legend([["one",1],["two",2],["five",5]])])`,
    );
    const absent = () => page.locator(".legend .absent").allTextContents();
    assert.deepEqual(await absent(), ["five"]);
    await page.getByRole("slider").press("End");
    assert.deepEqual(await absent(), []);
  },
  async "options sharing one slider value still step back when a slider moves"(open) {
    const page = await open(
      `show({c:choice("case",["a","b","c"],0,{p:[1,2,2],q:[3,3,4]}),p:range("p",0,5,1,1),q:range("q",0,5,1,3)},()=>note("x"))`,
    );
    const left = () => page.locator(".left").count();
    assert.equal(await left(), 0);
    await page.getByRole("slider").first().press("ArrowRight");
    assert.equal(await left(), 1);
    await page.getByRole("slider").first().press("ArrowLeft");
    assert.equal(await left(), 0);
    await page.getByRole("slider").first().press("ArrowRight");
    await page.getByText("c", { exact: true }).click();
    assert.equal(await left(), 0);
  },
  async "a key never comes between a title and its drawing"(open) {
    const page = await open(
      `show({},(v,w)=>[note("Lead"),note("One"),cells({values:[1],marks:[[0,1]]},w),note("Two"),cells({values:[2],marks:[[0,2]]},w),legend([["a",1],["b",2]])])`,
    );
    const kinds = await page.locator(".view").evaluate((view) =>
      [...view.children].map((n) => (n.matches(".legend") ? "key" : n.matches(".note") ? n.textContent : "drawing")),
    );
    if (page.viewportSize().width < 480) assert.deepEqual(kinds, ["Lead", "key", "One", "drawing", "Two", "drawing"]);
    else assert.notEqual(kinds[kinds.indexOf("Two") + 1], "key");
  },
  async "a rounded zero has no minus sign"(open) {
    const page = await open(`show({},()=>[note("x"),stats([["term",(-0.0001).toFixed(3)],["other","-0.500"]])])`);
    assert.deepEqual(await page.locator(".stats dd").allTextContents(), ["0.000", "-0.500"]);
  },
  async "percentages fill their track out of 100 with equal decimals"(open) {
    const page = await open(`show({},()=>bars({unit:"%",items:[["a",68.02],["b",26.7],["c",0.01],["d",0]]}))`);
    const [wide, whole] = await page.locator(".bar").first().evaluate((n) => [n.firstChild.offsetWidth, n.offsetWidth]);
    assert(Math.abs(wide / whole - 0.68) < 0.02, `${wide} of ${whole}`);
    assert.deepEqual(await page.locator(".bar-name b").allTextContents(), ["68.0\u00a0%", "26.7\u00a0%", "<0.1\u00a0%", "0.0\u00a0%"]);
  },
  async "two sliders that belong together share a line"(open) {
    const page = await open(
      `show({c:choice("Case",["Uneven groups","Half and half","One apart","Equal cures"],0),a:range("New drug men %",0,100,1,20),b:range("Old drug men %",0,100,1,80)},()=>note("x"))`,
    );
    const tops = await page.locator(".range").evaluateAll((all) => all.map((n) => Math.round(n.getBoundingClientRect().top)));
    if (page.viewportSize().width > 480) assert.equal(tops[0], tops[1]);
  },
  async "long names do not keep two sliders apart"(open) {
    const page = await open(
      `show({a:range("新药组每 100 人里的男性",0,100,1,20),b:range("老药组每 100 人里的男性",0,100,1,80)},()=>note("x"))`,
    );
    const tops = await page.locator(".range").evaluateAll((all) => all.map((n) => Math.round(n.getBoundingClientRect().top)));
    if (page.viewportSize().width > 480) assert.equal(tops[0], tops[1]);
  },
  async "a line longer than the plane stays off the axis numbers"(open) {
    const page = await open(
      `show({},(v,w)=>plane({x:[-3,3],y:[-1.5,3],lines:[{points:[[-5,-5],[5,5]],color:3}]},Math.min(w,300)))`,
    );
    const spill = await page.locator("svg path[stroke='var(--c3)']").evaluate((line) => {
      const id = line.getAttribute("clip-path")?.match(/#([^)]+)/)?.[1];
      const room = id && document.getElementById(id)?.firstChild;
      const numbers = [...line.ownerSVGElement.querySelectorAll("text")].filter((n) => n.getAttribute("text-anchor") === "middle");
      return { clipped: !!room && Number(room.getAttribute("height")) < Number(numbers[0].getAttribute("y")) - 6, ticks: numbers.length };
    });
    assert(spill.clipped);
    assert(spill.ticks >= 5, `${spill.ticks} numbers`);
  },
  async "a part of a code line can be lit"(open) {
    const page = await open(`show({},()=>[code("a()\\nsetTimeout(() => log(i), 9)",[[2,"log(i)"]]),note("one\\n\\ntwo")])`);
    assert.equal(await page.locator(".code mark b").textContent(), "log(i)");
    assert.equal(await page.locator(".code mark").textContent(), "setTimeout(() => log(i), 9)\n");
    assert.equal(await page.locator(".note").textContent(), "one\ntwo");
  },
  async "a hundred dots stand in countable rows"(open) {
    const page = await open(`show({},(v,w)=>crowd({groups:[["ill",9,2],["well",91,1]]},Math.min(w,330)))`);
    const cols = await page.locator("svg[role=img] path").evaluateAll((paths) => {
      const xs = paths.flatMap((p) => [...p.getAttribute("d").matchAll(/M([\d.]+)/g)].map((m) => m[1]));
      return new Set(xs).size;
    });
    assert(cols === 10 || cols === 20, `${cols} in a row`);
  },
  async "whole numbers stay exact and long ones get separators"(open) {
    const page = await open(`show({},()=>[note("x"),stats([["n",268435456],["year",2026],["r",3.14159]]),bars({items:[["a",536870911]]})])`);
    assert.deepEqual(await page.locator(".stats dd").allTextContents(), ["268,435,456", "2026", "3.142"]);
    assert.equal(await page.locator(".bar-name b").textContent(), "536,870,911");
  },
  async "a graph keeps its half beside code"(open) {
    const page = await open(
      `show({},(v,w)=>panels(w,["Graph",w=>[network({nodes:[["a","A"],["b","B"],["c","C"],["d","D"]],edges:[["a","b","2"],["b","c","1"],["a","d","5"],["d","b","-4"]],place:{a:[0,0],b:[1,0],c:[2,0],d:[1,1]}},w)]],["Code",w=>[code("while heap:\\n    d, u = heappop(heap)\\n    if u in done: continue\\n    done.add(u)\\n    for v, w in graph[u]:\\n        heappush(heap, (dist[v], v))",[2])]]))`,
    );
    const [graph, whole] = await page.locator(".panel").first().evaluate((n) => [n.offsetWidth, n.parentNode.offsetWidth]);
    if (page.viewportSize().width > 480) assert(graph / whole > 0.46, `${graph} of ${whole}`);
  },
  async "two crowds with equal counts both keep their key"(open) {
    const page = await open(
      `show({},(v,w)=>panels(w,["You think",w=>[crowd({groups:[["ill",50,2],["well",50,1]]},w)]],["In fact",w=>[crowd({groups:[["ill",50,2],["well",50,1]]},w)]]))`,
    );
    assert.equal(await page.locator(".legend > span").count(), 4);
  },
  async "words on a slanted message stay clear of the level ones"(open) {
    const page = await open(
      `show({},(v,w)=>sequence({actors:[["A"],["B"]],messages:[["A","B","old A",2,{lands:6}],["A","B","SYN"],["B","A","SYN + ACK"],["A","B","ACK"],["A","B","new data"],["B","A","ACK 1"],["B","B","takes it"]],at:7},Math.min(w,330)))`,
    );
    const boxes = await page.locator("svg[role=img] text").evaluateAll((all) =>
      all.map((n) => [n.textContent, n.getBoundingClientRect()]).map(([words, r]) => ({ words, l: r.left, t: r.top, r: r.right, b: r.bottom })),
    );
    const old = boxes.find((box) => box.words === "old A");
    for (const box of boxes)
      if (box !== old) assert(!(box.l < old.r - 1 && box.r > old.l + 1 && box.t < old.b - 3 && box.b > old.t + 3), `old A meets ${box.words}`);
  },
  async "marks under a slider set it with one press"(open) {
    const page = await open(`show({r:range("Yearly %",0,12,0.1,7,[5,6.3,7])},({r})=>note("at "+r))`);
    assert.deepEqual(await page.locator(".spot").allTextContents(), ["5", "6.3", "7"]);
    assert.equal(await page.locator(".spot.on").textContent(), "7");
    await page.getByRole("button", { name: "Yearly %: 6.3" }).click();
    assert.equal(await page.locator(".note").textContent(), "at 6.3");
    assert.equal(await page.locator(".spot.on").textContent(), "6.3");
    const box = await page.locator(".range").boundingBox();
    const spot = await page.locator(".spot").first().boundingBox();
    assert(spot.y + spot.height <= box.y + box.height + 1, "the marks stay inside the control");
  },
  async "a crowd can give every group its own line"(open) {
    const page = await open(
      `show({},(v,w)=>crowd({rows:true,groups:[["car at 1, opens 3",5,2],["car at 2, opens 3",10,1],["opens 2",15]]},w))`,
    );
    assert.deepEqual(await page.locator(".crowd-rows b").allTextContents(), ["5", "10", "15"]);
    const dots = await page.locator(".crowd-rows svg").evaluateAll((all) => all.map((n) => n.childElementCount));
    assert.deepEqual(dots, [5, 10, 15]);
  },
  async "a message chart keeps its half beside a wider neighbor"(open) {
    const page = await open(
      `show({},(v,w)=>panels(w,["fetch",w=>[sequence({actors:[["Your JS"],["Browser"],["Server"]],messages:[["Your JS","Browser","fetch()"],["Browser","Server","OPTIONS preflight"],["Server","Browser","200 for OPTIONS"]]},w)]],["curl",w=>[sequence({actors:[["curl"],["Server"]],messages:[["curl","Server","GET"],["Server","curl","200"]]},w),code("200 OK\\nno Access-Control-Allow-Origin header in this one\\n{}",[2])]]))`,
    );
    const [first, whole] = await page.locator(".panel").first().evaluate((n) => [n.offsetWidth, n.parentNode.offsetWidth]);
    if (page.viewportSize().width > 480) assert(first / whole > 0.42, `${first} of ${whole}`);
  },
  async "an option the figure uses stays lit when a slider moves"(open) {
    const page = await open(
      `show({d:choice("Debounce",["300 ms","600 ms"],0,{gap:[2,7]}),gap:range("Gap",0,10,1,2)},({d,gap})=>note([300,600][d]+" "+gap))`,
    );
    await page.getByRole("slider").press("ArrowRight");
    assert.equal(await page.locator(".note").textContent(), "300 3");
    assert.equal(await page.locator(".left").count(), 0);
  },
  async "references in a list leave from lines of their own"(open) {
    const page = await open(
      `show({},(v,w)=>memory({heap:{grid:["@a","@a","@a"],a:[1,0,0]},titles:{grid:"grid",a:"row A"},marks:{a:2}},Math.min(w,320)))`,
    );
    const spots = await page.locator("svg circle").evaluateAll((all) => all.map((n) => [n.getAttribute("cx"), n.getAttribute("cy")]));
    assert.equal(spots.length, 3);
    assert.equal(new Set(spots.map(([x]) => x)).size, 1);
    assert.equal(new Set(spots.map(([, y]) => y)).size, 3);
    assert.equal(await page.locator("svg [opacity='0.45']").count(), 0);
  },
  async "the figure opens with room for its tallest step"(open) {
    const page = await open(
      `show({c:choice("Case",["low","high"],0,{n:[1,2]}),n:range("n",1,4,1,1)},({c,n},w)=>[note("case "+c+" at "+n),cells({rows:Array.from({length:n+c*2},()=>[1,2])},w)])`,
    );
    const tall = () => page.locator(".visual").evaluate((n) => n.offsetHeight);
    const first = await tall();
    assert.equal(await page.locator(".note").textContent(), "case 0 at 1");
    assert.equal(await page.getByRole("slider").inputValue(), "1");
    assert.equal(await page.locator(".left").count(), 0);
    await page.getByRole("slider").press("End");
    assert.equal(await tall(), first);
  },
  async "room for taller steps stays at the bottom"(open) {
    const page = await open(
      `show({n:range("n",0,5,1,0)},({n},w)=>[note("Lead"),stats([["n",n]]),cells({rows:Array.from({length:n+1},()=>[1,2])},w)])`,
    );
    const gaps = () =>
      page.evaluate(() => {
        const box = (q) => document.querySelector(q).getBoundingClientRect();
        return [box(".lead, .headline, .note").top - box(".controls").bottom, box(".visual").bottom - box(".view svg").bottom];
      });
    const [between, below] = await gaps();
    await page.getByRole("slider").press("End");
    const [tight] = await gaps();
    assert(Math.abs(between - tight) < 2, `${between} against ${tight}`);
    assert(below > 100, `${below} below`);
  },
};

async function touch(browser) {
  const context = await browser.newContext({ viewport: { width: 344, height: 700 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const view = build(
    `show({p:choice("Share",["60%","90%"],0),n:range("Games in total",10,200,10,80,[10,20,40,80,100,160])},({n})=>note("n "+n))`,
  );
  await page.goto(view);
  const shape = await page.evaluate(() => {
    const box = (node) => node.getBoundingClientRect();
    const line = box(document.querySelector(".rail"));
    return {
      coarse: matchMedia("(pointer: coarse)").matches,
      line: [line.left, line.right, (line.top + line.bottom) / 2],
      label: box(document.querySelector(".range label")).bottom,
      control: box(document.querySelector(".range")).bottom,
      spots: [...document.querySelectorAll(".spot")].map((n) => ({ l: box(n).left, r: box(n).right, t: box(n).top, b: box(n).bottom })),
    };
  });
  assert(shape.coarse);
  const [left, right, middle] = shape.line;
  shape.spots.forEach((spot, i) => {
    assert(spot.t >= middle + 11, "a mark stays below the knob");
    assert(spot.l >= left - 5 && spot.r <= right + 5, "a mark stays within the line");
    assert(spot.t >= shape.label && spot.b <= shape.control + 1, "a mark meets neither the label nor the next control");
    if (i) assert(spot.l >= shape.spots[i - 1].r - 3, "marks stay apart");
  });
  await page.locator(".spot", { hasText: "160" }).tap();
  assert.equal(await page.locator(".note").textContent(), "n 160");
  await context.close();
  console.log("slider marks fit a touch screen");
}

async function sheet(browser) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 800 } });
  const view = build(
    `show({m:choice("Mode",["A","B"]),n:range("n",0,3)},({m,n})=>note(["A","B"][m]+Math.min(n,2)))`,
  );
  await page.goto(view.replace("view.html", "check.html"));
  await page.locator("#sheet").waitFor();
  assert.deepEqual(await page.locator("#sheet .state .note").allTextContents(), ["A0", "A0", "A2", "B0", "B2"]);
  const warning = await page.getByRole("alert").innerText();
  assert(warning.includes("n (A): nothing changes at 3") && warning.includes("n (B)"));
  await page.close();
  console.log("the check sheet shows both ends and flags a dead position");
  const lines = [];
  const crowded = await browser.newPage({ viewport: { width: 1120, height: 800 } });
  crowded.on("console", (message) => lines.push(message.text()));
  const tall = build(`show({},(v,w)=>[note("Lead"),...[1,2,3,4].map(()=>cells({rows:[[1],[2],[3],[4]]},w))])`);
  await crowded.goto(tall.replace("view.html", "check.html"));
  await crowded.locator(".hole").first().waitFor();
  assert(lines.some((line) => /^LAYOUT at 728: \d+ tall, \d+% filled/.test(line)));
  const fixes = lines.filter((line) => line.startsWith("FIX")).join();
  assert(/screens\. Aim for one/.test(fixes) && /of 728 across/.test(fixes), fixes);
  lines.length = 0;
  const good = build(`show({},(v,w)=>[note("Lead"),plot({x:[0,1],lines:[{fn:x=>x}]},w)])`);
  await crowded.goto(good.replace("view.html", "check.html"));
  await crowded.locator("#sheet").waitFor();
  assert(lines.some((line) => line.includes("fits one screen with no large gap")), lines.join());
  lines.length = 0;
  const fixed = build(
    `show({n:range("n",0,3)},({n})=>[note("n is "+n),stats([["stuck","1 of 5"],["twice",n*2]])])`,
  );
  await crowded.goto(fixed.replace("view.html", "check.html"));
  await crowded.locator("#sheet").waitFor();
  assert(lines.some((line) => line.includes('"stuck" is always 1 of 5')), lines.join());
  assert(!lines.some((line) => line.includes('"twice" is always')), lines.join());
  lines.length = 0;
  const early = build(
    `show({s:steps([1,2,3,4,5,6],0)},({s},w)=>[note("step "+s),plot({x:[0,6],lines:[{points:[[0,0],[s,s*s]]}]},w)])`,
  );
  await crowded.goto(early.replace("view.html", "check.html"));
  await crowded.locator("#sheet").waitFor();
  assert(lines.some((line) => /83% of a grid or chart is blank/.test(line)), lines.join());
  lines.length = 0;
  const hollow = build(
    `show({},(v,w)=>[note("Lead"),panels(w,["Code",w=>[code("a = 1")]],["Table",w=>[cells({rows:[[1,2],[3,4],[5,6],[7,8]]},w)]])])`,
  );
  await crowded.goto(hollow.replace("view.html", "check.html"));
  await crowded.locator("#sheet").waitFor();
  assert(lines.some((line) => /the lower \d+ of panel "Code" is blank/.test(line)), lines.join());
  lines.length = 0;
  const wrong = build(
    `show({n:range("n",0,2)},({n},w)=>[note("n is "+n),cells({values:[1,2,3],marks:[[n,2]]},w),legend([["here",2],["not drawn",4]])])`,
  );
  await crowded.goto(wrong.replace("view.html", "check.html"));
  await crowded.locator("#sheet").waitFor();
  assert(lines.some((line) => line.includes('legend "not drawn": nothing')), lines.join());
  assert(!lines.some((line) => line.includes('legend "here"')), lines.join());
  lines.length = 0;
  const heavy = build(
    `show(Object.fromEntries([1,2,3].map((n)=>["c"+n,choice("Which case "+n,["the first long option","the second long option","the third one"])])),(v,w)=>[note(JSON.stringify(v)),plot({x:[0,1],lines:[{fn:x=>x}]},w)])`,
  );
  await crowded.goto(heavy.replace("view.html", "check.html"));
  await crowded.locator("#sheet").waitFor();
  assert(lines.some((line) => /controls take \d+ of the height/.test(line)), lines.join());
  await crowded.close();
  console.log("the check sheet measures height and empty space");
}

const mistakes = {
  'show({},(v,w)=>cells({values:[1],marks:[[4,1]]},w))': "outside the grid",
  'show({},(v,w)=>memory({frames:[["m",{a:"@x"}]],heap:{}},w))': "no entry in heap",
  'show({},(v,w)=>modules({groups:[["a",[["x"]]]],edges:[["x","y"]]},w))': "unknown file",
  'show({},(v,w)=>modules({groups:[["a",[["x"],["y"]]]],edges:[],routes:[["R",["x","y"]]]},w))': "no edge links it",
  'show({},(v,w)=>network({nodes:["a"],edges:[["a","b"]]},w))': 'unknown node "b"',
  'show({},(v,w)=>sequence({actors:["A","B"],messages:[["A","C","hi"]]},w))': 'unknown actor "C"',
  'show({},(v,w)=>plane({x:[1,0],y:[0,1]},w))': "min < max",
};

(async () => {
  const browser = await chromium.launch();
  try {
    const queue = [320, 728].flatMap((width) =>
      Object.entries(cases).map(([name, run]) => ({ width, name, run })),
    );
    const lane = async () => {
      for (let next; (next = queue.shift()); ) {
        const { width, name, run } = next;
        const page = await browser.newPage({ viewport: { width, height: 800 } });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await run(async (source) => {
          await page.goto(build(source));
          return page;
        });
        assert.equal(await page.getByRole("alert").count(), 0);
        assert(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          name,
        );
        assert.deepEqual(errors, []);
        await page.close();
        console.log(width, name);
      }
    };
    await Promise.all([lane(), lane(), lane(), lane()]);
    await touch(browser);
    await sheet(browser);
    for (const [source, message] of Object.entries(mistakes)) {
      const page = await browser.newPage();
      await page.goto(build(source));
      assert((await page.getByRole("alert").innerText()).includes(message), message);
      await page.close();
    }
    console.log("mistakes are explained");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
