import { z } from "zod";
import { intake, PATTERN_IDS } from "./intake";

export type TeardownInput = z.infer<typeof intake>;

/** Generate a Brand Scout teardown with AI and save it as the given staff user. */
export async function generateTeardown(data: TeardownInput, supabase: any, userId: string) {
    const { generateText, Output } = await import("ai");
    const { COPILOT_MODEL, createLovableAiGatewayProvider, requireLovableApiKey } = await import("@/lib/ai-gateway.server");
    const { PUBLISHER_PATTERNS } = await import("@/lib/publisher-patterns");
    const { CATEGORIES } = await import("@/lib/assessment/config");
    const { normalizeTeardownScores } = await import("./scoring");

    const { FACT_SOURCES, OPENER_CLOSE, OPENER_MAX_WORDS, EMAIL_MIN_WORDS, EMAIL_MAX_WORDS, TEST_LINK, BANNED_PHRASES, lintMessages, lintFacts, sourceText } = await import("./voice");

    const aboutJeff = await loadAboutJeff(supabase);
    const facts = { ...data, aboutJeff };

    const schema = z.object({
      scores: z.object({
        audience: z.number(), content: z.number(), distribution: z.number(),
        operations: z.number(), strategy: z.number(), alignment: z.number(),
      }),
      patternId: z.enum(PATTERN_IDS),
      patternReason: z.string(),
      priorities: z.array(z.object({ title: z.string(), detail: z.string() })),
      factsUsed: z.array(z.object({ fact: z.string(), source: z.enum(FACT_SOURCES) })),
      linkedinOpener: z.string(),
      emailSubject: z.string(),
      emailBody: z.string(),
    });

    const system = `You are Jeff Hallstead, a fractional Chief Content Officer who runs Publisher Blueprint. You turn brands into publishers that own their audience.
Estimate how this brand would score on the Publisher Test from publicly observable signals only. Be realistic and conservative; never invent facts or metrics.

Six dimensions (score each 0-100):
${CATEGORIES.map((c) => `- ${c.id}: ${c.description}`).join("\n")}

Six Publisher Patterns (choose exactly one id):
${PUBLISHER_PATTERNS.map((p) => `- ${p.id} (${p.name}): ${p.shortDiagnosis} Signals: ${p.typicalSignals.join("; ")}. Priority: ${p.blueprintPriority}`).join("\n")}

priorities: exactly two 90-day moves. These are Jeff's internal notes and are never quoted in a message.

Then write two outreach messages from Jeff: linkedinOpener and the email (emailSubject, emailBody).

GROUNDING (the most important rule)
- The only facts you may state are the ones written in the input fields below. Nothing from your own knowledge of the brand, its category or its competitors.
- Do not infer or invent numbers, retailers, channels, tactics, campaigns, results or claims. Do not add, combine, round or extend what is given. If the input says a brand is sold in one retailer and is expanding to another, say only that; never a store count, never that it is already there.
- An unticked checkbox means only that Jeff did not see that thing. It never licenses a claim about what the brand does instead.
- First fill factsUsed: every fact the messages rely on, each as { fact, source }, where source is the input field it came from (${FACT_SOURCES.join(", ")}). Quote or closely paraphrase the input. Never cite a field that is empty.
- Then write the messages. Every sentence that says something about the brand or the person must be supportable by an entry in factsUsed. Jeff's own questions and offers need no fact.
- If the inputs are thin, write less, not more. A short honest message beats a padded one.
- Generalizations are claims. A statement about what "most brands", "many chains", "most legacy restaurant turnarounds", "the industry", "your competitors" or "brands like yours" do needs a source in the inputs like any other fact. If the inputs do not say it, leave it out.
- Do not imply details the inputs do not state. Keep each fact's place, date and people exactly as given, and never fuse two separate facts into one phrase that suggests a link between them. If the input says a brand was founded in Miami in 1972 and a meeting happened at one of its restaurants in 1984, do not write "your Miami-born chain in 1984" or anything else that places the meeting in Miami.

ABOUT JEFF (the only things Jeff may say about himself)
${aboutJeff || "(empty: make no claims about Jeff)"}
- Any statement about Jeff's own experience, work, clients or results must come from the ABOUT JEFF block above, kept to what it literally says. Never widen it ("several brands", "many clients", "for years", outcomes, numbers) and never invent anything else about Jeff.
- Use it sparingly: at most one such statement per message, and only when it is relevant to this person. Most messages need none.
- If you use one, add it to factsUsed with source "aboutJeff".

WHO YOU ARE WRITING TO
- If a contact role is given, aim every message at what that person owns. Never write about a part of the business outside their remit (for example, no paid media talk to someone who owns brand, not performance).
- If a contact name is given, address them by it.

VOICE (both messages)
- Write as Jeff: direct, calm, specific, conversational. Contractions by default. It should read naturally aloud.
- No flattery openers ("extraordinary", "remarkable", "most brands would envy", "enviable").
- Never use a Publisher Pattern name or id in a message. The diagnosis can shape the angle; the reader never sees the jargon.
- No dramatic short fragments or setups such as "The issue is the leak behind that spend.", "The vulnerability is...", "Here's the thing.", or "Not X. Y."
- No "two concrete moves", no numbered or bulleted lists, no bold, no emojis, no exclamation points, and at most one em dash.
- Never use: ${BANNED_PHRASES.join("; ")}; or any sports analogy.

linkedinOpener (a LinkedIn DM, at most ${OPENER_MAX_WORDS} words)
- Start with the contact's first name and a comma if one is given.
- Structure: one specific observation about something this person owns or has done; then one genuine question they are well placed to answer; then end with exactly: "${OPENER_CLOSE}"
- No link, no Publisher Index score, no pattern name, no "two moves".
- Target voice (these are about other brands; never reuse their facts):
  "Ali, the Moe's creator campaign was a smart way to show what "Live a Little" looks like in the wild. As Killer Brownie moves into metros that don't know the Dorothy Lane story, I'm curious what carries that personality between launches. Happy to send a few thoughts if it's useful."
  "Sarah, dog owners are about the most content-hungry audience there is. Coming from brand work at OVO, I'd guess you think about what Butternut Box gives them beyond the ads. I'm curious whether there's room for brand content people would seek out on their own. Happy to send a few thoughts if it's useful."
  "Kritika, congratulations on the move to VP. I liked how you described Comfrt's growth: it comes from the people who love the brand telling its story, not a paid funnel. With growth and marketing now under one roof, I'm curious whether that creator ecosystem starts to become something Comfrt owns, with recurring faces and formats, or stays mostly a way to distribute product. Happy to send a few thoughts if it's useful."

Email
- emailSubject: short, specific to the brand, no clickbait.
- emailBody: ${EMAIL_MIN_WORDS}-${EMAIL_MAX_WORDS} words, plain text. Open on a specific observation, not praise. End with a soft offer to share thoughts or talk. Sign off "Jeff".
- ${data.includeTestLink ? `Mention the free Publisher Test once, with this link: ${TEST_LINK}` : "Do not mention the Publisher Test and do not include any link."}`;

    const prompt = `Brand (brandName): ${data.brandName}
Website (website): ${data.website || "not provided"}
Handles (handles): ${data.handles || "not provided"}
Vertical (vertical): ${data.vertical}
Editorial newsletter, not just a discount popup (editorialNewsletter): ${data.editorialNewsletter ? "yes" : "not seen"}
Recurring series/franchise content (recurringSeries): ${data.recurringSeries ? "yes" : "not seen"}
Heavy paid ads (heavyPaid): ${data.heavyPaid ? "yes" : "not seen"}
Active community (activeCommunity): ${data.activeCommunity ? "yes" : "not seen"}
Observations (notes): ${data.notes || "none"}
Contact first name (contactName): ${data.contactName || "not provided"}
Contact role and remit (contactRole): ${data.contactRole || "not provided"}
About Jeff (aboutJeff): see the ABOUT JEFF block in your instructions`;

    const gateway = createLovableAiGatewayProvider(requireLovableApiKey(), undefined, { structuredOutputs: true });
    const tidy = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').trim();
    const draft = async (p: string) => {
      const r = await generateText({ model: gateway(COPILOT_MODEL), output: Output.object({ schema }), system, prompt: p });
      return { ...r.output, linkedinOpener: tidy(r.output.linkedinOpener), emailBody: tidy(r.output.emailBody) };
    };
    const problems = (o: z.infer<typeof schema>) => {
      const l = lintMessages({ opener: o.linkedinOpener, emailBody: o.emailBody, contactName: data.contactName, includeTestLink: data.includeTestLink, sourceText: sourceText(data), aboutJeff });
      return [...l.opener.map((m) => `linkedinOpener: ${m}`), ...l.email.map((m) => `emailBody: ${m}`), ...lintFacts(o.factsUsed, facts)];
    };
    let out: z.infer<typeof schema>;
    try {
      out = await draft(prompt);
      const broken = problems(out);
      if (broken.length) {
        // One rewrite of the messages only; the diagnosis from the first pass stands.
        const second = await draft(`${prompt}\n\nYour previous draft broke these rules:\n${broken.map((b) => `- ${b}`).join("\n")}\n\nPrevious linkedinOpener:\n${out.linkedinOpener}\n\nPrevious emailBody:\n${out.emailBody}\n\nRewrite factsUsed and both messages so every rule holds. Remove any claim you cannot tie to an input.`);
        if (problems(second).length <= broken.length)
          out = { ...out, factsUsed: second.factsUsed, linkedinOpener: second.linkedinOpener, emailSubject: second.emailSubject, emailBody: second.emailBody };
      }
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (m.includes("429")) throw new Error("The AI is rate limited right now. Try again in a moment.");
      if (m.includes("402")) throw new Error("AI credits are exhausted. Add credits to continue.");
      throw new Error("The teardown could not be generated. Try again.");
    }

    const { dimensions, overall } = normalizeTeardownScores(out.scores);
    const { brandName, website, vertical, ...rest } = data;
    const { data: saved, error } = await supabase.from("brand_teardowns").insert({
      created_by: userId,
      brand_name: brandName,
      website: website || null,
      vertical,
      // The About Jeff text in force for this run is kept with it, so later edits do not change old checks.
      inputs: { ...rest, aboutJeff } as never,
      overall_score: overall,
      dimension_scores: dimensions as never,
      pattern_id: out.patternId,
      pattern_reason: out.patternReason,
      priorities: out.priorities.slice(0, 2) as never,
      linkedin_opener: out.linkedinOpener,
      facts_used: out.factsUsed as never,
      email_subject: out.emailSubject,
      email_body: out.emailBody,
      model: COPILOT_MODEL,
    }).select("*").single();
    if (error) throw new Error(`Generated, but could not be saved: ${error.message}`);
    return saved;
}

/** The shared About Jeff block: the only source for claims Jeff makes about himself. */
export async function loadAboutJeff(supabase: any): Promise<string> {
  const { data } = await supabase.from("brand_scout_settings").select("about_jeff").maybeSingle();
  return typeof data?.about_jeff === "string" ? data.about_jeff.trim() : "";
}

/** Throws unless the user is an admin or analyst. */
export async function assertStaff(supabase: any, userId: string) {
  const [a, b] = await Promise.all([
    supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    supabase.rpc("has_role", { _user_id: userId, _role: "analyst" }),
  ]);
  if (!a.data && !b.data) throw new Error("Brand Scout is limited to admin and analyst accounts.");
}
