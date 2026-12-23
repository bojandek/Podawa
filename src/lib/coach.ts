/**
 * Editorial checks that run instantly, in the browser and on the server, with no AI.
 * They are writing rules of thumb. They do not predict reach, and the UI must not claim so.
 */
export const MAX_CHARS = 3000;
/** Approximate point where LinkedIn folds a text post behind "more" on desktop. */
export const FOLD_CHARS = 210;
export const FOLD_LINES = 3;

export type Level = "good" | "warn" | "bad";
export interface Check {
  id: string;
  label: string;
  level: Level;
  detail: string;
  /** Exact fragments to highlight in the draft. */
  marks: string[];
}
export interface Report {
  score: number;
  checks: Check[];
  chars: number;
  words: number;
  hook: string;
  /** Blocks scheduling. */
  blockers: string[];
}

const BAIT = [
  /\b(like|comment|share|repost)\s+(this\s+)?(post\s+)?(if|to|for)\s+(you|get|receive|more|the|my|agree)\b[^.!?\n]*/gi,
  /\b(comment|type|drop)\s+["'“”‘’]?(yes|me|guide|pdf|link|info|interested)["'“”‘’]?(?=\W|$)[^.!?\n]*/gi,
  /\btag\s+(a|someone|your|three|3)\b[^.!?\n]*/gi,
  /\b(please|pls)\s+(like|share|repost)\b[^.!?\n]*/gi,
  /(?<!\p{L})(lajkuj|lajkujte|podijeli|podijelite|ostavi lajk|ostavite lajk|napiši|napišite)\s+(ako|da|"?da"?|objavu)(?!\p{L})[^.!?\n]*/giu,
  /(?<!\p{L})(označi|označite|taguj|tagujte)\s+(prijatelja|kolegu|nekoga|osobu)(?!\p{L})[^.!?\n]*/giu,
  // Spanish, Portuguese, French, German, Italian
  /(?<!\p{L})(comenta|comente|comentad|escribe|escreva|escreve)\s+["'“”«]?\s*(sí|si|sim|yo|eu|quiero|quero|info|guía|guia|pdf)["'“”»]?(?!\p{L})[^.!?\n]*/giu,
  /(?<!\p{L})(dale|da|dá|deixe|deixa|deja)\s+(un\s+|o\s+|um\s+|seu\s+|tu\s+)?(like|me gusta|curtida)(?!\p{L})[^.!?\n]*/giu,
  /(?<!\p{L})(etiqueta|marque|marca)\s+(a\s+)?(alguien|alguém|un amigo|um amigo|un colega|um colega|un amico|un collega)(?!\p{L})[^.!?\n]*/giu,
  /(?<!\p{L})(commentez|commente|écrivez|kommentiere|kommentiert|kommentieren sie|commenta|scrivi)\s+["'“”«„]?\s*(oui|moi|guide|ja|ich|info|sì|io|pdf)["'“”»]?(?!\p{L})[^.!?\n]*/giu,
  /(?<!\p{L})(likez|like|liked|mettez un like|metti (un )?(like|mi piace)|identifiez (un|une|quelqu'un)|markiere (jemanden|einen|eine)|tagga (un|qualcuno))\s+(si|se|wenn|falls|ami|amie|collègue|freund|kollegen|kollegin|amico|collega|der|die|qui|che)(?!\p{L})[^.!?\n]*/giu,
];
const CLICHES = [
  "in today's fast-paced", "game-changer", "game changer", "let that sink in", "unlock the power", "delve into",
  "at the end of the day", "here's the kicker", "i'm thrilled to announce", "i'm excited to announce", "take it to the next level",
  "en el mundo actual", "estoy emocionado de anunciar", "no mundo de hoje", "tenho o prazer de anunciar", "dans le monde d'aujourd'hui",
  "j'ai le plaisir de vous annoncer", "in der heutigen schnelllebigen", "ich freue mich, bekannt zu geben", "nel mondo di oggi", "sono felice di annunciare",
  "u današnjem svijetu", "u današnje vrijeme", "sa zadovoljstvom objavljujem", "na sljedeći nivo",
];

export function fold(text: string) {
  const lines = text.split("\n");
  let cut = Math.min(text.length, FOLD_CHARS);
  if (lines.length > FOLD_LINES) cut = Math.min(cut, lines.slice(0, FOLD_LINES).join("\n").length);
  const cutText = text.slice(0, cut);
  if (cut < text.length && !/\s/.test(text[cut] ?? "") && /\s/.test(cutText)) {
    return { shown: cutText.replace(/\S+$/, "").trimEnd(), hidden: true };
  }
  return { shown: cutText.trimEnd(), hidden: text.slice(cut).trim().length > 0 };
}

/** Counts words, also in scripts that do not put spaces between them. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const countWords = (s: string) =>
  !s.trim() ? 0 : UNSPACED.test(s) ? [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(s)].filter((w) => w.isWordLike).length : s.trim().split(/\s+/).length;

const collect = (text: string, patterns: RegExp[]) => patterns.flatMap((p) => [...text.matchAll(p)].map((m) => m[0].trim()));

export function hasEngagementBait(text: string) {
  return collect(text, BAIT).length > 0;
}

export function coach(raw: string): Report {
  const text = raw.replace(/\r\n/g, "\n").trim();
  const chars = [...text].length;
  const words = countWords(text);
  const hook = text.split("\n").find((l) => l.trim())?.trim() ?? "";
  const checks: Check[] = [];
  const blockers: string[] = [];
  const add = (id: string, label: string, level: Level, detail: string, marks: string[] = []) =>
    checks.push({ id, label, level, detail, marks });

  if (!text) return { score: 0, checks, chars, words, hook, blockers: ["Write something first."] };

  // Opening
  if (hook.length > 160) add("hook", "Opening line", "bad", `${hook.length} characters. Cut it to one thought under 100 so it lands before the fold.`, [hook]);
  else if (hook.length > 100) add("hook", "Opening line", "warn", `${hook.length} characters. Under 100 reads in one glance.`, [hook]);
  else if (/^(hi|hello|hey|good morning|happy|zdravo|pozdrav|dobro jutro|hola|buenos días|olá|bom dia|bonjour|hallo|guten morgen|ciao|buongiorno)(?!\p{L})/iu.test(hook))
    add("hook", "Opening line", "warn", "A greeting uses up the one line everybody sees. Start with the point.", [hook]);
  else add("hook", "Opening line", "good", "Short enough to read in one glance.");

  // Specifics
  // Scripts without capitals give no hint that a word is a name, so without a digit there is nothing to judge.
  const digits = /\p{Nd}/u.test(text);
  if (digits || /\p{Lu}|\p{Ll}/u.test(text)) {
    const specifics = digits || /(?<=[\p{Ll},;:]\s)\p{Lu}\p{L}{2,}/u.test(text);
    add(
      "specifics", "Specific detail", specifics ? "good" : "warn",
      specifics ? "There is a number or a name to hold on to." : "No number, name or place anywhere. Add one real detail only you would know.",
    );
  }

  // Length
  if (chars > MAX_CHARS) {
    add("length", "Length", "bad", `${chars} characters. LinkedIn stops at ${MAX_CHARS}.`);
    blockers.push(`Shorten the post to ${MAX_CHARS} characters or fewer.`);
  } else if (chars < 200) add("length", "Length", "warn", `${chars} characters. There is room to explain why it matters.`);
  else if (chars > 2000) add("length", "Length", "warn", `${chars} characters. Check that every paragraph earns its place.`);
  else add("length", "Length", "good", `${chars} characters.`);

  // Paragraphs
  const dense = text.split(/\n\s*\n|\n/).filter((p) => p.length > 320);
  add("paragraphs", "Paragraphs", dense.length ? "warn" : "good",
    dense.length ? "At least one paragraph is a wall on a phone. Split it." : "Easy to scan on a phone.", dense);

  // Sentences
  const long = text.split(/(?<=[.!?؟।])\s+|(?<=[。！？])|\n+/).filter((s) => countWords(s) > 28);
  add("sentences", "Sentences", long.length ? "warn" : "good",
    long.length ? `${long.length} ${long.length === 1 ? "sentence runs" : "sentences run"} past 28 words. Read aloud and cut where you breathe.` : "No sentence runs long.", long);

  // Bait
  const bait = collect(text, BAIT);
  add("bait", "Asking for reactions", bait.length ? "bad" : "good",
    bait.length ? "Begging for likes or comments puts readers off. Ask a question you want answered." : "You are not asking for likes.", bait);

  // Phrases
  const lower = text.toLowerCase().replace(/’/g, "'");
  const worn = CLICHES.flatMap((c) => {
    const i = lower.indexOf(c);
    return i < 0 ? [] : [text.slice(i, i + c.length)];
  });
  add("phrases", "Worn phrases", worn.length ? "warn" : "good",
    worn.length ? "Readers skim past these. Say it the way you would to a colleague." : "None found.", worn);

  // Hashtags
  const tags = text.match(/(?<=^|\s)#[\p{L}\p{M}\p{N}_]+/gu) ?? [];
  if (tags.length > 3) add("hashtags", "Hashtags", "warn", `${tags.length} hashtags. Three or fewer keeps the end clean.`, tags.slice(3));

  // Shouting
  const caps = text.match(/(?<!\p{L})\p{Lu}{5,}(?!\p{L})/gu) ?? [];
  if (caps.length > 2) add("caps", "Capitals", "warn", "Several words in capitals read as shouting.", caps);

  // Placeholders left by AI
  const gaps = text.match(/\[\[[^\]]*\]\]/g) ?? [];
  if (gaps.length) {
    add("gaps", "Facts to fill in", "bad", "AI left a gap where only you know the fact.", gaps);
    blockers.push("Replace every [[…]] with a real fact, or delete it.");
  }

  const lost = checks.reduce((n, c) => n + (c.level === "bad" ? 22 : c.level === "warn" ? 9 : 0), 0);
  return { score: Math.max(0, 100 - lost), checks, chars, words, hook, blockers };
}
