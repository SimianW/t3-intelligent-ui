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
