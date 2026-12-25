const story = (key) => [
  ["Phone", "Server", key ? "pay $20, key 7f" : "pay $20", 1],
  ["Server", "Bank", "charge $20", 2],
  ["Bank", "Server", "done", null, { dash: true }],
  ["Server", "Phone", "paid", null, { dash: true, lost: true }],
  ["Phone", "Phone", "5 s without an answer, so try again"],
  ["Phone", "Server", key ? "pay $20, key 7f" : "pay $20", 1],
  ...(key
    ? [["Server", "Server", "key 7f is already paid", 3]]
    : [
        ["Server", "Bank", "charge $20", 5],
        ["Bank", "Server", "done", null, { dash: true }],
      ]),
  ["Server", "Phone", "paid", null, { dash: true }],
];
const all = [story(false), story(true)];
const said = (messages, n) => {
  const [from, to, label, , extra] = messages[n - 1] ?? [];
  if (!n) return "Nothing has been sent yet.";
  if (extra?.lost) return "**The reply is lost.** The money has moved, but the phone cannot know.";
  if (from === to) return `${from}: ${label}.`;
  return `${from} to ${to}: ${label}.`;
};
show(
  {
    i: choice("Retry", ["Plain retry", "Retry with a key"], 0, { n: [7, 7] }),
    n: steps(({ i }) => [...all[i], null].map((_, n) => n), 7),
  },
  ({ i, n }, w) => {
    const charged = all[i].slice(0, n).filter((m) => m[1] === "Bank").length * 20;
    return [
      note(charged > 20 ? "**The customer has now paid twice.**" : said(all[i], n)),
      stats([["Charged so far", `$${charged}`]]),
      sequence(
        { actors: ["Phone", "Server", "Bank"], messages: all[i], at: n, aria: "A payment and its retry" },
        w,
      ),
    ];
  },
);
