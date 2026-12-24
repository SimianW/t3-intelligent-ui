---
name: t3-visual
description: In T3 Code, show how something behaves instead of only telling. Use before explaining why or how, when the reader would have to replay steps, state, shape, timing, proportions or links in their head. Skip facts, commands, edits and text-only requests.
---

First name the one thing the reader pictures wrongly. Draw that, with their expectation or the alternative beside it, never behind a switch, and open on the moment it goes wrong. One figure usually does. Never show more than two. Then hold it to these:

- **Their own case.** Do not only replay the given input. Vary it one change at a time, keeping its names and numbers, rather than swapping in a new example. Let the reader reach every input the reply mentions, one that behaves, one that takes the other branch and one that looks harmless but still fails. Use a slider for a number that can be anything, crossing the point where the outcome flips, `again` for chance. When their input is a list, a word or an array, make it a `text` control that the presets fill in, so they can type their own.
- **One set of numbers.** Every number and claim in the reply can be seen or set in the figure, general claims such as "any other start fails too" included. Compute both from the same code. Run any extra example before you mention it, and check that it shows what you say.
- **No skipped step.** One frame per change, above all where they guessed wrong. At a choice, show the options not taken with their values. Show code whole and on every step light the line that runs, together with the call it runs in. When a value swings or drifts as the steps go by, plot the value itself against the step.
- **Named parts.** Name an option by what it shows, such as "gap in the middle", and mark the line or value it changes. Every color, row and column says what it is, and things of different kinds, such as output and queues, get separate shapes. A color means one thing. Call figures by name, never left, right or above, since phones stack them. Axes hold still while stepping and refit when the case changes, but never so wide that the opening step looks flat. The one-line conclusion and at most three live numbers go right under the controls, above the figure.
- **One composed screen.** The reader sees 728 by 640 at once. Plan the arrangement before you write, like a designer with a fixed frame. Give the main drawing the most room. Put what explains it beside it in `panels`, and things to compare in equal panels. Tall blocks such as code, trees and stacks stand side by side, wide ones such as rows and timelines lie on top of each other. Every block must earn its place: drop what the reply says or another block shows.

Pipe a quoted heredoc to `node <skill-dir>/scripts/build.mjs`, and load T3 `html_preview` and `html_render` in that same turn. Write only the view, in the reader's language. The API below is complete, so never read the assets or the generated bundle. It prints the path of `view.html` and writes `check.html` beside it.

Preview only `check.html`, at width 1120. On top is the figure at its real size, with empty areas and the end of the screen marked in dashes, and below are its states at phone width. The console gives the size and place of every block, then `FIX` lines. Look at the whole as a picture first: does the eye land on the main drawing, are the blocks in balance, is nothing tiny, lost or cut? Rearrange until the `FIX` lines are gone or you can say why the space is right. Then read each state as the reader would. Does the view open on the step that surprises them, and does each option land on its own key step? The console lists the caption of every step of every option. Is each one true at its step, and does the last say it is done? Clear every warning it prints. Fix the source, rebuild and look again, at most twice. Only then `html_render` the final `view.html`, once, with a title and the height the console gives. A rendered figure cannot be taken back. If building keeps failing, answer in text.

A whole view, for "why is my redo gone after I type?":

```js
const SOURCE = `function type(ch) {
  undo.push(text); text += ch
  redo.length = 0
}
function back() { redo.push(text); text = undo.pop() }
function again() { undo.push(text); text = redo.pop() }`
function run(keys, keep) {
  let text = "", undo = [], redo = []
  const frames = [], save = (say, lines) => frames.push({ say, lines, text, undo: [...undo], redo: [...redo] })
  save("Nothing typed yet.", [])
  for (const key of keys) {
    const lost = redo.at(-1)
    if (key === "back") { redo.push(text); text = undo.pop(); save(`Undo: "${redo.at(-1)}" waits in redo.`, [5]) }
    else if (key === "again") {
      if (!redo.length) { save("**Redo has nothing to bring back.**", [6]); continue }
      undo.push(text); text = redo.pop(); save(keep ? `**Redo jumps to "${text}", and the x is gone.**` : `Redo brings back "${text}".`, [6])
    } else {
      undo.push(text); text += key; if (!keep) redo = []
      save(lost && !keep ? `**Typing "${key}" threw "${lost}" away.** It no longer follows from "${text}".` : `Typed "${key}".`, keep ? [2] : [2, 3])
    }
  }
  return frames
}
const keys = ["a", "b", "back", "x", "again"], runs = [run(keys, false), run(keys, true)]
show({ i: choice("Typing", ["clears redo", "leaves redo"], 0, { s: [4, 5] }), s: steps(({ i }) => runs[i], 4, "keys pressed") },
  ({ i, s }, w) => [
    note(s.say),
    stats([["Text", s.text || "empty"]]),
    panels(w,
      ["What runs", () => [code(i ? SOURCE.replace("redo.length = 0", "") : SOURCE, s.lines)]],
      ["The two stacks, newest first", w => [lanes({ rows: [["Undo", s.undo.toReversed().map(t => t || "empty"), 1], ["Redo", s.redo.toReversed(), 2]] }, w)]]),
  ])
```

**Controls** go in `show`'s first argument, `{}` for none. The view gets their values.
- `range(label, min, max, step, start)` number. `choice(label, [names], start, {n:[3,5]})` index. The last part moves control `n`, of any kind, when an option is picked, so each option lands on its own key step.
- `steps([frames], startIndex, label)` current frame, with play and back. The label says what one step is, such as "files changed", unless the first glance shows it. It shows the frame index from 0, so frame 0 is the start and the reply can cite the same numbers. When cases differ in length, give `({i})=>[frames]` of the other controls. Run the real algorithm, push a copy of its state each step.
- `point(label, x, y, step)` `[x, y]`, dragged inside `plane({drag:[p]})`.
- `text(label, "9,7,8", s=>value)` typed input. Throw an Error saying what to type, and the last good value stays. Use it for a list or word the reader will want to replace, beside presets.
- `cell(label, row, col)` `[row, col]`, picked by clicking in `cells({pick:p})`.
- `ask(question, [options], rightIndex, why)` lets the reader commit before seeing. Gives the picked index or -1.
- `again(label)` press count, for `random(count)` which returns a repeatable generator.
- `when(control, ({i})=>i===2)` hides a control in cases where it does nothing.

**Layout.** `panels(w, ["Title", w=>[shapes]], ["Title", w=>[shapes]])` sets two to four cards of equal height side by side, picks the widths that come out lowest without breaking code lines, and stacks them on phones. Always pass on the inner `w`. Blocks outside panels stack at full width. Plan with rough sizes: a cell is 44 square, a code line 20 tall and 7 per letter, a tree level 60, a lane 45, a message 37, a plot 260 tall, a graph node 100 apart.

**Shapes** take `(options, w)`. Compose them freely. Colors are 1 to 6: 1 main, 2 contrast, 3 good, 5 wrong. Surprising is not wrong. Keep one color per thing.
- `plot({x:[lo,hi], lines:[{fn|points, label, color, dash, step}], dots:[[x,y,label,color,open]], areas:[{fn, base, from, to, label, color}], bars:[[x0,x1,height,color]], xLabel, yLabel})` The y axis fits what is drawn. Pass `y:[lo,hi]` only for a curve with a pole. `step` draws a value that jumps, such as a stock count, as stairs.
- `plane({x, y, vectors:[[dx,dy,label,color,fromX,fromY]], shapes:[{points,label,color,dash}], lines, dots, circles:[[x,y,r,label,color]], matrix:[[a,b],[c,d]], drag})` equal units, `matrix` bends the grid.
- `surface({f:(x,y)=>z, x, y, paths:[{points:[[x,y]],label,color}], dots:[[x,y,label]]})` turnable, beside its contour map, so give it the full width.
- `cells({values:[…] | rows:[[…]], rowLabels, colLabels, marks:[[row,col,color]], path:[[row,col,color]], at:{name:col}, range:[from,to], heat:true, pick})` For `values`, marks are `[col,color]`. A path color paints the arrow into that cell, to tell costly moves from free ones.
- `tree({root:{label,note,color,kids:[…]} | heap:[…], marks:{index:color}})` null keeps a gap.
- `memory({frames:[["main",{a:"@x",n:1}]], heap:{x:[1,2],y:{next:"@x"}}, titles:{x:"list"}, marks:{x:1,"main.a":2}})` `"@id"` draws an arrow.
- `flow({nodes:[[id,label,detail]], edges:[[from,to,label]], active:[id,id]})` lights one connected route.
- `network({nodes:[[id,label,color,note]], edges:[[from,to,label,color,dash]], at:{name:id}, directed:false, row:true, place:{id:[col,row]}})` graphs, state machines, linked lists. A note such as a distance sits beside its node. `row` keeps the given order while pointers change. For any other graph whose edges change, fix the spots with `place`. When one structure points into another, such as a table of keys into a list, draw both in one graph, so that the link is a line.
- `sequence({actors:[[name,color]], messages:[[from,to,label,color,{dash,lost,lands:2}]], at:n})` who sends what to whom, in order. `at` is how many have happened. The same name twice is an action or a wait there. `dash` is a reply, `lost` never arrives, `lands` arrives that many messages later.
- `modules({groups:[[folder,[[file,about,source]]]], edges:[[user,used,label,dashed]], routes:[[name,[file,file]]], marks:{file:color}, open:file})` numbers the files along a named route, which must follow the edges. A click shows a file's links and source.
- `tracks({x:[0,10], unit, rows:[[name,[[start,end,label,color]]]], at})` intervals on one clock.
- `lanes({rows:[[name,[item,[item,color]],color]]})` queues, stacks and buffers, next item first.
- `bars({items:[[label,value,color]], unit, share:true})` For parts, value is `[[name,amount,color]]`.
- `crowd({groups:[[label,count,color]]})` one dot per case.
- `code(source,[lines])`, `stats([[label,value]])` rounds raw numbers itself and takes a matrix `[[1,0],[0,1]]`, `note(text)`, `legend([[label,color]])`, `pair(w, w=>left, w=>right)` two halves even on phones.

Set `aria` on each shape. Plain DOM and SVG nodes also work. No network, secrets or invented data. Label assumptions.

The reply must stand alone without the figure, and stay under 250 words or 450 Chinese characters, code and formulas aside. Only a tour of a project may run to twice that. The first sentence is the answer. Then say why their idea fails, in the order they would think it, and where it does hold. Then at most three lines on the figure, each naming an option or step that changes the answer and what it proves. Skip options that only confirm. Number a list only when its numbers are the figure's steps, and offer every value you mention as an option. Write about an option only from its listed steps, never from what the code ought to do. Cut tables and steps the figure already shows, and theory, history or alternatives they did not ask for. Side findings get one line in total. Never mention this skill, its tools or their troubles.

Then attack the reply before you send it. Take each sentence with a number, a comparison, or a word like every, always, must, only or never, and look in the figure's own data for the case that breaks it. The first terms, the last step and the lucky case are where it usually breaks. Say exactly what holds, and from where on. The reader sees only this final reply, so never correct or mention an earlier draft.
