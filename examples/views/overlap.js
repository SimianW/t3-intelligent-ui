show(
  {
    delay: range("B arrives after A (ms)", 0, 120, 5, 30),
    coalesce: choice("Cache", ["Results", "Shared promise"]),
  },
  ({ delay, coalesce }, w) => {
    const pending = delay < 80;
    const duplicate = pending && !coalesce;
    const end = duplicate ? delay + 80 : Math.max(delay, 80);
    const action = duplicate ? "Read" : pending ? "Join" : "Hit";
    return [
      tracks(
        {
          x: [0, 200],
          unit: "ms",
          rows: [
            ["A", [[0, 80, "Read", 1]]],
            ["B", [[delay, end, action, duplicate ? 2 : 3]]],
          ],
          at: 80,
        },
        w,
      ),
      stats([
        ["Database reads", duplicate ? 2 : 1],
        ["B waits", end - delay + " ms"],
      ]),
      note(
        "Each read takes 80 ms. A writes before B checks if both events happen at the same instant.",
      ),
    ];
  },
);
