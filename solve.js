// Fast exact drop-in for makefun-diff 1.0.0.
//
// Written from the specification in the kit's RULES.txt and the header of the
// reference implementation: lines are cut after every "\n"; the common prefix
// of lines is kept, then the common suffix of what is left; between them
// Myers's greedy search from the first lines, keeping on each diagonal the
// path reaching furthest into the old text, deletion winning a tie, never
// moving past either text's end, pruning no edge diagonal, following every run
// of equal lines as far as it goes; the first path to reach both ends is the
// script. The patch is then built exactly as specified (3 kept lines of
// context, runs at most 6 kept lines apart sharing a hunk, "%" after a line
// with no trailing newline).
//
// Speed comes from representation, not from a different algorithm: lines are
// interned to small integer ids (a hash plus an exact character-by-character
// verification, so equality is exact, never probabilistic), the search runs
// over Int32Arrays with one snapshot of the furthest-x vector per edit depth
// (no per-step heap objects), and the patch only materialises the lines it
// actually prints. The search itself is the same greedy Myers search, so the
// script it finds is the reference's script.

const KEEP = 0;
const DEL = 1;
const INS = 2;

/** Line starts of `text`: out[i] is where line i starts, out[n] is text.length. */
function lineStarts(text) {
  const len = text.length;
  let nl = 0;
  let p = text.indexOf('\n');
  while (p !== -1) {
    nl++;
    p = text.indexOf('\n', p + 1);
  }
  let n = nl;
  if (len > 0 && text.charCodeAt(len - 1) !== 10) n++;
  const s = new Int32Array(n + 1);
  let w = 0;
  s[w++] = 0;
  p = text.indexOf('\n');
  while (p !== -1) {
    s[w++] = p + 1;
    p = text.indexOf('\n', p + 1);
  }
  s[n] = len;
  return s;
}

/** FNV-1a over the code units of text[a..b): a fast fingerprint, never trusted alone. */
function lineHash(text, a, b) {
  let h = 2166136261;
  for (let i = a; i < b; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}

/**
 * Give every line of both texts a small integer id, equal lines sharing one.
 * A hash groups candidates; candidates are then compared character by
 * character against the original texts, so two lines share an id exactly when
 * they are the same code units.
 */
function intern(textA, sA, textB, sB) {
  const n = sA.length - 1;
  const m = sB.length - 1;
  const idsA = new Int32Array(n);
  const idsB = new Int32Array(m);
  const byHash = new Map();
  // One representative per distinct line, in parallel arrays (no object per
  // line): repT says which text it came from, repS/repE its span in it.
  const repT = [];
  const repS = [];
  const repE = [];
  const internOne = (text, s, ids, which) => {
    for (let i = 0; i < ids.length; i++) {
      const a = s[i];
      const b = s[i + 1];
      const h = lineHash(text, a, b);
      let list = byHash.get(h);
      if (list === undefined) {
        list = [];
        byHash.set(h, list);
      }
      let id = -1;
      for (let j = 0; j < list.length; j++) {
        const e = list[j];
        if (repE[e] - repS[e] !== b - a) continue;
        const et = repT[e] === 0 ? textA : textB;
        const es = repS[e];
        let same = true;
        for (let k = 0; k < b - a; k++) {
          if (text.charCodeAt(a + k) !== et.charCodeAt(es + k)) {
            same = false;
            break;
          }
        }
        if (same) {
          id = e;
          break;
        }
      }
      if (id === -1) {
        id = repT.length;
        repT.push(which);
        repS.push(a);
        repE.push(b);
        list.push(id);
      }
      ids[i] = id;
    }
  };
  internOne(textA, sA, idsA, 0);
  internOne(textB, sB, idsB, 1);
  return { idsA, idsB };
}

/**
 * Backtrack the recorded furthest-x snapshots into the edit script's runs.
 * Vs[d] holds, for diagonal k = -d + 2j, the old-lines-consumed count after
 * the snake, plus one (0 = unreachable). The choice at each step is
 * recomputed from Vs[d-1] with the same rule as the forward search, so the
 * path walked back is the path the search took.
 */
function backtrack(Vs, D, K, X, N, M) {
  const rev = [];
  let d = D;
  let k = K;
  let x = X;
  while (d > 0) {
    const Vp = Vs[d - 1];
    const j = (k + d) >> 1;
    const dp = j > 0 ? Vp[j - 1] : 0;
    const ip = j < d ? Vp[j] : 0;
    const canR = dp > 0 && dp - 1 < N;
    const canA = ip > 0 && ip - 1 - k <= M;
    const del = canR && (!canA || dp - 1 >= ip - 2);
    const xp = del ? dp : ip - 1;
    const snake = x - xp;
    if (snake > 0) rev.push({ kind: KEEP, count: snake });
    rev.push({ kind: del ? DEL : INS, count: 1 });
    if (del) {
      k = k - 1;
      x = xp - 1;
    } else {
      k = k + 1;
      x = xp;
    }
    d--;
  }
  if (x > 0) rev.push({ kind: KEEP, count: x });
  rev.reverse();
  const runs = [];
  for (let i = 0; i < rev.length; i++) {
    const r = rev[i];
    const last = runs.length ? runs[runs.length - 1] : undefined;
    if (last !== undefined && last.kind === r.kind) last.count += r.count;
    else runs.push({ kind: r.kind, count: r.count });
  }
  return runs;
}

/** The edit script's runs for id arrays a (old) and b (new). */
function myersRuns(a, b) {
  const N = a.length;
  const M = b.length;
  if (N === 0 && M === 0) return [];
  const Vs = [];
  let x = 0;
  let y = 0;
  while (x < N && y < M && a[x] === b[y]) {
    x++;
    y++;
  }
  const V0 = new Int32Array(1);
  V0[0] = x + 1;
  Vs.push(V0);
  if (x >= N && y >= M) return backtrack(Vs, 0, 0, x, N, M);
  const maxD = N + M;
  for (let d = 1; d <= maxD; d++) {
    const Vp = Vs[d - 1];
    const Vc = new Int32Array(d + 1);
    let done = false;
    let doneK = 0;
    let doneX = 0;
    for (let k = -d, j = 0; k <= d; k += 2, j++) {
      const dp = j > 0 ? Vp[j - 1] : 0;
      const ip = j < d ? Vp[j] : 0;
      // Furthest into the old text wins; a tie goes to the deletion: the
      // deletion's x is dp, the insertion's is ip - 1, and the deletion is
      // kept unless the insertion's x is strictly greater.
      let xx = -1;
      if (dp > 0 && dp - 1 < N) xx = dp;
      if (ip > 0 && ip - 1 - k <= M) {
        const ix = ip - 1;
        if (ix > xx) xx = ix;
      }
      if (xx < 0) {
        Vc[j] = 0;
        continue;
      }
      let yy = xx - k;
      while (xx < N && yy < M && a[xx] === b[yy]) {
        xx++;
        yy++;
      }
      Vc[j] = xx + 1;
      if (xx >= N && yy >= M) {
        done = true;
        doneK = k;
        doneX = xx;
        break;
      }
    }
    Vs.push(Vc);
    if (done) return backtrack(Vs, d, doneK, doneX, N, M);
  }
  throw new Error('makefun-diff: the search ended without reaching both ends');
}

/** makefun-diff 1.0.0's answer for one case's input { old, new }. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const oldText = input.old;
  const newText = input.new;
  const sA = lineStarts(oldText);
  const sB = lineStarts(newText);
  const n = sA.length - 1;
  const m = sB.length - 1;
  const { idsA, idsB } = intern(oldText, sA, newText, sB);

  let prefix = 0;
  while (prefix < n && prefix < m && idsA[prefix] === idsB[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && idsA[n - 1 - suffix] === idsB[m - 1 - suffix]) suffix++;

  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  const mid = myersRuns(idsA.subarray(prefix, n - suffix), idsB.subarray(prefix, m - suffix));
  for (let i = 0; i < mid.length; i++) runs.push(mid[i]);
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // Change runs: stretches of deletions and insertions between kept lines.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes.length ? changes[changes.length - 1] : undefined;
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DEL) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // Hunks: change runs at most 6 kept lines apart share one.
  const hunks = [];
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    const h = hunks.length ? hunks[hunks.length - 1] : undefined;
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 6) h.push(c);
    else hunks.push([c]);
  }

  const oldEndsNl = n === 0 || oldText.charCodeAt(oldText.length - 1) === 10;
  const newEndsNl = m === 0 || newText.charCodeAt(newText.length - 1) === 10;
  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  const written = (op, line, endsNl) => (endsNl ? op + line : op + line + '\n%\n');
  for (let hi = 0; hi < hunks.length; hi++) {
    const h = hunks[hi];
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - 3);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(3, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (let ci = 0; ci < h.length; ci++) {
      const c = h[ci];
      for (; at < c.o; at++) out.push(written('=', oldText.slice(sA[at], sA[at + 1]), at < n - 1 || oldEndsNl));
      for (let i = 0; i < c.dels; i++) out.push(written('-', oldText.slice(sA[c.o + i], sA[c.o + i + 1]), c.o + i < n - 1 || oldEndsNl));
      for (let i = 0; i < c.ins; i++) out.push(written('+', newText.slice(sB[c.p + i], sB[c.p + i + 1]), c.p + i < m - 1 || newEndsNl));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', oldText.slice(sA[at], sA[at + 1]), at < n - 1 || oldEndsNl));
  }
  return out.join('');
}
