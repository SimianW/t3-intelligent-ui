---
name: t3-visual
description: In T3 Code, show how something behaves instead of only telling. Use before explaining why or how, also why code loops, hangs or gives a wrong result, when the reader would have to replay steps, state, shape, timing, proportions or links in their head. Skip facts, commands, edits and text-only requests.
---

First name the one thing the reader pictures wrongly. Draw it as the very things the question names, the shape, the parts, the difference they noticed, and any count or sum derived from them only beside that. Draw it with their expectation or the alternative beside it, never behind a switch, and open on the step where the two visibly differ, never before it. The reply cites that same step. One figure usually does. Never show more than two. Then hold it to these:

- **Their own case.** Do not only replay the given input. Vary it one change at a time, keeping its names and numbers, rather than swapping in a new example. Let the reader reach every input the reply mentions, one that behaves, one that takes the other branch and one that looks harmless but still fails. Use a slider for a number that can be anything, crossing the point where the outcome flips, `again` for chance, one press playing many rounds. When their input is a list, a word or an array, make it a `text` control that the presets fill in, so they can type their own.
- **One set of numbers.** Every number and claim in the reply can be seen or set in the figure, general claims such as "any other start fails too" included. Compute both from the same code, on a size that gives whole people and things. Run any extra example before you mention it, and check that it shows what you say.
- **No skipped step.** One frame per change, above all where they guessed wrong. At a choice, show the options not taken with their values. Show code whole and on every step light the line the caption speaks of, the one that just ran and not the next, together with the call it runs in. When a value swings or drifts as the steps go by, plot the value itself against the step. Mark the point where the outcome flips or two lines cross, with its value. Bars that compare two ways show what each costs in total, since halfway counts look equal.
- **Named parts.** Name an option by what it shows, such as "gap in the middle", and mark the line or value it changes. One thing has one name in the figure and the reply, and code or a command keeps its real text. Every color, row, column and dot says what it is, with its value where that is the point, and things of different kinds, such as output and queues, get separate shapes. A color means one thing. Call figures by name, never left, right or above, since phones stack them. Axes hold still while stepping and refit when the case changes, but never so wide that the opening step looks flat. The one-line conclusion and at most three live numbers go right under the controls, above the figure.
- **One composed screen.** The figure gets 728 by 560, so that the first lines of the reply still show below it. Two figures share that room. Plan the arrangement before you write, like a designer with a fixed frame. Give the main drawing the most room, more than the code beside it. Put what explains it beside it in `panels`, and things to compare in equal panels. Tall blocks such as code, trees and stacks stand side by side, wide ones such as rows and timelines lie on top of each other. Every block must earn its place: drop what the reply says or another block shows. Numbers to compare go in `cells` or `bars`, never in sentences, and a table about lines of code has the code itself as its row names.

Pipe a quoted heredoc to `node <skill-dir>/scripts/build.mjs`, and load T3 `html_preview` and `html_render` in that same turn. Write only the view, in the reader's language. The API below is complete, so never read the assets or the generated bundle. It prints the path of `view.html` and writes `check.html` beside it.

Preview only `check.html`, at width 1120. On top is the figure at its real size, with empty areas and the end of the screen marked in dashes, and below are its states at phone width. The console gives the size and place of every block, then `FIX` lines. Look at the whole as a picture first: does the eye land on the main drawing, are the blocks in balance, is nothing tiny, lost or cut? Rearrange until the `FIX` lines are gone or you can say why the space is right. Then read each state as the reader would. Does the view open on the step that surprises them, and does each option land on its own key step? The console lists the caption of every step of every option. Is each one true at its step, and does the last say it is done? Clear every warning it prints. Fix the source, rebuild and look again, at most twice. Only then `html_render` the final `view.html`, once, with a title and the height the console gives. A rendered figure cannot be taken back. If building keeps failing, answer in text.

```js
const runs = [run(true), run(false)] // the real algorithm, one saved state per step
show({ i: choice("Order", ["Yours", "The book's"], 0, { s: [3, 5] }), s: steps(({ i }) => runs[i], 3) },
  ({ i, s }, w) => [
    note(`**${s.what}**`),
    stats([["Compared", s.count]]),
    panels(w,
      ["Code", () => [code(SOURCE, [s.line])]],
      ["The list now", w => [cells({ values: s.list, at: { i: s.at } }, w), lanes({ rows: [["Waiting", s.queue]] }, w)]]),
  ])
```

**Controls** go in `show`'s first argument, `{}` for none. The view gets their values.
- `range(label, min, max, step, start, [marks])` number. Marks are values one press away under the slider: put there every value the reply mentions and the point where the outcome flips. `choice(label, [names], start, {n:[3,5]})` index. The last part moves control `n`, of any kind, when an option is picked, so each option lands on its own key step.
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
- `bars({items:[[label,value,color]], unit, share:true, max})` `max` holds the scale still while a slider moves. For parts, value is `[[name,amount,color]]`.
- `crowd({groups:[[label,count,color]], rows:true})` one dot per case. `rows` gives each group its own line. No color is grey, for cases ruled out.
- `code(source,[2])` lights line 2, `[[2,"log(i)"]]` only that part of it, for a callback that runs later. `stats([[label,value]])` rounds raw numbers itself and takes a matrix `[[1,0],[0,1]]`, `note(text)`, `legend([[label,color,dash]])`, `pair(w, w=>left, w=>right)` two halves even on phones.

Set `aria` on each shape. Plain DOM and SVG nodes also work. No network, secrets or invented data. Label assumptions.

The reply must stand alone without the figure, and stay under 250 words or 450 Chinese characters, code and formulas aside. Only a tour of a project may run to twice that. The first sentence is the answer, no wider than what holds: it carries every assumption its number rests on, and the figure's own sliders must not be able to break it. Then say why their idea fails, in the order they would think it, and where it does hold. Then at most three lines on the figure, each naming an option or step that changes the answer and what it proves. Skip options that only confirm. Number a list only when its numbers are the figure's steps, and offer every value you mention as an option. Write about an option only from its listed steps, never from what the code ought to do. Cut tables and steps the figure already shows, and theory, history or alternatives they did not ask for. Give one way to fix it, two at most. Side findings get one line in total. Never mention this skill, its tools or their troubles.

Then attack the reply before you send it. Take each sentence with a number, a comparison, or a word like every, always, must, only or never, and look in the figure's own data for the case that breaks it. The first terms, the last step and the lucky case are where it usually breaks. Say exactly what holds, and from where on. The reader sees only this final reply, so never correct or mention an earlier draft.
