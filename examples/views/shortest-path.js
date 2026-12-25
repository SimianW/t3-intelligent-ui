const roads = (direct) => [["A", "B", direct], ["A", "C", 1], ["C", "B", 2], ["B", "D", 1], ["C", "D", 5]];
function dijkstra(edges) {
  const best = { A: 0, B: Infinity, C: Infinity, D: Infinity };
  const done = [];
  const via = {};
  const frames = [];
  const save = (text, now, edge) =>
    frames.push({ text, now, edge, best: { ...best }, done: [...done], via: { ...via } });
  save("Only the start is known. Its distance is 0.");
  while (done.length < 4) {
    const now = Object.keys(best).filter((k) => !done.includes(k)).sort((a, b) => best[a] - best[b])[0];
    done.push(now);
    save(`**${now} is settled at ${best[now]}.** No unsettled place is closer.`, now);
    edges.forEach(([from, to, cost], i) => {
      if (from !== now) return;
      const sum = best[from] + cost;
      const old = best[to];
      if (sum < old) {
        best[to] = sum;
        via[to] = i;
        save(
          old === Infinity
            ? `First way to ${to}: ${sum}.`
            : `**${to} drops from ${old} to ${sum}.** The detour through ${from} is cheaper.`,
          now,
          i,
        );
      } else save(`${to} stays at ${old}. This way would cost ${sum}.`, now, i);
    });
  }
  return frames;
}
const runs = [4, 2].map((direct) => dijkstra(roads(direct)));
show(
  {
    i: choice("Direct road from A to B", ["costs 4", "costs 2"], 0, { f: [5, 5] }),
    f: steps(({ i }) => runs[i], 5),
  },
  ({ i, f }, w) => [
    note(f.text),
    legend([["settled", 3], ["road being tried", 2], ["best way so far", 1]]),
    network(
      {
        place: { A: [0, 0], B: [1, -0.6], C: [1, 0.6], D: [2, 0] },
        nodes: Object.entries(f.best).map(([k, d]) => [
          k,
          k,
          f.done.includes(k) ? 3 : null,
          d === Infinity ? "∞" : d,
        ]),
        edges: roads([4, 2][i]).map((road, k) => [
          ...road,
          k === f.edge ? 2 : Object.values(f.via).includes(k) ? 1 : null,
        ]),
        at: { now: f.now },
        aria: "Four places, the roads between them and the best distance found so far",
      },
      w,
    ),
  ],
);
