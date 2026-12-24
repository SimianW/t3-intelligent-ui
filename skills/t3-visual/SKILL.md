---
name: t3-visual
description: In T3 Code, visualize relationships, sequences or changes that take effort to imagine. Skip quick answers, routine edits and text-only requests.
---

Draw the relationship from actual evidence. Label assumptions. Keep a reference visible. Add controls only to reveal a change. Check the decisive boundary.

Pipe a quoted heredoc to `node <skill-dir>/scripts/build.mjs`. Write just the view, using the reader's language. This API suffices. Never read or paste the generated bundle. Pass its printed path to T3 `html_preview` then `html_render` with title and preview contentHeight. Inspect narrow layouts, fix source if needed. Fall back to text on failure.

```js
show({a:range("Step",0,5,1,2),i:choice("Mode",["A","B"],0)},
 ({a,i},w)=>[stats([["Total",a+i]]),note("…")])
```

Controls return numbers (choice index starts at zero). Use `{}` for none. Return nodes at width w.

- `plot({x:[-2,2],y:[0,4],lines:[{fn:x=>x*x,label:"…",color:1},{points:[[0,0],[1,2]],dash:true}],dots:[[1,1,"P",1]]},w)`. Colors 1–6. Null breaks a path. Open dot: `[x,y,label,color,true]`. Optional `xLabel,yLabel`.
- `flow({nodes:[["a","Start","detail"],["b","End"]],edges:[["a","b","why"]],active:["a","b"]},w)`. Trace connected steps. For parallel edges use `active:["a",["b","why"]]`. Split dense graphs. `code(source,[2,3])` highlights lines starting at 1.
- `tracks({x:[0,10],unit:"s",rows:[["A",[[0,6,"Work",1]]],["B",[[4,9,"Wait",2]]]],at:6},w)` aligns intervals.

Set `aria` for each graphic. Custom DOM and SVG work. Use textContent for data. No secrets, network or external code. State stays local. Keep proof and takeaway in the reply.
