show({ h: range("Horizontal step h", -1, 1, 0.05, 1) }, ({ h }, w) => {
  const slope = 2 + h;
  const lines = [
    { fn: (x) => x * x, label: "Parabola" },
    { fn: (x) => 2 * x - 1, color: 2, dash: true, label: "Tangent" },
  ];
  const dots = [[1, 1, "P", 2]];
  if (h !== 0) {
    lines.push({ fn: (x) => 1 + slope * (x - 1), color: 3, label: "Secant" });
    dots.push([1 + h, (1 + h) ** 2, "Q", 3]);
  }
  return [
    plot(
      {
        x: [-0.25, 2.25],
        y: [-1, 4.5],
        lines,
        dots,
        aria: "The secant through P and Q approaches the tangent as h approaches zero.",
      },
      w,
    ),
    stats([
      ["Secant slope", h === 0 ? "Undefined" : slope.toFixed(2)],
      ["Tangent slope", "2"],
      ["Slope difference", h === 0 ? "—" : Math.abs(h).toFixed(2)],
    ]),
    note(
      h === 0
        ? "At zero the points coincide. Only the limiting slope is defined."
        : "Move Q toward P from either side. The gap between the slopes equals the size of the step.",
    ),
  ];
});
