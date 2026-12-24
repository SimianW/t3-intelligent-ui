---
name: t3-visual
description: In T3 Code, show how something behaves instead of only telling. Use before explaining why or how, when the reader would have to replay steps, state, shape, timing, proportions or links in their head. Skip facts, commands, edits and text-only requests.
---

First name the one thing the reader pictures wrongly. Draw that, with their expectation or the alternative beside it, and open on the moment it goes wrong. One figure beats two. Then hold it to these:

- **Their own case.** Do not only replay the given input. Let the reader switch to an input that behaves, and to one that takes the other branch.
- **One set of numbers.** Every number and claim in the reply can be seen or set in the figure. Compute both from the same code. Run any extra example before you mention it, and check that it shows what you say.
- **No skipped step.** One frame per change, above all where they guessed wrong. At a choice, show the options not taken with their values.
- **Follow it to the end.** No control position may leave the picture unchanged, stale or off the edge. Captions change with the state.
- **One phone screen.** Controls, figure and caption fit 360 by 640. Step through rounds instead of stacking them. Show each value once, in the figure, a stat or the caption. Fit the axes to what moves, not to round numbers. Set text beside a narrow grid with `split`.

Pipe a quoted heredoc to `node <skill-dir>/scripts/build.mjs`, and load T3 `html_preview` and `html_render` in that same turn. Write only the view, in the reader's language. The API below is complete, so never read the assets or the generated bundle. Preview the printed path, look at it, fix what is wrong, then `html_render` it with a title and the preview's contentHeight. If building keeps failing, answer in text.

```js
show({ n: range("Step", 0, 5, 1, 2), i: choice("Mode", ["A", "B"], 0) },
  ({ n, i }, w) => [cells({ values: [3, 1, 2], at: { n } }, w), note("**Why** …")])
```

**Controls** go in `show`'s first argument, `{}` for none. The view gets their values.
- `range(label, min, max, step, start)` number. `choice(label, [names], start)` index.
- `steps([frames], startIndex)` current frame, with play and back. Run the real algorithm, push a copy of its state each step.
- `point(label, x, y, step)` `[x, y]`, dragged inside `plane({drag:[p]})`.
- `ask(question, [options], rightIndex, why)` lets the reader commit before seeing. Gives the picked index or -1.
- `again(label)` press count, for `random(count)` which returns a repeatable generator.

**Shapes** take `(options, w)`. Compose them freely. Colors are 1 to 6: 1 main, 2 contrast, 3 good, 5 wrong. Surprising is not wrong. Keep one color per thing.
- `plot({x:[lo,hi], y:[lo,hi], lines:[{fn|points, label, color, dash}], dots:[[x,y,label,color,open]], areas:[{fn, base, from, to, label, color}], bars:[[x0,x1,height,color]], xLabel, yLabel})`
- `plane({x, y, vectors:[[dx,dy,label,color,fromX,fromY]], shapes:[{points,label,color,dash}], lines, dots, circles:[[x,y,r,label,color]], matrix:[[a,b],[c,d]], drag})` equal units, `matrix` bends the grid.
- `surface({f:(x,y)=>z, x, y, paths:[{points:[[x,y]],label,color}], dots:[[x,y,label]]})` turnable, beside its contour map.
- `cells({values:[…] | rows:[[…]], rowLabels, colLabels, marks:[[row,col,color]], path:[[row,col]], at:{name:col}, range:[from,to], heat:true})` For `values`, marks are `[col,color]`.
- `tree({root:{label,note,color,kids:[…]} | heap:[…], marks:{index:color}})` null keeps a gap.
- `memory({frames:[["main",{a:"@x",n:1}]], heap:{x:[1,2],y:{next:"@x"}}, titles:{x:"list"}, marks:{x:1,"main.a":2}})` `"@id"` draws an arrow.
- `flow({nodes:[[id,label,detail]], edges:[[from,to,label]], active:[id,id]})` lights one connected route.
- `modules({groups:[[folder,[[file,about,source]]]], edges:[[user,used,label]], marks:{file:color}, open:file})` click a file for its links and source.
- `tracks({x:[0,10], unit, rows:[[name,[[start,end,label,color]]]], at})` intervals on one clock.
- `bars({items:[[label,value,color]], unit, share:true})` For parts, value is `[[name,amount,color]]`.
- `crowd({groups:[[label,count,color]]})` one dot per case.
- `code(source,[lines])`, `stats([[label,value]])`, `note(text)`, `split(w, w=>left, w=>right)` stacks on phones, `pair(…)` never does.

Set `aria` on each shape. Plain DOM and SVG nodes also work. No network, secrets or invented data. Label assumptions.

The reply must stand alone without the figure: answer first, then the reason, then what to try in the figure and what that shows. Name each preset you added. Cut every table and list the figure already shows, and give side findings one line.
