import { PUBLISHER_PATTERNS } from "@/lib/publisher-patterns";

/** Writing rules for Brand Scout outreach. Shared by the engine, the admin UI and the MCP tool. */
export const OPENER_CLOSE = "Happy to send a few thoughts if it's useful.";
export const TEST_LINK = "https://blueprint.jeffhallstead.com/test";
export const OPENER_MAX_WORDS = 70;
export const EMAIL_MIN_WORDS = 90;
export const EMAIL_MAX_WORDS = 150;

export const FACT_SOURCES = [
  "brandName", "website", "handles", "vertical", "editorialNewsletter", "recurringSeries",
  "heavyPaid", "activeCommunity", "notes", "contactName", "contactRole",
] as const;
export type FactSource = (typeof FACT_SOURCES)[number];
export type Fact = { fact: string; source: FactSource };

export const FACT_SOURCE_LABELS: Record<FactSource, string> = {
  brandName: "Brand name", website: "Website", handles: "Social handles & reach", vertical: "Vertical",
  editorialNewsletter: "Editorial newsletter checkbox", recurringSeries: "Recurring series checkbox",
  heavyPaid: "Heavy paid ads checkbox", activeCommunity: "Active community checkbox",
  notes: "What you noticed", contactName: "Contact name", contactRole: "Contact role",
};

export const BANNED_PHRASES = [
  "synergy", "move the needle", "circle back", "supercharge", "at the end of the day", "double-click",
  "here's the thing", "here's the part that matters", "the so-what", "worth sitting with",
  "a signal worth watching", "24/7",
  // flattery openers
  "extraordinary", "remarkable", "would envy", "enviable",
  // dramatic setups and teardown framing
  "the vulnerability is", "the issue is the leak", "two concrete moves", "two moves",
];

const TEXT_FIELDS = ["brandName", "website", "handles", "notes", "contactName", "contactRole"];

/** Everything the user typed, as one string: the only place a number in a message may come from. */
export function sourceText(inputs: Record<string, unknown>) {
  return TEXT_FIELDS.map((k) => inputs[k]).filter((v): v is string => typeof v === "string").join("\n");
}

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const straight = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
const digits = (s: string) => s.replace(/(\d),(?=\d)/g, "$1");

function sharedIssues(raw: string, source: string) {
  const text = straight(raw);
  const lower = text.toLowerCase();
  const out: string[] = [];
  for (const p of BANNED_PHRASES) if (lower.includes(p)) out.push(`Uses the banned phrase "${p}".`);
  for (const p of PUBLISHER_PATTERNS) {
    if (lower.includes(p.name.toLowerCase()) || lower.includes(p.id) || lower.includes(p.id.replace(/_/g, " ")))
      out.push(`Names the pattern "${p.name}".`);
  }
  if (text.includes("!")) out.push("Contains an exclamation point.");
  if (text.includes("**")) out.push("Contains bold text.");
  if (/^\s*\d+[.)]\s/m.test(text)) out.push("Contains a numbered list.");
  if (/\p{Extended_Pictographic}/u.test(text)) out.push("Contains an emoji.");
  if ((text.match(/\u2014/g) ?? []).length > 1) out.push("Uses more than one em dash.");
  const src = digits(source);
  const unknown = [...new Set((digits(text).match(/\d+(?:\.\d+)?/g) ?? []).filter((n) => !src.includes(n)))];
  if (unknown.length) out.push(`States a number that is not in your inputs: ${unknown.join(", ")}.`);
  return out;
}

export function lintMessages(a: { opener: string; emailBody: string; contactName?: string; includeTestLink: boolean; sourceText: string }) {
  const opener = sharedIssues(a.opener, a.sourceText);
  const o = straight(a.opener).trim();
  const words = wordCount(o);
  if (words > OPENER_MAX_WORDS) opener.push(`Is ${words} words; the limit is ${OPENER_MAX_WORDS}.`);
  if (!o.endsWith(OPENER_CLOSE)) opener.push(`Does not end with "${OPENER_CLOSE}"`);
  if (/https?:\/\/|www\.|\.com\b/i.test(o)) opener.push("Contains a link.");
  if (/publisher index/i.test(o)) opener.push("Mentions the Publisher Index.");
  const name = a.contactName?.trim();
  if (name && !o.startsWith(`${name},`)) opener.push(`Is not addressed to ${name}.`);

  const email = sharedIssues(a.emailBody, a.sourceText);
  const e = straight(a.emailBody).trim();
  const ew = wordCount(e);
  if (ew < EMAIL_MIN_WORDS || ew > EMAIL_MAX_WORDS) email.push(`Is ${ew} words; it should be ${EMAIL_MIN_WORDS}-${EMAIL_MAX_WORDS}.`);
  if (!/\bJeff\s*$/.test(e)) email.push('Does not sign off "Jeff".');
  const mentionsTest = /blueprint\.jeffhallstead\.com|publisher test/i.test(e);
  if (!a.includeTestLink && mentionsTest) email.push("Mentions the Publisher Test, but the link is switched off.");
  if (a.includeTestLink && !e.includes(TEST_LINK)) email.push("Is missing the Publisher Test link.");
  return { opener, email };
}

/** A fact may only cite an input that was actually filled in. */
export function lintFacts(facts: { fact: string; source: string }[], inputs: Record<string, unknown>) {
  const out: string[] = [];
  for (const f of facts) {
    const v = inputs[f.source];
    const filled = typeof v === "boolean" || (typeof v === "string" && v.trim() !== "");
    if (!(FACT_SOURCES as readonly string[]).includes(f.source) || !filled)
      out.push(`The fact "${f.fact}" cites "${f.source}", which was not provided.`);
  }
  return out;
}
