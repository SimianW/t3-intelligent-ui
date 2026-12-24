show(
  { i: choice("Inspect", ["Build", "Display", "Change a value"], 0) },
  ({ i }, w) => [
    flow(
      {
        nodes: [
          ["source", "View source", "stdin or file"],
          ["cli", "build.mjs", "Syntax check"],
          ["lib", "Local assets", "Controls and renderers"],
          ["file", "view.html", "One file"],
          ["frame", "T3 frame", "Display the view"],
          ["state", "Local state", "Handle input"],
        ],
        edges: [
          ["source", "cli"],
          ["lib", "cli"],
          ["cli", "file"],
          ["file", "frame"],
          ["frame", "state", "event"],
          ["state", "frame", "redraw"],
        ],
        active: [
          ["source", "cli", "file"],
          ["file", "frame"],
          ["frame", "state", "frame"],
        ][i],
        aria: "Local build inputs, display and interaction",
      },
      w,
    ),
    note(
      [
        "The builder reads the view and the library as text. Syntax checks never run the view.",
        "After a preview, the host displays the finished document. No separate server is required.",
        "The frame reads the new value and renders the view again without another model call.",
      ][i],
    ),
  ],
);
