// @ts-nocheck -- run with `bun test`; test runner types are not installed
import { describe, expect, it } from "bun:test";
import { lintFacts, lintMessages, OPENER_CLOSE } from "./voice";

const aboutJeff = `- Writes The Branded Entertainment Brief, a weekly newsletter on how brands invest in entertainment.
- Helps consumer brands build content strategies around branded entertainment, and designs and installs in-house media engines (AI workflows, content databases, production pipelines).
- Worked with Robin Wright to create and launch Pillow Talk, a YouTube series that extended the mission of Pour Les Femmes, the fashion brand she co-founded.
- Based in Los Angeles.`;

const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");
const source = "Sold in Publix, Target expansion upcoming. IG 150k";
const goodOpener = `Ali, the Moe's creator campaign was a smart way to show the brand in the wild. I'm curious what carries that personality between launches. ${OPENER_CLOSE}`;
const goodEmail = `Hi Ali,\n\n${words(95)}\n\nJeff`;
const lint = (o = {}) => lintMessages({ opener: goodOpener, emailBody: goodEmail, contactName: "Ali", includeTestLink: false, sourceText: source, aboutJeff, ...o });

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
  it("flags the newly banned phrases", () => {
    for (const p of ["massive", "total sense", "game-changer", "owned media asset"])
      expect(lint({ emailBody: `That is a ${p} for you. ${words(95)}\n\nJeff` }).email.join(" ")).toContain(`"${p}"`);
  });
  it("flags claims about Jeff that are not in About Jeff", () => {
    const r = lint({ emailBody: `I have helped several consumer brands build sustainable content engines. ${words(95)}\n\nJeff` }).email.join(" ");
    expect(r).toContain("not in About Jeff");
    expect(lint({ emailBody: `I've seen this play out at restaurant groups. ${words(95)}\n\nJeff` }).email.join(" ")).toContain("not in About Jeff");
  });
  it("allows one claim about Jeff that matches About Jeff, but not two", () => {
    const one = "I worked with Robin Wright to create and launch Pillow Talk, a YouTube series for Pour Les Femmes.";
    expect(lint({ emailBody: `${one} ${words(95)}\n\nJeff` }).email).toEqual([]);
    const two = `${one} I write The Branded Entertainment Brief, a weekly newsletter.`;
    expect(lint({ emailBody: `${two} ${words(90)}\n\nJeff` }).email.join(" ")).toContain("more than one claim about Jeff");
  });
  it("flags 'most brands'-style generalizations unless the inputs say them", () => {
    for (const g of ["Most brands stop there.", "Most legacy restaurant turnarounds lean on nostalgia.", "The industry treats this as a campaign.", "Brands like yours rarely do this.", "Many consumer brands skip it."])
      expect(lint({ emailBody: `${g} ${words(95)}\n\nJeff` }).email.join(" ")).toContain("Generalizes without a source");
    expect(lint({ emailBody: `Most brands stop there. ${words(95)}\n\nJeff`, sourceText: `${source}. Founder said most brands stop at ads.` }).email).toEqual([]);
  });
  it("rejects facts about Jeff that are not in About Jeff", () => {
    const inputs = { aboutJeff };
    expect(lintFacts([{ fact: "Worked with Robin Wright to launch Pillow Talk", source: "aboutJeff" }], inputs)).toEqual([]);
    expect(lintFacts([{ fact: "Has grown several restaurant chains", source: "aboutJeff" }], inputs).join(" ")).toContain("not in About Jeff");
    expect(lintFacts([{ fact: "Based in Los Angeles", source: "aboutJeff" }], { aboutJeff: "" }).length).toBe(1);
  });
  it("rejects facts that cite an input that was left empty", () => {
    const inputs = { notes: "Sold in Publix", contactRole: "", heavyPaid: false };
    expect(lintFacts([{ fact: "Sold in Publix", source: "notes" }, { fact: "No heavy paid", source: "heavyPaid" }], inputs)).toEqual([]);
    expect(lintFacts([{ fact: "Owns brand", source: "contactRole" }], inputs).length).toBe(1);
  });
});
