// Fast, dependency-free implementation of makefun-diff/1.

function linesOf(s) {
  const starts = [];
  const ends = [];
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) === 10) {
      starts.push(start);
      ends.push(i + 1);
      start = i + 1;
    }
  }
  if (start < s.length) {
    starts.push(start);
    ends.push(s.length);
  }
  return { starts, ends };
}

function internLines(oldText, newerText, a, b) {
  const al = linesOf(oldText), bl = linesOf(newerText);
  const ids = new Int32Array(al.starts.length + bl.starts.length);
  const table = new Map();
  let nextId = 1;
  for (let i = 0; i < al.starts.length; i++) {
    const line = oldText.slice(al.starts[i], al.ends[i]);
    let id = table.get(line);
    if (id === undefined) { id = nextId++; table.set(line, id); }
    ids[i] = id;
  }
  for (let i = 0; i < bl.starts.length; i++) {
    const line = newerText.slice(bl.starts[i], bl.ends[i]);
    let id = table.get(line);
    if (id === undefined) { id = nextId++; table.set(line, id); }
    ids[al.starts.length + i] = id;
  }
  return { a: ids.subarray(0, al.starts.length), b: ids.subarray(al.starts.length), al, bl };
}

function myers(a, b, a0, a1, b0, b1) {
  const n = a1 - a0, m = b1 - b0;
  if (!n) return m ? [[1, m]] : [];
  if (!m) return [[-1, n]];
  const max = n + m;
  const size = max * 2 + 3;
  const off = max + 1;
  const v = new Int32Array(size);
  v.fill(-1);
  let x = 0, y = 0;
  while (x < n && y < m && a[a0 + x] === b[b0 + y]) { x++; y++; }
  v[off] = x;
  const initialX = x;
  if (x === n && y === m) return n ? [[0, n]] : [];
  let choices = new Uint32Array(1024);
  let found = -1;
  for (let d = 1; d <= max; d++) {
    const rowStart = d * (d + 1) / 2;
    const rowEnd = rowStart + d + 1;
    if (rowEnd > choices.length * 32) {
      let size = choices.length;
      while (rowEnd > size * 32) size *= 2;
      const grown = new Uint32Array(size);
      grown.set(choices);
      choices = grown;
    }
    for (let k = -d; k <= d; k += 2) {
      const ri = off + k - 1, ai = off + k + 1;
      const rx = v[ri], ax = v[ai];
      const canDel = k > -d && rx >= 0 && rx + 1 <= n;
      const ay = ax - (k + 1);
      const canIns = k < d && ax >= 0 && ay < m;
      if (!canDel && !canIns) { v[off + k] = -1; continue; }
      let xx;
      const deletion = canDel && (!canIns || rx + 1 >= ax);
      if (deletion) xx = rx + 1;
      else xx = ax;
      const bit = rowStart + ((k + d) >> 1);
      if (deletion) choices[bit >>> 5] |= 1 << (bit & 31);
      let yy = xx - k;
      while (xx < n && yy < m && a[a0 + xx] === b[b0 + yy]) { xx++; yy++; }
      v[off + k] = xx;
      if (xx === n && yy === m) { found = d; break; }
    }
    if (found >= 0) break;
  }
  if (found < 0) throw new Error('diff search failed');
  // Recover the winning diagonal at each depth from one predecessor bit per cell.
  const path = new Int32Array(found + 1);
  let k = n - m;
  for (let d = found; d > 0; d--) {
    path[d] = k;
    const bit = d * (d + 1) / 2 + ((k + d) >> 1);
    const deletion = (choices[bit >>> 5] & (1 << (bit & 31))) !== 0;
    k += deletion ? -1 : 1;
  }
  path[0] = 0;
  // Replay the selected path to recover its snakes and operation runs.
  const out = [];
  function add(op, count) {
    if (!count) return;
    const last = out[out.length - 1];
    if (last && last[0] === op) last[1] += count;
    else out.push([op, count]);
  }
  let replayX = initialX, replayY = initialX;
  add(0, replayX);
  for (let d = 1; d <= found; d++) {
    const k = path[d];
    const bit = d * (d + 1) / 2 + ((k + d) >> 1);
    const deletion = (choices[bit >>> 5] & (1 << (bit & 31))) !== 0;
    if (deletion) { replayX++; add(-1, 1); }
    else { replayY++; add(1, 1); }
    const sx = replayX;
    while (replayX < n && replayY < m && a[a0 + replayX] === b[b0 + replayY]) { replayX++; replayY++; }
    add(0, replayX - sx);
  }
  return out;
}

function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string')
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  const aText = input.old, bText = input.new;
  const { a, b, al, bl } = internLines(aText, bText);
  const n = a.length, m = b.length;
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - suffix - 1] === b[m - suffix - 1]) suffix++;
  const runs = [];
  if (prefix) runs.push([0, prefix]);
  const middle = myers(a, b, prefix, n - suffix, prefix, m - suffix);
  for (const r of middle) {
    const last = runs[runs.length - 1];
    if (last && last[0] === r[0]) last[1] += r[1]; else runs.push(r.slice());
  }
  if (suffix) {
    const last = runs[runs.length - 1];
    if (last && last[0] === 0) last[1] += suffix; else runs.push([0, suffix]);
  }
  let o = 0, p = 0, deleted = 0, inserted = 0;
  const changes = [];
  for (const [kind, count] of runs) {
    if (kind === 0) { o += count; p += count; continue; }
    let c = changes[changes.length - 1];
    if (!c || c.o + c.d !== o || c.p + c.i !== p) changes.push(c = { o, p, d: 0, i: 0 });
    if (kind < 0) { c.d += count; o += count; deleted += count; }
    else { c.i += count; p += count; inserted += count; }
  }
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1], prev = h && h[h.length - 1];
    if (prev && c.o - (prev.o + prev.d) <= 6) h.push(c);
    else hunks.push([c]);
  }
  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  function write(op, text, lines, index) {
    const s = lines.starts[index], e = lines.ends[index];
    out.push(op, text.slice(s, e));
    if (e === text.length && (e === s || text.charCodeAt(e - 1) !== 10)) out.push('\n%\n');
  }
  for (const h of hunks) {
    const first = h[0], last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - 3);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(3, n - (last.o + last.d));
    const oldEnd = last.o + last.d + after;
    const newEnd = last.p + last.i + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) write('=', aText, al, at);
      for (let i = 0; i < c.d; i++) write('-', aText, al, c.o + i);
      for (let i = 0; i < c.i; i++) write('+', bText, bl, c.p + i);
      at = c.o + c.d;
    }
    for (; at < oldEnd; at++) write('=', aText, al, at);
  }
  return out.join('');
}

export { run };
