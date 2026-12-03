import { PUBLISHER_PATTERNS } from "@/lib/publisher-patterns";

/** Writing rules for Brand Scout outreach. Shared by the engine, the admin UI and the MCP tool. */
export const OPENER_CLOSE = "Happy to send a few thoughts if it's useful.";
export const TEST_LINK = "https://blueprint.jeffhallstead.com/test";
export const OPENER_MAX_WORDS = 70;
export const EMAIL_MIN_WORDS = 90;
export const EMAIL_MAX_WORDS = 150;

export const FACT_SOURCES = [
  "brandName", "website", "handles", "vertical", "editorialNewsletter", "recurringSeries",
  "heavyPaid", "activeCommunity", "notes", "contactName", "contactRole", "aboutJeff",
] as const;
export type FactSource = (typeof FACT_SOURCES)[number];
export type Fact = { fact: string; source: FactSource };

export const FACT_SOURCE_LABELS: Record<FactSource, string> = {
  brandName: "Brand name", website: "Website", handles: "Social handles & reach", vertical: "Vertical",
  editorialNewsletter: "Editorial newsletter checkbox", recurringSeries: "Recurring series checkbox",
  heavyPaid: "Heavy paid ads checkbox", activeCommunity: "Active community checkbox",
  notes: "What you noticed", contactName: "Contact name", contactRole: "Contact role", aboutJeff: "About Jeff",
};

export const BANNED_PHRASES = [
  "synergy", "move the needle", "circle back", "supercharge", "at the end of the day", "double-click",
  "here's the thing", "here's the part that matters", "the so-what", "worth sitting with",
  "a signal worth watching", "24/7", "massive", "total sense", "game-changer", "game changer", "owned media asset",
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

const STOP = new Set(("about also been could from have just like might more much really some than that their them then there these they this very "
  + "were what when where which while with would your yours you're i've we've it's that's").split(" "));
const stem = (w: string) => w.slice(0, 4);
const contentWords = (s: string) => (straight(s).toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? []).filter((w) => !STOP.has(w));
const sentences = (s: string) => straight(s).split(/(?<=[.?!])\s+|\n+/).map((x) => x.trim()).filter(Boolean);

/** How much of a sentence has no counterpart in the allowed text (0 = fully covered, 1 = none of it). */
function uncovered(sentence: string, allowed: string) {
  const known = new Set(contentWords(allowed).map(stem));
  const words = contentWords(sentence);
  return words.length ? words.filter((w) => !known.has(stem(w))).length / words.length : 0;
}

// A sentence in which Jeff says something about his own experience, clients or results.
const JEFF_CLAIM = new RegExp(
  "\\b(?:I|we)(?:'ve| have|'d| had)? (?:also |recently |previously |once |personally |currently )?"
  + "(?:help|helped|work|worked|build|built|lead|led|run|ran|write|wrote|written|launch|launched|create|created|advise|advised|"
  + "consult|consulted|partner|partnered|produce|produced|design|designed|install|installed|grew|grown|scaled|seen|watched|specialize|specialise)\\b"
  + "|\\bmy (?:clients?|work|experience|background|career|track record|team|agency|firm|company|newsletter|years)\\b",
  "i",
);
// Vague quantities and results Jeff may only use if About Jeff uses them.
const JEFF_VAGUE = /\b(several|many|dozens|hundreds|numerous|countless|multiple|various|years|decades?|clients?|results)\b/gi;

/** Sentences about Jeff must match the About Jeff block. */
export function jeffClaimIssues(raw: string, aboutJeff: string, source: string) {
  const about = aboutJeff.toLowerCase();
  const claims = sentences(raw).filter((s) => JEFF_CLAIM.test(s));
  const out: string[] = [];
  for (const s of claims) {
    const vague = (s.match(JEFF_VAGUE) ?? []).some((w) => !about.includes(w.toLowerCase()));
    if (vague || uncovered(s, `${aboutJeff}\n${source}`) > 0.3) out.push(`Says something about Jeff that is not in About Jeff: "${s}"`);
  }
  if (claims.length > 1) out.push("Makes more than one claim about Jeff; use at most one.");
  return out;
}

const GENERALIZATIONS = [
  /\b(?:most|many|few|all|some|other|similar)\s+(?:[\w'-]+\s+){0,4}?(?:brands|companies|marketers|teams|chains|restaurants|turnarounds|founders|cmos|businesses|retailers|startups|labels|competitors|peers)\b/gi,
  /\bevery\s+(?:[\w'-]+\s+){0,3}?(?:brand|company|chain|restaurant|marketer|founder|team|business|retailer)\b/gi,
  /\b(?:brands|companies|chains|teams|businesses|founders|marketers) like (?:yours|you|this)\b/gi,
  /\b(?:the|your|this) (?:industry|sector)\b|\bindustry[- ](?:standard|norm|average|wide)\b/gi,
  /\byour (?:competitors|competition|peers)\b/gi,
];

/** "Most brands…"-style statements are claims too: allowed only when the inputs say them. */
export function generalizationIssues(raw: string, source: string) {
  const text = straight(raw);
  const src = straight(source).toLowerCase();
  const found = new Set<string>();
  for (const re of GENERALIZATIONS) for (const m of text.match(re) ?? []) if (!src.includes(m.toLowerCase())) found.add(m);
  return [...found].map((m) => `Generalizes without a source in your inputs: "${m}".`);
}

function sharedIssues(raw: string, source: string, aboutJeff: string) {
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
  const src = digits(`${source}\n${aboutJeff}`);
  const unknown = [...new Set((digits(text).match(/\d+(?:\.\d+)?/g) ?? []).filter((n) => !src.includes(n)))];
  if (unknown.length) out.push(`States a number that is not in your inputs: ${unknown.join(", ")}.`);
  out.push(...jeffClaimIssues(raw, aboutJeff, source), ...generalizationIssues(raw, source));
  return out;
}

export function lintMessages(a: { opener: string; emailBody: string; contactName?: string; includeTestLink: boolean; sourceText: string; aboutJeff?: string }) {
  const about = a.aboutJeff ?? "";
  const opener = sharedIssues(a.opener, a.sourceText, about);
  const o = straight(a.opener).trim();
  const words = wordCount(o);
  if (words > OPENER_MAX_WORDS) opener.push(`Is ${words} words; the limit is ${OPENER_MAX_WORDS}.`);
  if (!o.endsWith(OPENER_CLOSE)) opener.push(`Does not end with "${OPENER_CLOSE}"`);
  if (/https?:\/\/|www\.|\.com\b/i.test(o)) opener.push("Contains a link.");
  if (/publisher index/i.test(o)) opener.push("Mentions the Publisher Index.");
  const name = a.contactName?.trim();
  if (name && !o.startsWith(`${name},`)) opener.push(`Is not addressed to ${name}.`);

  const email = sharedIssues(a.emailBody, a.sourceText, about);
  const e = straight(a.emailBody).trim();
  const ew = wordCount(e);
  if (ew < EMAIL_MIN_WORDS || ew > EMAIL_MAX_WORDS) email.push(`Is ${ew} words; it should be ${EMAIL_MIN_WORDS}-${EMAIL_MAX_WORDS}.`);
  if (!/\bJeff\s*$/.test(e)) email.push('Does not sign off "Jeff".');
  const mentionsTest = /blueprint\.jeffhallstead\.com|publisher test/i.test(e);
  if (!a.includeTestLink && mentionsTest) email.push("Mentions the Publisher Test, but the link is switched off.");
  if (a.includeTestLink && !e.includes(TEST_LINK)) email.push("Is missing the Publisher Test link.");
  return { opener, email };
}

/** A fact may only cite an input that was actually filled in; a fact about Jeff must be in About Jeff (pass it as inputs.aboutJeff). */
export function lintFacts(facts: { fact: string; source: string }[], inputs: Record<string, unknown>) {
  const out: string[] = [];
  for (const f of facts) {
    const v = inputs[f.source];
    const filled = typeof v === "boolean" || (typeof v === "string" && v.trim() !== "");
    if (!(FACT_SOURCES as readonly string[]).includes(f.source) || !filled)
      out.push(`The fact "${f.fact}" cites "${f.source}", which was not provided.`);
    else if (f.source === "aboutJeff" && uncovered(f.fact, v as string) > 0.3)
      out.push(`The fact "${f.fact}" is not in About Jeff.`);
  }
  return out;
}
