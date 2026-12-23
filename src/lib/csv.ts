/** RFC 4180 parser that also accepts semicolons, which European spreadsheets export. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const first = text.slice(0, text.search(/\r?\n|$/));
  const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export interface ImportRow { url: string; date: Date; text: string; topic: string; impressions: number; reactions: number; comments: number; reposts: number }

const ALIASES: Record<keyof ImportRow, string[]> = {
  url: ["url", "post url", "link"],
  date: ["date", "published", "publish date", "post publish date", "datum"],
  text: ["text", "post", "content", "tekst"],
  topic: ["topic", "tema"],
  impressions: ["impressions", "views", "prikazi"],
  reactions: ["reactions", "likes", "reakcije"],
  comments: ["comments", "komentari"],
  reposts: ["reposts", "shares", "dijeljenja"],
};

export function readMetricsCsv(input: string): { rows: ImportRow[]; errors: string[] } {
  const [head, ...body] = parseCsv(input);
  if (!head) return { rows: [], errors: ["The file is empty."] };
  const names = head.map((h) => h.trim().toLowerCase());
  const col = Object.fromEntries(
    Object.entries(ALIASES).map(([k, al]) => [k, names.findIndex((n) => al.includes(n))]),
  ) as Record<keyof ImportRow, number>;
  const missing = (["url", "date", "impressions"] as const).filter((k) => col[k] < 0);
  if (missing.length) return { rows: [], errors: [`Missing column: ${missing.join(", ")}.`] };

  const rows: ImportRow[] = [], errors: string[] = [];
  body.forEach((r, i) => {
    const get = (k: keyof ImportRow) => (col[k] < 0 ? "" : (r[col[k]] ?? "").trim());
    const num = (k: keyof ImportRow) => {
      const v = get(k);
      if (!v) return 0;
      // Thousands separators only: 1,234 / 1.234 / 1 234
      return /^\d{1,3}([ .,\u00a0]\d{3})+$|^\d+$/.test(v) ? Number(v.replace(/\D/g, "")) : NaN;
    };
    const line = i + 2;
    const url = cleanLinkedInUrl(get("url"));
    const iso = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/.test(get("date"));
    // A bare date is read as noon UTC so it stays on the same day in most zones.
    const date = new Date(iso ? (get("date").length === 10 ? `${get("date")}T12:00:00Z` : get("date").replace(" ", "T")) : NaN);
    const n = { impressions: num("impressions"), reactions: num("reactions"), comments: num("comments"), reposts: num("reposts") };
    if (!url) errors.push(`Line ${line}: not a LinkedIn post link.`);
    else if (Number.isNaN(date.getTime())) errors.push(`Line ${line}: write the date as 2026-12-31 or 2026-12-31 09:30.`);
    else if (Object.values(n).some((v) => !(v <= 2_000_000_000))) errors.push(`Line ${line}: a count is not a whole number.`);
    else rows.push({ url, date, text: get("text").slice(0, 3000), topic: get("topic").slice(0, 60), ...n });
  });
  return { rows, errors };
}

export function cleanLinkedInUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    if (u.protocol !== "https:" || (host !== "linkedin.com" && !host.endsWith(".linkedin.com"))) return null;
    if (!/^\/(posts|feed\/update|pulse)\//.test(u.pathname)) return null;
    return `https://www.linkedin.com${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}
