import { describe, expect, it } from "vitest";
import { coach, fold, hasEngagementBait } from "@/lib/coach";
import { cleanLinkedInUrl, parseCsv, readMetricsCsv } from "@/lib/csv";
import { best, byTopic, median } from "@/lib/insights";
import { toLittleText } from "@/lib/linkedin";
import { fromLocalInput, toLocalInput } from "@/lib/time";

const level = (t: string, id: string) => coach(t).checks.find((c) => c.id === id)?.level;

describe("coach", () => {
  it("flags begging for reactions in several languages and leaves real questions alone", () => {
    for (const t of ["Comment YES and I will send it", "Like this post if you agree", "Tag a friend who needs this", "Lajkujte ako se slažete", "Označite kolegu kojem treba", "Comenta “SÍ” y te lo envío", "Marque um colega que precisa disso", "Commentez « oui » pour le guide", "Kommentiere „JA“ für den Link", "Commenta “info” e te lo mando"])
      expect(hasEngagementBait(t), t).toBe(true);
    for (const t of ["What would you have done?", "I like to work early.", "We share an office with a bakery.", "Is the hook clear?", "Šta biste vi uradili?", "I would like more detail on pricing", "¿Qué habrías hecho tú?", "Ich schreibe jeden Tag.", "Notre équipe commente chaque projet."])
      expect(hasEngagementBait(t), t).toBe(false);
  });
  it("reads scripts without spaces or capitals", () => {
    const ja = "新人研修を9日から3日に短縮しました。\n\n変えたのはチェックリスト一枚だけです。";
    expect(coach(ja).words).toBeGreaterThan(10);
    expect(level(ja, "sentences")).toBe("good");
    expect(level("私たちは採用のやり方を変えました。", "specifics")).toBeUndefined();
    expect(level("خفضنا مدة التدريب من ٩ أيام إلى ٣.", "specifics")).toBe("good");
    expect(toLittleText("#हिन्दी")).toBe("{hashtag|\\#|हिन्दी}");
  });
  it("blocks unfinished AI gaps and posts over the limit", () => {
    expect(coach("We cut it to [[add: number]] days.").blockers).toHaveLength(1);
    expect(coach("a".repeat(3001)).blockers).toHaveLength(1);
    expect(coach("").blockers).toHaveLength(1);
    expect(coach("We cut onboarding to 3 days.").blockers).toEqual([]);
  });
  it("marks exact fragments that exist in the text", () => {
    const t = "Hello everyone\n\nIn today’s fast-paced world we ship. Please share this.";
    for (const c of coach(t).checks) for (const m of c.marks) expect(t).toContain(m);
    expect(level(t, "phrases")).toBe("warn");
    expect(level(t, "bait")).toBe("bad");
    expect(level(t, "hook")).toBe("warn");
  });
  it("folds at whole words and at the third line", () => {
    expect(fold("one two").hidden).toBe(false);
    const f = fold("word ".repeat(100));
    expect(f.hidden).toBe(true);
    expect(f.shown.endsWith("word")).toBe(true);
    expect(fold("a\nb\nc\nd").shown).toBe("a\nb\nc");
  });
});

describe("LinkedIn text format", () => {
  it("escapes reserved characters and keeps hashtags clickable", () => {
    expect(toLittleText("50% (a_b) *x* #Prodaja i C# @me")).toBe("50% \\(a\\_b\\) \\*x\\* {hashtag|\\#|Prodaja} i C\\# \\@me");
    expect(toLittleText("#1 lesson")).toBe("\\#1 lesson");
  });
});

describe("time zones", () => {
  it("round-trips and handles clock changes", () => {
    expect(fromLocalInput("2027-01-15T09:30", "Europe/Sarajevo")?.toISOString()).toBe("2027-01-15T08:30:00.000Z");
    expect(fromLocalInput("2027-07-15T09:30", "Europe/Sarajevo")?.toISOString()).toBe("2027-07-15T07:30:00.000Z");
    expect(fromLocalInput("2027-03-28T02:30", "Europe/Sarajevo")).toBeNull();
    expect(fromLocalInput("2027-02-30T09:00", "Europe/Sarajevo")).toBeNull();
    for (const tz of ["Pacific/Kiritimati", "America/Los_Angeles", "Asia/Kolkata"])
      expect(toLocalInput(fromLocalInput("2027-05-01T00:15", tz)!, tz)).toBe("2027-05-01T00:15");
  });
});

describe("CSV import", () => {
  const url = "https://www.linkedin.com/feed/update/urn:li:share:1";
  it("reads quotes, semicolons and thousands separators", () => {
    expect(parseCsv('a,b\r\n"x ""y"", z",2\r\n')).toEqual([["a", "b"], ['x "y", z', "2"]]);
    const { rows, errors } = readMetricsCsv(`URL;Date;Impressions;Likes\n${url}/?utm=1;2026-12-01;1.234;12`);
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({ url, impressions: 1234, reactions: 12, comments: 0 });
  });
  it("reports bad lines instead of guessing", () => {
    const { rows, errors } = readMetricsCsv(`url,date,impressions\nhttps://evil.com/posts/1,2026-12-01,5\n${url},01/02/2026,5\n${url},2026-12-01,-5\n${url},2026-12-01,12.5`);
    expect(rows).toEqual([]);
    expect(errors).toHaveLength(4);
    expect(readMetricsCsv("a,b\n1,2").errors[0]).toMatch(/Missing column/);
  });
  it("accepts only LinkedIn post links", () => {
    expect(cleanLinkedInUrl("https://linkedin.com.evil.com/posts/x")).toBeNull();
    expect(cleanLinkedInUrl("javascript:alert(1)")).toBeNull();
    expect(cleanLinkedInUrl("https://ba.linkedin.com/posts/x_y?trk=1")).toBe("https://www.linkedin.com/posts/x_y");
  });
});

describe("insights", () => {
  const p = (topic: string, impressions: number) => ({ topic, impressions, reactions: 1, comments: 0, reposts: 0, at: new Date("2026-12-01T09:00Z"), tz: "UTC" });
  it("does not let one viral post or a tiny sample win", () => {
    const g = byTopic([p("viral", 90_000), p("steady", 900), p("steady", 1000), p("steady", 1100), p("luck", 10), p("luck", 10), p("luck", 50_000)]);
    expect(best(g)?.key).toBe("steady");
    expect(median([1, 2, 3, 10])).toBe(2.5);
  });
});

describe("diff", () => {
  it("marks only the words that changed and loses nothing", async () => {
    const { diff } = await import("@/lib/diff");
    expect(diff("One old line.\n\nSame end.", "One new line.\n\nSame end.")).toEqual([{ t: "One ", kind: "same" }, { t: "old", kind: "gone" }, { t: "new", kind: "new" }, { t: " line.\n\nSame end.", kind: "same" }]);
    for (const [a, b] of [["", "x y"], ["x y", ""], ["a b c a b", "b a c b"], ["a  b\tc", "a b\nc"]] as const) {
      const d = diff(a, b);
      expect(d.filter((p) => p.kind !== "new").map((p) => p.t).join("")).toBe(a);
      expect(d.filter((p) => p.kind !== "gone").map((p) => p.t).join("")).toBe(b);
    }
  });
});
