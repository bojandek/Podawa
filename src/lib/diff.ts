export interface Piece { t: string; kind: "same" | "gone" | "new" }

/** Word by word, so a changed comma does not mark the whole paragraph. */
export function diff(before: string, after: string): Piece[] {
  const cut = (s: string) => s.match(/\n|[^\S\n]+|[^\s]+/g) ?? [];
  const a = cut(before), b = cut(after);
  let head = 0, tail = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const x = a.slice(head, a.length - tail), y = b.slice(head, b.length - tail), w = y.length + 1;
  // Longest common run of words, counted from the end.
  const len = new Uint16Array((x.length + 1) * w);
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) len[i * w + j] = x[i] === y[j] ? len[(i + 1) * w + j + 1]! + 1 : Math.max(len[(i + 1) * w + j]!, len[i * w + j + 1]!);
  const out: Piece[] = [];
  const add = (t: string, kind: Piece["kind"]) => { const last = out.at(-1); if (last?.kind === kind) last.t += t; else if (t) out.push({ t, kind }); };
  add(a.slice(0, head).join(""), "same");
  for (let i = 0, j = 0; i < x.length || j < y.length; ) {
    if (i < x.length && j < y.length && x[i] === y[j]) { add(x[i]!, "same"); i++; j++; }
    else if (j >= y.length || (i < x.length && len[(i + 1) * w + j]! >= len[i * w + j + 1]!)) add(x[i++]!, "gone");
    else add(y[j++]!, "new");
  }
  add(tail ? a.slice(-tail).join("") : "", "same");
  return out;
}
