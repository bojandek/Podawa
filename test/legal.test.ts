import { afterEach, expect, test, vi } from "vitest";
import { operator, privacy, REFUND_DAYS, refunds, terms } from "../src/lib/legal";

afterEach(() => vi.unstubAllEnvs());
const all = () => { const o = operator(); return [...terms(o), ...refunds(o), ...privacy(o)].flat().join("\n"); };
const set = (date: string) => { vi.stubEnv("LEGAL_NAME", "Test Ltd"); vi.stubEnv("LEGAL_ADDRESS", "1 Road"); vi.stubEnv("CONTACT_EMAIL", "a@b.test"); vi.stubEnv("TERMS_DATE", date); };

test("the pages stay drafts until every detail is set", () => {
  set(""); expect(operator().inForce).toBe(false);
  set("2027-13-45"); expect(operator().inForce).toBe(false);
  set("2027-01-31"); expect(operator()).toMatchObject({ inForce: true, since: "31 January 2027" });
  expect(all()).not.toContain("[");
});
test("the terms keep what Paddle checks", () => {
  set("2027-01-31");
  expect(all()).toContain("Paddle.com is the Merchant of Record");
  expect(all()).toContain("https://paddle.net");
  expect(REFUND_DAYS).toBeGreaterThanOrEqual(14);
});
