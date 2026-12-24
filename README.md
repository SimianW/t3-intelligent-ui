# T3 Intelligent UI

An experiment in making answers interactive inside T3 Code. For a question like “Why do star trails curve?”, a reader can change the exposure time and see the arcs grow. For “What is UTC?”, a sentence is enough.

**Status** · The diagram and star trail simulation work in a browser. The agent skill, shared components, and local builder are proposed. This repository does not install anything into T3 Code.

## Explore the design

Download or clone the repository and open [the interactive diagram](docs/architecture.html) in a browser. Switch between **Interactive**, **Text only**, and **Preview error** to trace each route. Solid outlines indicate existing capabilities. Dashed outlines mark proposed additions.

![The agent uses skill guidance to choose text or a local HTML build. A preview can lead to revision or inline rendering. The displayed view updates local state.](docs/architecture.png)

## How a response would work

1. The agent reads the question and conversation context. A skill gives the agent examples of when a visual would save the reader work. A plain answer goes straight to chat.
2. For a visual answer, the agent specifies the data, layout, and interactions. A local script combines these with shared components and styles in one HTML document.
3. The agent uses T3's existing `html_preview` tool to inspect the output at narrow and wide widths. If a label clips or a script fails, the agent revises the input and previews again. If the problem persists, the agent returns the answer in text.
4. T3's `html_render` tool inserts the result into the conversation. Controls update the view inside the frame. The design requires no additional MCP server.

The first version keeps state within a single view. It makes no promise that a selection will survive a reload or reach the model on a later turn. Passing a selection back to the agent would need a separate host integration.

## Try the example

Open [the star trail simulation](examples/star-trails.html) locally. Drag the exposure slider or use the arrow keys. At six hours, the simulated sky rotates about 90.2 degrees. The calculation uses a sidereal day of about 1,436 minutes. The generated star field illustrates the motion and does not represent a particular night.

Both HTML files work offline. The examples use no API keys or remote scripts.

## Run the browser checks

With Node.js and npm installed, run these commands from the repository root.

```sh
npm install --no-save --no-package-lock playwright@1.65.0
npx playwright install chromium
node tests/check.cjs
```

The checks switch diagram paths, change the exposure, verify the angle and canvas updates, and check page width in light and dark themes. They run on local files in Chromium. They do not exercise a live T3 conversation or measure generation latency.

## Design references

OpenAI's [How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/) describes a trained model, streaming compilation, a sandboxed runtime, and platform renderers. This experiment uses T3's existing HTML tools. Whether skill instructions can reliably guide the model's choices, and how quickly the view becomes usable on mobile, remain open questions.

See also [Intelligent UI in ChatGPT](https://help.openai.com/en/articles/20001598-intelligent-ui-in-chatgpt) for product behavior and limitations.

This is an independent project. It has no affiliation with OpenAI or T3 Code.
