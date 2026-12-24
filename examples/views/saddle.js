const walk = (y, n) =>
  Array.from({ length: n + 1 }, (_, i) => [0.8 ** i, y * 1.2 ** i]);
show(
  {
    start: choice("Start", ["(1, 0.01)", "(1, 0)"], 0, { n: [26, 26] }),
    n: range("Step", 0, 26, 1, 26),
  },
  ({ start, n }, w) => {
    const path = walk(start ? 0 : 0.01, n);
    const [x, y] = path.at(-1);
    return [
      note(
        start
          ? "**Exactly on the ridge line.** Zero times 1.2 stays zero, so only x shrinks."
          : Math.abs(y) > x
            ? "**y has overtaken x.** The point now slides away."
            : "x shrinks faster than y grows, so this still looks like convergence.",
      ),
      stats([["x", x], ["y", y], ["x² − y²", x * x - y * y]]),
      surface(
        {
          f: (a, b) => a * a - b * b,
          x: [-1.2, 1.2],
          y: [-1.2, 1.2],
          paths: [{ points: path, label: "Gradient descent, step size 0.1", color: 2 }],
          dots: [[x, y, `Step ${n}`]],
          aria: "Descent path on a saddle",
        },
        w,
      ),
    ];
  },
);
