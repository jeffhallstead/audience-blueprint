// @ts-nocheck -- run with `bun test`; test runner types are not installed
import { describe, expect, it } from "bun:test";
import { lintFacts, lintMessages, OPENER_CLOSE } from "./voice";

const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");
const source = "Sold in Publix, Target expansion upcoming. IG 150k";
const goodOpener = `Ali, the Moe's creator campaign was a smart way to show the brand in the wild. I'm curious what carries that personality between launches. ${OPENER_CLOSE}`;
const goodEmail = `Hi Ali,\n\n${words(95)}\n\nJeff`;
const lint = (o = {}) => lintMessages({ opener: goodOpener, emailBody: goodEmail, contactName: "Ali", includeTestLink: false, sourceText: source, ...o });

describe("Brand Scout writing rules", () => {
  it("accepts a clean opener and email", () => {
    expect(lint()).toEqual({ opener: [], email: [] });
  });
  it("limits the LinkedIn opener to 70 words", () => {
    expect(lint({ opener: `Ali, ${words(70)} ${OPENER_CLOSE}` }).opener.join(" ")).toContain("limit is 70");
  });
  it("requires the opener to end with the exact closing line", () => {
    expect(lint({ opener: "Ali, nice campaign. Happy to share some thoughts." }).opener.join(" ")).toContain("Does not end with");
  });
  it("keeps links, the Publisher Index and 'two moves' out of the opener", () => {
    const r = lint({ opener: `Ali, your Publisher Index is low, two moves at https://x.com fix it. ${OPENER_CLOSE}` }).opener.join(" ");
    expect(r).toContain("link");
    expect(r).toContain("Publisher Index");
    expect(r).toContain("two moves");
  });
  it("addresses the opener to the contact when a name is given", () => {
    expect(lint({ contactName: "Sarah" }).opener.join(" ")).toContain("not addressed to Sarah");
  });
  it("never shows the pattern name to the reader", () => {
    expect(lint({ emailBody: `This is a textbook Paid Media Plateau. ${words(95)}\n\nJeff` }).email.join(" ")).toContain("Paid Media Plateau");
  });
  it("flags banned phrases, flattery and exclamation points", () => {
    const r = lint({ emailBody: `Your remarkable reach will move the needle! ${words(95)}\n\nJeff` }).email.join(" ");
    expect(r).toContain("remarkable");
    expect(r).toContain("move the needle");
    expect(r).toContain("exclamation");
  });
  it("flags numbers that are not in the inputs", () => {
    expect(lint({ emailBody: `You are in 15,000 doors. ${words(95)}\n\nJeff` }).email.join(" ")).toContain("15000");
    expect(lint({ emailBody: `Your 150k on Instagram is real. ${words(95)}\n\nJeff` }).email).toEqual([]);
  });
  it("keeps the email between 90 and 150 words", () => {
    expect(lint({ emailBody: `${words(60)}\n\nJeff` }).email.join(" ")).toContain("90-150");
    expect(lint({ emailBody: `${words(160)}\n\nJeff` }).email.join(" ")).toContain("90-150");
  });
  it("only mentions the Publisher Test when the link is switched on", () => {
    const withLink = `${words(95)} https://blueprint.jeffhallstead.com/test\n\nJeff`;
    expect(lint({ emailBody: withLink }).email.join(" ")).toContain("switched off");
    expect(lint({ emailBody: withLink, includeTestLink: true }).email).toEqual([]);
    expect(lint({ includeTestLink: true }).email.join(" ")).toContain("missing the Publisher Test link");
  });
  it("rejects facts that cite an input that was left empty", () => {
    const inputs = { notes: "Sold in Publix", contactRole: "", heavyPaid: false };
    expect(lintFacts([{ fact: "Sold in Publix", source: "notes" }, { fact: "No heavy paid", source: "heavyPaid" }], inputs)).toEqual([]);
    expect(lintFacts([{ fact: "Owns brand", source: "contactRole" }], inputs).length).toBe(1);
  });
});
