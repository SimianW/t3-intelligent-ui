# T3 Intelligent UI

Two agent skills for T3 Code. `t3-visual` draws interactive explanations and `t3-photos` shows real photos of the things an answer names. Move a point along a curve, follow a request across files, or change when a second request arrives to see why a database read happens twice.

![An adjustable secant and tangent, with the computed slopes below](docs/secant.png)

## Install

Use Node.js 20 or newer. Copy the [skill directories](skills) into a skills directory your agent discovers. For Codex on macOS or Linux, run these commands from this checkout.

```sh
mkdir -p ~/.agents/skills
cp -R skills/t3-visual skills/t3-photos ~/.agents/skills/
```

If you already manage skills in a shared repository, use its normal update process instead of overwriting a customized copy. For Claude Code, use `~/.claude/skills`. Open a new conversation in T3 Code.

The agent can choose a skill from its description. To make it reach for them more reliably, or for hosts that only list names, add this optional guidance to your agent instructions. Adjust the paths to match the installation.

> In T3 Code, before explaining why or how something behaves, check what the reader must replay in their head: steps, changing state, shape, timing, proportions or links between files. If there is anything to replay, follow `~/.agents/skills/t3-visual/SKILL.md` and show it inline unasked. A table of steps or states in your draft is a sure sign. Skip it for facts, commands, edits, one-line answers and text-only requests.
>
> When the answer names real things the reader would recognize or compare by sight (breeds, plants, dishes, places, artworks, products), follow `~/.agents/skills/t3-photos/SKILL.md` and show photos unasked.

Try asking “Why does the slope through two points tell me the slope at one point as they approach each other?” You can also request `$t3-visual` explicitly in Codex. Models vary in when they choose a visual.

## Build a view

The skill includes all its runtime assets. It needs no package install or extra MCP server. From the repository root, run the following command.

```sh
node skills/t3-visual/scripts/build.mjs <<'JS'
show({ rate: range("Playback speed", 1, 3, 0.25, 1.5) },
  ({rate}) => stats([["Minutes left", (60 / rate).toFixed(1)]]))
JS
```

Open the printed file locally. In T3 Code, the agent passes that path to `html_preview`, checks the result, and uses `html_render` to display it in chat. The model only needs to write the view. The local builder adds styling, controls and renderers.

| Try this file with `node skills/t3-visual/scripts/build.mjs <file>` | What to inspect |
| --- | --- |
| [Secant and tangent](examples/views/secant.js) | Move through zero. The secant disappears while the limiting slope remains. |
| [Overlapping requests](examples/views/overlap.js) | Move B across the write time. Switch to a shared promise. |
| [Cache lookup](examples/views/cache.js) | Trace an early return or a database read and follow the highlighted source lines. |
| [Shared default list](examples/views/shared-list.js) | Step to the moment a second call changes the first result. Switch the default to `None`. |
| [Saddle point](examples/views/saddle.js) | Follow gradient descent off a ridge. Start exactly on the ridge and it stays. |
| [Shortest path](examples/views/shortest-path.js) | Step to the moment a longer route turns out cheaper. Make the direct road cheap and it wins. |
| [Lost reply](examples/views/lost-reply.js) | Retry a payment whose reply got lost. Add a key and the customer pays once. |
| [Undo and redo](examples/views/redo.js) | Type after an undo and see why the redo is gone. Two cards share one row. |
| [Build and display](examples/views/build.js) | Follow a view through assembly, display and interaction. |

![Two database reads on the same time scale](docs/overlap.png)

## Shapes and controls

A view combines small parts. There is no template per subject, and only the parts a view uses are bundled into it.

| Part | Good for |
| --- | --- |
| `plot`, `plane`, `surface` | Curves and areas, vectors and matrices, functions of two variables with paths on them |
| `cells`, `tree`, `memory`, `code` | Arrays and tables, heaps and trees, names pointing at objects, the line that runs |
| `flow`, `modules`, `tracks`, `lanes` | One path through a process, files and the routes between them, overlapping intervals, queues |
| `network`, `sequence` | Graphs, state machines and linked lists, messages between a client and its servers |
| `bars`, `crowd`, `stats` | Comparisons, shares and counts of cases |
| `panels` | Two to four cards side by side that pick their own widths and stack on phones |
| `range`, `choice`, `steps`, `point`, `text`, `cell`, `ask`, `again` | Sliders, presets, step-by-step replay, dragging, typed input, picking a cell, predicting, resampling |

![Gradient descent sliding off a saddle](docs/saddle.png)

### Layout the agent can see

A model that writes a figure does not know how large its parts come out. The builder also writes `check.html` beside the view. It shows the figure at its real width, marks empty areas and the end of the first screen, and prints the size and place of every block with a line for each thing to fix.

![A figure with a small table in the middle. The empty areas on both sides are outlined and labelled with their size](docs/check.png)

```text
LAYOUT at 728: 527 tall, 67% filled
controls 728x28 at 0,0
lead 728x23 at 0,44
Results 392x160 at 168,83
modules 728x268 at 0,259
FIX Results uses 392 of 728 across for 160 of height. Put it beside another block in panels.
```

Below that it lines up the start, both ends and every option at phone width, prints the caption of every step, and warns about controls that change nothing. The agent reads it before showing the view.

## Show photos

Ask about dog breeds and the answer can include a photo of each one.

![Six dog breeds as photo cards with a short note, two facts and the photographer](docs/photos.jpg)

```sh
node skills/t3-photos/scripts/photos.mjs examples/photos/dogs.json
```

<sub>Photos from Wikimedia Commons: [Border Collie](https://commons.wikimedia.org/wiki/File:Border_Collie_600.jpg) via ToB, CC BY-SA 3.0. [Shiba Inu](https://commons.wikimedia.org/wiki/File:Taka_Shiba.jpg) by Takashiba, public domain. [Greyhound](https://commons.wikimedia.org/wiki/File:GraceTheGreyhound.jpg) by Neurodoc, CC BY-SA 3.0. [Dachshund](https://commons.wikimedia.org/wiki/File:%EB%8B%A5%EC%8A%A4%ED%9B%88%ED%8A%B8(%EB%8B%A8%EB%AA%A8%EC%A2%85)_(Dachshund_(Short)).jpg) by Katemil94, CC BY-SA 4.0. [Samoyed](https://commons.wikimedia.org/wiki/File:Samojed00.jpg) by Pleple2000, CC BY-SA 3.0. [Poodle](https://commons.wikimedia.org/wiki/File:Full_attention_(8067543690).jpg) by Tim Wilson, CC BY 2.0.</sub>

The script looks up each named Wikipedia article, downloads its lead photo and embeds it in one page with the author and license. It needs no API key. It prints what each photo shows so the agent can check that it is the right thing. `--list "American crow"` prints every photo in an article, for a certain angle or part. With a web address it prints the images on that page. For subjects without an article, the agent passes an image address and the page it came from. Pressing a photo enlarges it.

The script sends the article names to Wikipedia. The finished page makes no requests.

## How it works

The [skill instructions](skills/t3-visual/SKILL.md) describe the compact API. The agent chooses the data, view and controls. An explanation that only needs a sentence can skip the entire rendering path.

![Data flows from the question to the agent, local builder, preview and inline view. Failed previews can fall back to text.](docs/architecture.png)

Open [the interactive architecture diagram](docs/architecture.html) locally to switch between the three routes. [Star trails](examples/star-trails.html) is a separate hand-written example from the initial feasibility study.

The builder checks JavaScript syntax without executing the view. Opening the generated file **does execute JavaScript**. Only open trusted views. The document's content policy blocks remote scripts, images and fetches. It is not a security boundary for arbitrary code. Keep private data out of views and pass external labels as text. Files remain in the system temporary directory until removed.

Controls update locally. A slider move needs no model call. Selections do not automatically reach the next turn or survive a reload. Plots sample functions numerically, so explicitly mark known holes and separate disconnected branches. Split dense diagrams into smaller paths for phone screens. The renderer accepts up to 24 nodes and 40 edges per graph. It rejects missing or ambiguous steps in a highlighted path. For parallel edges, specify the incoming edge label as in `active: ["a", ["b", "yes"]]`.

## Verification

Run the browser checks from the repository root. Playwright is only required for development.

```sh
npm install --no-save --no-package-lock playwright@1.65.0
npx playwright install chromium
node tests/check.cjs
node tests/views.cjs
node tests/shapes.cjs
node tests/photos.cjs
```

The checks exercise the examples in Chromium at phone and desktop widths in light and dark themes. They verify observable output including a discontinuity, an undefined slope, cache timing, code highlights, and literal markup in labels. `tests/photos.cjs` needs network access to Wikipedia. Live model decisions and T3 delivery require separate checks.

## References

OpenAI's [How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/) describes a trained model, streaming compiler, sandboxed runtime and platform renderers. This project uses the HTML tools that T3 Code already provides. It does not reproduce ChatGPT's streaming engine or native mobile renderer.

See [Intelligent UI in ChatGPT](https://help.openai.com/en/articles/20001598-intelligent-ui-in-chatgpt) for product behavior and limitations. This independent project has no affiliation with OpenAI or T3 Code.
