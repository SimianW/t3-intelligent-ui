const source = `async function get(id) {
  if (cache.has(id)) return cache.get(id)
  const row = await db.read(id)
  cache.set(id, row)
  return row
}`;
show(
  { mode: choice("Same key", ["Warm", "Cold", "Overlapping"], 2) },
  ({ mode }, w) => {
    const paths = [
      ["start", "lookup", "hit"],
      ["start", "lookup", "read", "store", "done"],
      ["start", "lookup", "read", "lookup", "read", "store", "done"],
    ];
    return [
      flow(
        {
          nodes: [
            ["start", "Request A"],
            ["lookup", "Cached?"],
            ["hit", "Return cached row"],
            ["read", "Await database"],
            ["store", "Write to cache"],
            ["done", "Return new row"],
          ],
          edges: [
            ["start", "lookup"],
            ["lookup", "hit", "yes"],
            ["lookup", "read", "no"],
            ["read", "store"],
            ["store", "done"],
            ...(mode === 2 ? [["read", "lookup", "B arrives"]] : []),
          ],
          active: paths[mode],
          aria: "Cache lookup and possible database reads for the same key",
        },
        w,
      ),
      code(source, [[2], [3, 4], [2, 3]][mode]),
      note(
        [
          "No reads. The early return skips the database.",
          "One read. The row enters the cache after the await.",
          "Two reads. While A waits, B checks the still-empty cache. The back arrow marks a second call, not a loop in A.",
        ][mode],
      ),
    ];
  },
);
