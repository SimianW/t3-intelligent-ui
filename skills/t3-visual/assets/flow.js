let lastFlow;
function flow(options, width) {
  const FONT = "system-ui, sans-serif";
  const LABEL = { font: `600 14px ${FONT}`, line: 18 };
  const SMALL = { font: `400 12px ${FONT}`, line: 15 };
  const TRACK = 12;
  const PIN = 16;
  const EDGE_PAD = 6;
  const TOP_PAD = 10;
  const W = Math.max(120, Math.floor(width) || 0);
  const canvas = document.createElement("canvas").getContext("2d");
  const measured = new Map();
  const sum = (list, value) => list.reduce((t, x) => t + value(x), 0);

  function measure(text, style) {
    const key = style.line + text;
    if (!measured.has(key)) {
      canvas.font = style.font;
      measured.set(key, canvas.measureText(text).width);
    }
    return measured.get(key);
  }

  function wrap(text, style, max) {
    const pack = (limit) => {
      const lines = [];
      let line = "";
      let broken = 0;
      for (const part of text.match(/\s+|[^\s/_.:-]+[/_.:-]*|[/_.:-]+/g) ||
        []) {
        if (measure((line + part).trim(), style) <= limit) {
          line += part;
          continue;
        }
        if (line.trim()) lines.push(line.trim());
        line = part.trim();
        if (measure(line, style) <= limit) continue;
        if (!/[\u2e80-\u9fff\uac00-\ud7af]/.test(part)) broken++;
        const chars = [...line];
        line = "";
        for (const char of chars) {
          if (line && measure(line + char, style) > limit) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
      }
      if (line.trim()) lines.push(line.trim());
      return { lines, broken };
    };
    let best = pack(max);
    if (best.lines.length > 1) {
      for (let limit = max - 6; limit > 40; limit -= 6) {
        const next = pack(limit);
        if (next.lines.length > best.lines.length || next.broken > best.broken)
          break;
        best = next;
      }
    }
    return {
      ...best,
      width: Math.ceil(
        Math.max(0, ...best.lines.map((s) => measure(s, style))),
      ),
      height: best.lines.length * style.line,
    };
  }

  function readGraph() {
    const byId = new Map();
    const nodes = (options.nodes || []).map(([id, label, subtitle], index) => {
      if (byId.has(id)) throw new Error(`flow: duplicate node "${id}"`);
      const node = {
        index,
        label: String(label ?? id),
        subtitle: String(subtitle ?? ""),
        out: [],
        into: [],
        loops: [],
      };
      byId.set(id, node);
      return node;
    });
    const find = (id, where) => {
      if (!byId.has(id))
        throw new Error(`flow: unknown node "${id}" in ${where}`);
      return byId.get(id);
    };
    const seen = new Set();
    const edges = [];
    for (const [a, b, text] of options.edges || []) {
      const edge = {
        from: find(a, "edges"),
        to: find(b, "edges"),
        label: String(text ?? ""),
      };
      const key = JSON.stringify([edge.from.index, edge.to.index, edge.label]);
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push(edge);
      if (edge.from === edge.to) edge.from.loops.push(edge);
      else {
        edge.from.out.push(edge);
        edge.to.into.push(edge);
      }
    }
    const state = new Map();
    const visit = (node) => {
      state.set(node, "open");
      for (const edge of node.out) {
        if (state.get(edge.to) === "open") edge.back = true;
        else if (!state.has(edge.to)) visit(edge.to);
      }
      state.set(node, "done");
    };
    for (const node of [...nodes.filter((n) => !n.into.length), ...nodes])
      if (!state.has(node)) visit(node);
    for (const node of nodes) {
      node.after = node.out.filter((e) => !e.back).map((e) => e.to);
      node.before = node.into.filter((e) => !e.back).map((e) => e.from);
    }
    return { nodes, edges, find };
  }

  function rankNodes(nodes, cap) {
    const ranks = new Map();
    const used = [];
    const ready = nodes.filter((n) => !n.before.length);
    const depth = new Map();
    const depthOf = (n) => {
      if (!depth.has(n))
        depth.set(n, Math.max(-1, ...n.before.map(depthOf)) + 1);
      return depth.get(n);
    };
    let last = null;
    while (ready.length) {
      ready.sort(
        (a, b) =>
          (cap === 1 && last
            ? last.after.includes(b) - last.after.includes(a)
            : 0) ||
          (cap === 1 ? 0 : depthOf(a) - depthOf(b)) ||
          a.index - b.index,
      );
      const node = ready.shift();
      let rank = Math.max(-1, ...node.before.map((n) => ranks.get(n))) + 1;
      while ((used[rank] || 0) >= cap) rank++;
      ranks.set(node, rank);
      used[rank] = (used[rank] || 0) + 1;
      last = node;
      for (const next of new Set(node.after))
        if (next.before.every((n) => ranks.has(n))) ready.push(next);
    }
    for (const node of nodes) {
      if (node.before.length || !node.after.length) continue;
      const target = Math.min(...node.after.map((n) => ranks.get(n))) - 1;
      for (let r = target; r > ranks.get(node); r--) {
        if (used[r] >= cap) continue;
        used[ranks.get(node)]--;
        used[r]++;
        ranks.set(node, r);
      }
    }
    const kept = [...new Set(ranks.values())].sort((a, b) => a - b);
    for (const [node, rank] of ranks) ranks.set(node, kept.indexOf(rank));
    return ranks;
  }

  function buildRows({ nodes, edges }, cap) {
    const ranks = rankNodes(nodes, cap);
    const rankCount = Math.max(-1, ...ranks.values()) + 1;
    const labelled = new Set();
    const routed = edges.filter((e) => e.from !== e.to);
    const labelGap = (e) => ranks.get(e.from) - (e.back ? 1 : 0);
    for (const edge of routed) if (edge.label) labelled.add(labelGap(edge));
    const rows = [];
    const rowOf = [];
    for (let r = 0; r < rankCount; r++) {
      rowOf[r] = rows.length;
      rows.push({ items: [], nodes: true });
      if (labelled.has(r)) rows.push({ items: [], nodes: false });
    }
    const add = (item) => {
      item.at = rows[item.row].items.push(item) - 1;
      return item;
    };
    const boxes = new Map();
    for (const node of nodes)
      boxes.set(node, add({ node, row: rowOf[ranks.get(node)] }));
    const chains = routed.map((edge) => {
      const from = boxes.get(edge.from);
      const to = boxes.get(edge.to);
      const labelRow = edge.label ? rowOf[labelGap(edge)] + 1 : -1;
      const first = edge.back ? to.row : from.row + 1;
      const last = edge.back ? from.row : to.row - 1;
      const slots = [];
      for (let row = first; row <= last; row++)
        slots.push(add({ edge, row, labelled: row === labelRow }));
      return {
        edge,
        from,
        to,
        slots,
        path: edge.back ? slots : [from, ...slots, to],
      };
    });
    const links = rows.map(() => []);
    const holds = rows.map(() => []);
    for (const chain of chains) {
      chain.path.forEach((b, i) => {
        if (i) links[b.row - 1].push([chain.path[i - 1], b]);
      });
      if (chain.edge.back) {
        const target = chain.slots[0];
        const source = chain.slots[chain.slots.length - 1];
        target.lands = chain.to;
        source.leaves = chain.from;
        holds[target.row].push([target, chain.to]);
        holds[source.row].push([source, chain.from]);
      }
    }
    orderRows(rows, links, holds, chains);
    return { rows, chains, boxes: [...boxes.values()], tried: new Set() };
  }

  function orderRows(rows, links, holds, chains) {
    let budget = 3e6;
    const gapCost = (g) => {
      const list = links[g] || [];
      budget -= list.length ** 2 / 2 + 4;
      let cost = 0;
      for (let i = 0; i < list.length; i++)
        for (let j = 0; j < i; j++)
          if (
            (list[i][0].at - list[j][0].at) * (list[i][1].at - list[j][1].at) <
            0
          )
            cost++;
      return cost;
    };
    const holdCost = (r) =>
      sum(holds[r], ([slot, box]) => {
        const items = rows[r].items.slice(
          Math.min(slot.at, box.at) + 1,
          Math.max(slot.at, box.at),
        );
        return sum(items, (x) =>
          x.lands === box || x.leaves === box ? 0.01 : x.node ? 3 : 1.5,
        );
      });
    const total = () => sum([...rows.keys()], (r) => holdCost(r) + gapCost(r));
    const place = (row, items) => {
      row.items = items;
      items.forEach((item, i) => (item.at = i));
    };
    const save = () => rows.map((row) => [...row.items]);
    const restore = (state) =>
      state.forEach((items, r) => place(rows[r], items));

    let best = save();
    let bestCost = total();
    const keep = () => {
      const cost = total();
      if (cost < bestCost - 1e-6) {
        bestCost = cost;
        best = save();
        return true;
      }
      return false;
    };
    for (let sweep = 0; sweep < 10 && bestCost && budget > 0; sweep++) {
      const down = sweep % 2 === 0;
      const order = [...rows.keys()];
      if (!down) order.reverse();
      for (const r of order) {
        const list = links[down ? r - 1 : r] || [];
        const near = down ? 0 : 1;
        const score = new Map();
        for (const item of rows[r].items) {
          const mine = list.filter((link) => link[1 - near] === item);
          score.set(
            item,
            mine.length ? sum(mine, (l) => l[near].at) / mine.length : item.at,
          );
        }
        for (const [slot, box] of holds[r])
          if (!list.some((link) => link[1 - near] === slot))
            score.set(slot, score.get(box) + 0.1);
        place(
          rows[r],
          [...rows[r].items].sort((a, b) => score.get(a) - score.get(b)),
        );
      }
      keep();
    }
    restore(best);
    for (let pass = 0; pass < 8 && bestCost && budget > 0; pass++) {
      let improved = false;
      for (const { slots } of chains) {
        if (!slots.length) continue;
        for (const side of ["right", "left"]) {
          for (const slot of slots) {
            const rest = rows[slot.row].items.filter((x) => x !== slot);
            place(
              rows[slot.row],
              side === "right" ? [...rest, slot] : [slot, ...rest],
            );
          }
          if (keep()) improved = true;
          else restore(best);
        }
      }
      rows.forEach((row, r) => {
        const local = () => holdCost(r) + gapCost(r - 1) + gapCost(r);
        for (const item of [...row.items]) {
          let order = [...row.items];
          let cost = local();
          const rest = order.filter((x) => x !== item);
          for (let i = 0; i <= rest.length && budget > 0; i++) {
            const next = [...rest.slice(0, i), item, ...rest.slice(i)];
            place(row, next);
            const value = local();
            if (value < cost - 1e-6) {
              cost = value;
              order = next;
            }
          }
          place(row, order);
        }
      });
      if (keep()) improved = true;
      if (!improved) break;
    }
    restore(best);
  }

  function sizeItems({ rows, boxes }, preset) {
    const { across, textMax, uniform, inner } = preset;
    let penalty = 0;
    for (const box of boxes) {
      const { node } = box;
      box.title = wrap(node.label, LABEL, textMax);
      box.sub = wrap(node.subtitle, SMALL, textMax);
      penalty += 200 * (box.title.broken + box.sub.broken);
      penalty += 6 * (box.title.lines.length + box.sub.lines.length);
      box.w = Math.max(56, box.title.width + 28, box.sub.width + 28);
      box.h =
        box.title.height + box.sub.height + (box.sub.lines.length ? 3 : 0) + 20;
      box.holds = rows[box.row].items.filter(
        (x) => x.lands === box || x.leaves === box,
      );
      const ports = box.holds.length + 2 * node.loops.length;
      const main = across ? "w" : "h";
      box[main] = Math.max(box[main], ports * PIN + 12);
      box.loops = node.loops.map((edge) => ({
        edge,
        text: wrap(edge.label, SMALL, 90),
      }));
      if (across) {
        if (box.loops.filter((l) => l.edge.label).length > 1) return Infinity;
        const crowded = box.holds.length ? 2 : 1;
        for (const l of box.loops)
          box.w = Math.max(
            box.w,
            crowded * l.text.width + (crowded - 1) * ports * PIN + 12,
          );
      }
    }
    const crossKey = across ? "h" : "w";
    const mainKey = across ? "w" : "h";
    const widest = Math.max(0, ...boxes.map((b) => b[crossKey]));
    for (const row of rows) {
      const own = row.items.filter((x) => x.node);
      const main = Math.max(0, ...own.map((b) => b[mainKey]));
      for (const box of own) {
        box[mainKey] = main;
        if (uniform) box[crossKey] = widest;
        box.half = box[crossKey] / 2;
        box.before = box.half;
        const loopSize = (l) =>
          20 + (l.edge.label ? 8 + (across ? l.text.height : l.text.width) : 0);
        box.after = box.half + Math.max(0, ...box.loops.map(loopSize));
      }
      row.size = main;
      row.items.forEach((item, i) => {
        if (item.node) return;
        item.before = item.after = 1;
        if (!item.labelled) return;
        item.text = wrap(item.edge.label, SMALL, across ? 110 : 96);
        const size = across ? item.text.height : item.text.width;
        item.side = 0;
        if (inner && !across && item.edge.back) {
          item.side = i * 2 >= row.items.length - 1 ? -1 : 1;
          item.before = item.side < 0 ? size + 8 : 2;
          item.after = item.side > 0 ? size + 8 : 2;
        } else item.before = item.after = size / 2 + 2;
        row.size = Math.max(
          row.size,
          across ? item.text.width + 8 : item.text.height + 4,
        );
      });
    }
    return penalty;
  }

  function isLong(chain, rows) {
    return chain.slots.some((slot) => rows[slot.row].nodes);
  }

  function alignSpines(rows, chains) {
    const members = new Map();
    for (const item of rows.flatMap((row) => row.items))
      members.set(item.v, [...(members.get(item.v) || []), item]);
    const merge = (a, b) => {
      if (a.v === b.v) return;
      const [keep, drop] = [members.get(a.v), members.get(b.v)];
      if (keep.some((x) => drop.some((y) => x.row === y.row))) return;
      const from = b.v;
      for (const item of drop) {
        item.v = a.v;
        keep.push(item);
      }
      members.delete(from);
    };
    const direct = chains.filter((c) => !c.edge.back && !isLong(c, rows));
    const isMiddle = (chain, near, far) => {
      const peers = direct.filter((c) => c[near] === chain[near]);
      peers.sort((a, b) => a[far].at - b[far].at);
      return peers.length % 2 === 1 && peers[(peers.length - 1) / 2] === chain;
    };
    for (const chain of direct) {
      const { from, to, slots } = chain;
      if (slots.length) merge(to, slots[0]);
      if (isMiddle(chain, "from", "to") && isMiddle(chain, "to", "from"))
        merge(from, to);
    }
  }

  function solveCross({ rows, chains, boxes }, limit, straight) {
    const newVar = () => ({
      pulls: [],
      x: 0,
      before: 0,
      after: 0,
      left: [],
      right: [],
    });
    for (const box of boxes) box.v = newVar();
    for (const { slots } of chains) {
      let shared = null;
      for (const slot of slots)
        slot.v = shared = (straight && shared) || newVar();
    }
    if (straight === "spine") alignSpines(rows, chains);
    const vars = [
      ...new Set(rows.flatMap((row) => row.items.map((item) => item.v))),
    ];
    const rules = [];
    for (const row of rows) {
      row.items.forEach((b, i) => {
        b.v.before = Math.max(b.v.before, b.before);
        b.v.after = Math.max(b.v.after, b.after);
        if (!i) return;
        const a = row.items[i - 1];
        const space = a.node && b.node ? 24 : a.node || b.node ? 17 : 11;
        const rule = { a: a.v, b: b.v, gap: a.after + space + b.before };
        rules.push(rule);
        rule.a.right.push(rule);
        rule.b.left.push(rule);
      });
    }
    const sorted = [];
    const waiting = new Map(vars.map((v) => [v, v.left.length]));
    const free = vars.filter((v) => !waiting.get(v));
    while (free.length) {
      const v = free.shift();
      sorted.push(v);
      for (const rule of v.right) {
        waiting.set(rule.b, waiting.get(rule.b) - 1);
        if (!waiting.get(rule.b)) free.push(rule.b);
      }
    }
    if (sorted.length < vars.length) return false;
    const settle = () => {
      for (const v of sorted)
        v.x = Math.max(
          v.x,
          v.before,
          ...v.left.map((rule) => rule.a.x + rule.gap),
        );
    };
    settle();
    const needed = Math.max(0, ...vars.map((v) => v.x + v.after));
    if (needed > limit) return false;
    const room = Math.min(limit, needed * 2 + 400);

    const pull = (a, b, weight, offset = 0) => {
      if (a.v !== b.v) a.v.pulls.push({ to: b.v, weight, offset });
    };
    for (const chain of chains) {
      const { edge, from, to, path, slots } = chain;
      const long = isLong(chain, rows);
      path.forEach((b, i) => {
        if (!i) return;
        const a = path[i - 1];
        pull(a, b, a.node ? (long ? 0.15 : 1) : b.node ? 2 : 4);
        pull(
          b,
          a,
          b.node ? (long ? 0.15 : 1) : a.node ? (b.labelled ? 0.1 : 1) : 4,
        );
      });
      if (!edge.back) continue;
      for (const [slot, box] of [
        [slots[0], to],
        [slots[slots.length - 1], from],
      ]) {
        const right = slot.at > box.at;
        pull(slot, box, 0.5, right ? box.after + 18 : -box.before - 18);
      }
    }
    for (const v of vars) v.x += (room - needed) / 2;
    let moved = 1;
    for (let step = 0; step < 220 && moved > 0.02; step++) {
      for (const v of vars) v.last = v.x;
      for (const v of step % 2 ? [...vars].reverse() : vars) {
        const weight = sum(v.pulls, (p) => p.weight);
        if (weight)
          v.x +=
            0.7 *
            (sum(v.pulls, (p) => p.weight * (p.to.x + p.offset)) / weight -
              v.x);
      }
      for (let i = 0; i < 4; i++) {
        for (const { a, b, gap } of rules) {
          const push = (a.x + gap - b.x) / 2;
          if (push <= 0) continue;
          a.x -= push;
          b.x += push;
        }
        for (const v of vars)
          v.x = Math.min(room - v.after, Math.max(v.before, v.x));
      }
      moved = Math.max(...vars.map((v) => Math.abs(v.x - v.last)));
    }
    for (const v of vars) v.x = Math.round(v.x);
    settle();
    for (const v of [...sorted].reverse())
      v.x = Math.min(
        v.x,
        limit - v.after,
        ...v.right.map((rule) => rule.b.x - rule.gap),
      );
    const items = rows.flatMap((row) => row.items);
    for (const item of items) item.x = item.v.x;
    if (!straight) {
      for (const { slots } of chains) {
        slots.forEach((slot, i) => {
          if (!i) return;
          const { items: peers } = rows[slot.row];
          const [a, b] = [peers[slot.at - 1], peers[slot.at + 1]];
          const low = a
            ? a.x + a.after + (a.node ? 17 : 11) + slot.before
            : slot.before;
          const high = b
            ? b.x - b.before - (b.node ? 17 : 11) - slot.after
            : limit - slot.after;
          slot.x = Math.max(low, Math.min(high, slots[i - 1].x));
        });
      }
    }
    const start = Math.min(...items.map((x) => x.x - x.before));
    const end = Math.max(...items.map((x) => x.x + x.after));
    const shift =
      limit === Infinity ? -start : Math.round((limit - start - end) / 2);
    for (const item of items) item.u = item.x + shift;
    return { extent: end - start };
  }

  function routeGaps({ rows, chains, boxes }) {
    const gaps = Array.from({ length: rows.length + 1 }, () => []);
    const tops = new Map(boxes.map((b) => [b, []]));
    const bottoms = new Map(boxes.map((b) => [b, []]));
    for (const chain of chains) {
      const { edge, from, to, path, slots } = chain;
      chain.steps = path.slice(1).map((b, i) => {
        const a = path[i];
        const step = { up: [{ item: a, u: a.u }], down: [{ item: b, u: b.u }] };
        gaps[b.row].push(step);
        if (a.node) bottoms.get(a).push({ step, pin: step.up[0], want: b.u });
        if (b.node) tops.get(b).push({ step, pin: step.down[0], want: a.u });
        return step;
      });
      if (!edge.back) continue;
      const beside = (slot, box) =>
        rows[slot.row].items
          .slice(Math.min(slot.at, box.at) + 1, Math.max(slot.at, box.at))
          .every((x) => x.lands === box || x.leaves === box);
      const target = slots[0];
      const source = slots[slots.length - 1];
      chain.leave = chain.land = null;
      if (!beside(source, from)) {
        const pin = { item: from, u: from.u };
        const step = {
          up: [pin, { item: source, u: source.u }],
          down: [],
          turn: true,
        };
        gaps[source.row + 1].push(step);
        bottoms.get(from).push({ step, pin, want: source.u });
        chain.leave = step;
      }
      if (!beside(target, to)) {
        const pin = { item: to, u: to.u };
        const step = {
          up: [],
          down: [pin, { item: target, u: target.u }],
          turn: true,
        };
        gaps[target.row].push(step);
        tops.get(to).push({ step, pin, want: target.u });
        chain.land = step;
      }
    }

    const nets = new Map();
    const join = (steps) => {
      const net = { steps };
      for (const step of steps) nets.set(step, net);
    };
    const spread = (box, groups) => {
      groups.sort((a, b) => a.want - b.want);
      const space = Math.min(
        PIN,
        (2 * box.half - 20) / Math.max(1, groups.length - 1),
      );
      groups.forEach((group, i) => {
        for (const pin of group.pins) {
          pin.u = box.u + (i - (groups.length - 1) / 2) * space;
          pin.only = groups.length === 1 && group.pins.length === 1;
        }
      });
    };
    const mean = (ends) => sum(ends, (e) => e.want) / ends.length;
    const group = (ends) => ({
      pins: ends.map((e) => e.pin),
      want: mean(ends),
    });
    for (const [box, ends] of bottoms) {
      const out = ends.filter((e) => !e.step.turn);
      const turns = ends.filter((e) => e.step.turn);
      if (out.length > 1) join(out.map((e) => e.step));
      spread(box, [
        ...(out.length ? [group(out)] : []),
        ...turns.map((e) => group([e])),
      ]);
    }
    for (const [box, ends] of tops) {
      const into = ends.filter((e) => !e.step.turn);
      const turns = ends.filter((e) => e.step.turn);
      const merge = into.length > 1 && into.every((e) => !nets.has(e.step));
      if (merge) join(into.map((e) => e.step));
      const groups = merge ? [group(into)] : into.map((e) => group([e]));
      spread(box, [...groups, ...turns.map((e) => group([e]))]);
    }
    let crossings = 0;
    let jogs = 0;
    const routed = gaps.map((steps) => {
      const straight = [];
      const bent = [];
      for (const step of steps) if (!nets.has(step)) join([step]);
      for (const net of new Set(steps.map((s) => nets.get(s)))) {
        for (const step of net.steps) {
          if (step.turn) continue;
          const [a, b] = [step.up[0], step.down[0]];
          const slide = (pin, u) => {
            if (
              pin.only &&
              Math.abs(u - pin.item.u) <= Math.min(12, pin.item.half - 12)
            )
              pin.u = u;
          };
          if (Math.abs(a.u - b.u) <= 12) {
            slide(b, a.u);
            if (a.u !== b.u) slide(a, b.u);
          }
        }
        net.up = [...new Set(net.steps.flatMap((s) => s.up.map((p) => p.u)))];
        net.down = [
          ...new Set(net.steps.flatMap((s) => s.down.map((p) => p.u))),
        ];
        net.min = Math.min(...net.up, ...net.down);
        net.max = Math.max(...net.up, ...net.down);
        (net.min === net.max ? straight : bent).push(net);
      }
      const inside = (u, net) => u > net.min && u < net.max;
      const cost = (a, b) => {
        let value = 0;
        for (const u of a.down) if (inside(u, b)) value++;
        for (const u of b.up) if (inside(u, a)) value++;
        for (const u of a.down)
          for (const w of b.up) if (Math.abs(u - w) < 8) value += 20;
        return value;
      };
      const order = [];
      for (const net of bent.sort((a, b) => a.min - b.min)) {
        let bestAt = 0;
        let bestCost = Infinity;
        for (let i = 0; i <= order.length; i++) {
          const value =
            sum(order.slice(0, i), (x) => cost(x, net)) +
            sum(order.slice(i), (x) => cost(net, x));
          if (value < bestCost) {
            bestCost = value;
            bestAt = i;
          }
        }
        crossings += bestCost;
        if (
          net.steps.every((s) =>
            [...s.up, ...s.down].every((pin) => !pin.item.node),
          )
        )
          jogs++;
        order.splice(bestAt, 0, net);
      }
      let levels = 0;
      order.forEach((net, i) => {
        net.level = 0;
        for (const other of order.slice(0, i))
          if (other.min < net.max + 10 && net.min < other.max + 10)
            net.level = Math.max(net.level, other.level + 1);
        levels = Math.max(levels, net.level + 1);
        for (const s of straight) crossings += inside(s.min, net) ? 1 : 0;
      });
      return { nets: order, levels };
    });
    return { gaps: routed, nets, crossings, jogs };
  }

  function placeMain(rows, gaps, across, extra) {
    let v = across ? EDGE_PAD : TOP_PAD;
    rows.concat(null).forEach((row, i) => {
      const { nets, levels } = gaps[i];
      const above = rows[i - 1];
      let lead = above?.nodes ? 14 : 8;
      let tail = row?.nodes ? 22 : 8;
      if (!above) lead = 4;
      if (!row) tail = 4;
      let size = levels ? lead + (levels - 1) * TRACK + tail : 0;
      if (above && row) {
        const least =
          above.nodes && row.nodes
            ? 36
            : row.nodes
              ? 24
              : above.nodes
                ? 14
                : 12;
        size = Math.max(size, least) + extra;
        lead += (size - lead - tail - Math.max(0, levels - 1) * TRACK) / 2;
      }
      for (const net of nets) net.v = v + lead + net.level * TRACK;
      v += size;
      if (!row) return;
      row.start = v;
      row.middle = v + row.size / 2;
      v += row.size;
    });
    return v + EDGE_PAD;
  }

  function tracePaths({ rows, chains, boxes }, nets, across) {
    const routes = [];
    const arrive = 1.5;
    for (const box of boxes) {
      const sides = { [-1]: [], 1: [] };
      for (const slot of box.holds) {
        const chain = chains.find((c) => c.slots.includes(slot));
        const leaves = slot.leaves === box;
        if (leaves ? chain.leave : chain.land) continue;
        sides[slot.at > box.at ? 1 : -1].push({ slot, chain, leaves });
      }
      for (const side of [-1, 1]) {
        const far = (x) => Math.abs(x.slot.u - box.u);
        const leaves = sides[side]
          .filter((x) => x.leaves)
          .sort((a, b) => far(a) - far(b));
        const lands = sides[side]
          .filter((x) => !x.leaves)
          .sort((a, b) => far(b) - far(a));
        const loops = side > 0 ? box.loops : [];
        const count = leaves.length + lands.length + 2 * loops.length;
        let v = rows[box.row].middle - ((count - 1) * PIN) / 2;
        const edge = box.u + side * box.half;
        for (const { chain, slot } of leaves) {
          chain.start = [
            [edge, v],
            [slot.u, v],
          ];
          v += PIN;
        }
        for (const { chain, slot } of lands) {
          chain.end = [
            [slot.u, v],
            [edge + side * arrive, v],
          ];
          v += PIN;
        }
        for (const loop of loops) {
          const out = edge + 18;
          routes.push({
            edge: loop.edge,
            parts: [
              [
                [edge, v + PIN],
                [out, v + PIN],
                [out, v],
                [edge + arrive, v],
              ],
            ],
            text: loop.text,
            at: [out + 8, across && box.holds.length ? v : v + PIN / 2],
            side: 1,
            anchor: across && !box.holds.length ? "middle" : "start",
          });
          v += 2 * PIN;
        }
      }
    }
    for (const chain of chains) {
      const { edge, from, to, path, steps, slots } = chain;
      const bend = (step) => {
        const [a, b] = [...step.up, ...step.down];
        const v = nets.get(step).v;
        return a.u === b.u
          ? [[a.u, null]]
          : [
              [a.u, v],
              [b.u, v],
            ];
      };
      const label = slots.find((s) => s.labelled);
      const cut = label && !label.side ? rows[label.row] : null;
      const parts = [[]];
      const push = (...points) => parts[parts.length - 1].push(...points);
      const cutAt = (b) => {
        if (b !== label || !cut) return;
        const half = (across ? label.text.width : label.text.height) / 2 + 3;
        const ends = [cut.middle - half, cut.middle + half];
        if (edge.back) ends.reverse();
        push([b.u, ends[0]]);
        parts.push([[b.u, ends[1]]]);
      };
      const turns = (step, reverse) => {
        const points = bend(step).filter((p) => p[1] !== null);
        push(...(reverse ? points.reverse() : points));
      };
      if (edge.back) {
        if (chain.leave) {
          push([
            chain.leave.up[0].u,
            rows[from.row].start + rows[from.row].size,
          ]);
          turns(chain.leave);
        } else push(...chain.start);
        for (let i = path.length - 1; i >= 0; i--) {
          cutAt(path[i]);
          if (i) turns(steps[i - 1], true);
        }
        if (chain.land) {
          turns(chain.land, true);
          push([chain.land.down[0].u, rows[to.row].start - arrive]);
        } else push(...chain.end);
      } else {
        push([steps[0].up[0].u, rows[from.row].start + rows[from.row].size]);
        steps.forEach((step, i) => {
          turns(step);
          cutAt(path[i + 1]);
        });
        push([steps[steps.length - 1].down[0].u, rows[to.row].start - arrive]);
      }
      const route = { edge, parts };
      if (label) {
        route.text = label.text;
        route.side = label.side;
        route.anchor = ["end", "middle", "start"][label.side + 1];
        route.at = [label.u + label.side * 8, rows[label.row].middle];
      }
      routes.push(route);
    }
    return routes;
  }

  function attempt(layout, preset, ceiling = Infinity) {
    const { across, straight, room = W } = preset;
    const penalty = sizeItems(layout, preset);
    if (penalty === Infinity) return null;
    if (!across && penalty + sum(layout.rows, (row) => row.size + 12) > ceiling)
      return null;
    const sizes = layout.rows.map((row) => [
      row.size,
      ...row.items.map((x) => [x.before, x.after]),
    ]);
    const key = JSON.stringify([across, straight, room, sizes]);
    if (layout.tried.has(key)) return null;
    layout.tried.add(key);
    const solved = solveCross(
      layout,
      across ? Infinity : room - 2 * EDGE_PAD,
      straight,
    );
    if (!solved) return null;
    const { gaps, nets, crossings, jogs } = routeGaps(layout);
    let length = placeMain(layout.rows, gaps, across, 0);
    if (across && length > W) return null;
    if (across) {
      const extra = Math.min(
        24,
        (W - length) / Math.max(1, layout.rows.length - 1),
      );
      if (extra > 1) length = placeMain(layout.rows, gaps, true, extra);
    }
    const routes = tracePaths(layout, nets, across);
    const height = across ? solved.extent + TOP_PAD + EDGE_PAD : length;
    const bends = sum(gaps, (gap) => gap.nets.length);
    const inset = across ? (W - length) / 2 : EDGE_PAD;
    const point = across
      ? ([u, v]) => [v + inset, u + TOP_PAD]
      : ([u, v]) => [u + inset, v];
    return {
      cost: height + 24 * crossings + 24 * jogs + 4 * bends + penalty,
      height: Math.ceil(height),
      width: room,
      across,
      boxes: layout.boxes.map((box) => {
        const [x, y] = point([box.u, layout.rows[box.row].middle]);
        const { node, title, sub, w, h } = box;
        return { node, title, sub, w, h, x: x - w / 2, y: y - h / 2 };
      }),
      routes: routes.map((r) => ({
        ...r,
        parts: r.parts.map((part) => part.map(point)),
        at: r.at && point(r.at),
      })),
    };
  }

  function chooseLayout(graph) {
    const natural = buildRows(graph, Infinity);
    const most = Math.max(
      1,
      ...natural.rows.map((r) => sum(r.items, (x) => (x.node ? 1 : 0))),
    );
    let best = null;
    const consider = (layout, presets) => {
      for (const preset of presets) {
        const result = attempt(layout, preset, best?.cost);
        if (!result) continue;
        if (!best || result.cost < best.cost) best = result;
        if (preset.straight) return;
      }
    };
    const widths = [150, 116, 88, 64];
    for (const textMax of widths)
      consider(natural, [
        { across: true, textMax, uniform: true, straight: "spine" },
        { across: true, textMax, uniform: true, straight: "lanes" },
        { across: true, textMax, uniform: true, straight: null },
      ]);
    const caps = [most, 4, 3, 2, 1].filter((cap, i) => !i || cap < most);
    for (const cap of caps) {
      const layout = cap === most ? natural : buildRows(graph, cap);
      const presets = [];
      for (const textMax of [180, ...widths])
        for (const straight of ["spine", "lanes", null])
          for (const uniform of [true, false])
            for (const inner of [false, true])
              presets.push({
                across: false,
                textMax,
                uniform,
                inner,
                straight,
              });
      consider(layout, presets);
    }
    for (let room = W * 1.25; !best && room <= W * 2; room *= 1.25)
      best = attempt(buildRows(graph, 1), {
        textMax: 116,
        uniform: true,
        inner: true,
        room,
      });
    if (!best)
      throw new RangeError(
        "flow: diagram is too dense. Split it into smaller paths.",
      );
    return best;
  }

  function element(name, attributes = {}, style = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes))
      el.setAttribute(key, value);
    Object.assign(el.style, style);
    return el;
  }

  function textBlock(lines, x, y, style, color, anchor = "middle") {
    const el = element(
      "text",
      { "text-anchor": anchor },
      { font: style.font, fill: color },
    );
    lines.forEach((line, i) => {
      const span = element("tspan", {
        x,
        y: y + style.line * (i + 0.5),
        dy: "0.35em",
      });
      span.textContent = line;
      el.append(span);
    });
    return el;
  }

  function roundedPath(points) {
    const clean = points.filter(
      (p, i) => !i || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1],
    );
    const span = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let d = `M${clean[0]}`;
    for (let i = 1; i < clean.length - 1; i++) {
      const [a, b, c] = [clean[i - 1], clean[i], clean[i + 1]];
      const r = Math.min(8, span(a, b) / 2, span(b, c) / 2);
      const toward = (p) =>
        [0, 1].map((k) => b[k] + ((p[k] - b[k]) * r) / span(b, p));
      d += `L${toward(a)}Q${b} ${toward(c)}`;
    }
    return d + `L${clean[clean.length - 1]}`;
  }

  function drawRoute({ edge, parts, text, at, side, anchor }, across) {
    const active = highlighted.has(edge);
    const color = active ? "var(--c1)" : "var(--dim)";
    const group = element("g", {
      "data-edge": active ? "active" : "idle",
    });
    const last = parts[parts.length - 1];
    const tip = last[last.length - 1];
    const prev = last[last.length - 2];
    const length = Math.hypot(tip[0] - prev[0], tip[1] - prev[1]) || 1;
    const [dx, dy] = [(tip[0] - prev[0]) / length, (tip[1] - prev[1]) / length];
    const size = active ? 10 : 8;
    const back = [tip[0] - dx * size, tip[1] - dy * size];
    const wing = size * 0.48;
    const shaft = [...last.slice(0, -1), back];
    for (const part of [...parts.slice(0, -1), shaft])
      group.append(
        element(
          "path",
          { d: roundedPath(part) },
          {
            fill: "none",
            stroke: color,
            strokeWidth: active ? "2.75" : "1.25",
          },
        ),
      );
    const corners = [
      tip,
      [back[0] - dy * wing, back[1] + dx * wing],
      [back[0] + dy * wing, back[1] - dx * wing],
    ];
    group.append(
      element("path", { d: `M${corners.join("L")}Z` }, { fill: color }),
    );
    if (text && text.lines.length) {
      const y = across && side ? at[1] : at[1] - text.height / 2;
      const ink = active ? "var(--ink)" : "var(--dim)";
      group.append(textBlock(text.lines, at[0], y, SMALL, ink, anchor));
    }
    return group;
  }

  function drawBox({ node, title, sub, x, y, w, h }, numbered) {
    const steps = visits.get(node) || [];
    const active = steps.length > 0;
    const group = element("g", { "data-node": active ? "active" : "idle" });
    const rect = element(
      "rect",
      { x, y, width: w, height: h, rx: 10 },
      {
        fill: "var(--soft)",
        stroke: active ? "var(--c1)" : "var(--line)",
        strokeWidth: active ? "2.5" : "1.25",
      },
    );
    const space = sub.lines.length ? 3 : 0;
    const top = y + (h - title.height - sub.height - space) / 2;
    group.append(
      rect,
      textBlock(title.lines, x + w / 2, top, LABEL, "var(--ink)"),
    );
    if (sub.lines.length)
      group.append(
        textBlock(
          sub.lines,
          x + w / 2,
          top + title.height + space,
          SMALL,
          "var(--dim)",
        ),
      );
    if (active && numbered) {
      const shown =
        steps.slice(0, 3).join(", ") + (steps.length > 3 ? "…" : "");
      const badge = Math.max(18, measure(shown, SMALL) + 10);
      group.append(
        element(
          "rect",
          { x: x - 5, y: y - 9, width: badge, height: 18, rx: 9 },
          { fill: "var(--c1)" },
        ),
        textBlock([shown], x - 5 + badge / 2, y - 7.5, SMALL, "var(--paper)"),
      );
    }
    return group;
  }

  if (!Array.isArray(options.nodes))
    throw new Error("flow: nodes must be an array");
  if (
    !options.nodes.length &&
    !options.edges?.length &&
    !options.active?.length
  ) {
    const svg = element("svg", {
      width: W,
      height: 32,
      viewBox: `0 0 ${W} 32`,
      role: "img",
    });
    const text = element("text", {
      x: W / 2,
      y: 20,
      "text-anchor": "middle",
      fill: "var(--dim)",
    });
    text.textContent = options.emptyLabel || "No nodes";
    svg.append(text);
    return svg;
  }
  if (options.nodes.length > 24 || options.edges?.length > 40)
    throw new RangeError(
      "flow: split into smaller diagrams (up to 24 nodes and 40 edges)",
    );
  const key = JSON.stringify([W, options.nodes, options.edges]);
  if (lastFlow?.key !== key) {
    const graph = readGraph();
    lastFlow = { key, graph, layout: chooseLayout(graph) };
  }
  const { graph, layout } = lastFlow;
  const visits = new Map(),
    highlighted = new Set();
  const trace = [];
  for (const step of options.active || []) {
    const [id, label] = Array.isArray(step) ? step : [step];
    const node = graph.find(id, "active");
    const previous = trace.at(-1);
    if (previous) {
      const links = graph.edges.filter(
        (e) =>
          e.from === previous &&
          e.to === node &&
          (label === undefined || e.label === label),
      );
      if (!links.length)
        throw new Error(
          `flow: missing edge from ${previous.label} to ${node.label}`,
        );
      if (links.length !== 1)
        throw new Error(
          "flow: ambiguous step. Use [destinationId, edgeLabel] in active.",
        );
      highlighted.add(links[0]);
    }
    trace.push(node);
    if (!visits.has(node)) visits.set(node, []);
    visits.get(node).push(trace.length);
  }
  const svg = element(
    "svg",
    {
      role: "img",
      "aria-label": options.aria || "Flow diagram",
      width: W,
      height: Math.ceil((layout.height * W) / layout.width),
      viewBox: `0 0 ${layout.width} ${layout.height}`,
    },
    { display: "block", maxWidth: "100%", height: "auto" },
  );
  const summary = element("desc");
  const steps = graph.edges.map(
    (e) => `${e.from.label} to ${e.to.label}${e.label ? ` (${e.label})` : ""}`,
  );
  const path = trace.map((node) => node.label).join(", then ");
  summary.textContent = [steps.join("; "), path && `Highlighted path: ${path}`]
    .filter(Boolean)
    .join(". ");
  svg.append(summary);
  const ordered = [...layout.routes].sort(
    (a, b) => highlighted.has(a.edge) - highlighted.has(b.edge),
  );
  for (const route of ordered) svg.append(drawRoute(route, layout.across));
  for (const box of layout.boxes) svg.append(drawBox(box, trace.length > 1));
  return svg;
}
