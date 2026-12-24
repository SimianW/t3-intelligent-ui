const source = [
  "def add(x, bag=[]):\n    bag.append(x)\n    return bag\n\na = add(1)\nb = add(2)",
  "def add(x, bag=None):\n    bag = bag or []\n    bag.append(x)\n    return bag\n\na = add(1)\nb = add(2)",
];
function run(shared) {
  const heap = shared ? { d: [] } : {};
  const main = {};
  const frames = [];
  const [body, first] = shared ? [2, 5] : [3, 6];
  const push = (lines, say, changed) =>
    frames.push(structuredClone({ lines, say, changed, heap, main }));
  push([1], shared ? "Python creates the default list once, here." : "No list exists yet.");
  [["a", 1], ["b", 2]].forEach(([name, x], i) => {
    const id = shared ? "d" : name;
    heap[id] ??= [];
    heap[id].push(x);
    push(
      [body, first + i],
      shared && i ? "**2 lands in the list that `a` already names.**" : `${x} goes into ${shared ? "the default list" : "a new list"}.`,
      id,
    );
    main[name] = "@" + id;
    push([first + i], `\`${name}\` now names that list.`, id);
  });
  return frames;
}
const cases = [run(true), run(false)];
show(
  {
    version: choice("Default value", ["bag=[]", "bag=None"], 0, { frame: [3, 3] }),
    frame: steps(({ version }) => cases[version], 3),
  },
  ({ version, frame }, w) => [
    note(frame.say),
    code(source[version], frame.lines),
    memory(
      {
        frames: [["main", frame.main]],
        heap: frame.heap,
        titles: { d: "default list", a: "first list", b: "second list" },
        marks: frame.changed ? { [frame.changed]: 2 } : {},
        aria: "Names pointing at lists",
      },
      w,
    ),
    legend([["Changed in this step", 2]]),
  ],
);
