import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deleteTeardown, getAboutJeff, listTeardowns, runTeardown, saveAboutJeff } from "@/lib/brand-scout/brand-scout.functions";
import { getPublisherPattern } from "@/lib/publisher-patterns";
import { CATEGORIES } from "@/lib/assessment/config";
import { FACT_SOURCE_LABELS, lintMessages, sourceText, wordCount, type FactSource } from "@/lib/brand-scout/voice";

const empty = {
  brandName: "", website: "", handles: "", vertical: "beauty" as const,
  editorialNewsletter: false, recurringSeries: false, heavyPaid: false, activeCommunity: false, notes: "",
  contactName: "", contactRole: "", includeTestLink: false,
};
type Form = Omit<typeof empty, "vertical"> & { vertical: "beauty" | "fashion" | "food" | "wellness" | "other" };
type Row = Awaited<ReturnType<typeof listTeardowns>>[number];

function copy(text: string, label: string) {
  navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`));
}

export function BrandScoutPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listTeardowns);
  const run = useServerFn(runTeardown);
  const del = useServerFn(deleteTeardown);
  const [form, setForm] = useState<Form>(empty);
  const [active, setActive] = useState<Row | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [opener, setOpener] = useState("");

  const history = useQuery({ queryKey: ["brand-teardowns"], queryFn: () => list() });

  const loadAbout = useServerFn(getAboutJeff);
  const saveAbout = useServerFn(saveAboutJeff);
  const about = useQuery({ queryKey: ["brand-scout-about-jeff"], queryFn: () => loadAbout() });
  const [aboutDraft, setAboutDraft] = useState("");
  useEffect(() => { if (about.data) setAboutDraft(about.data.aboutJeff); }, [about.data]);
  const aboutMutation = useMutation({
    mutationFn: () => saveAbout({ data: { aboutJeff: aboutDraft } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["brand-scout-about-jeff"] }); toast.success("About Jeff saved"); },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    setSubject(active?.email_subject ?? "");
    setBody(active?.email_body ?? "");
    setOpener(active?.linkedin_opener ?? "");
  }, [active]);

  const mutation = useMutation({
    mutationFn: () => run({ data: form }),
    onSuccess: (row) => { setActive(row); qc.invalidateQueries({ queryKey: ["brand-teardowns"] }); toast.success("Teardown ready"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: (_r, id) => { if (active?.id === id) setActive(null); qc.invalidateQueries({ queryKey: ["brand-teardowns"] }); },
  });

  const flag = (k: "editorialNewsletter" | "recurringSeries" | "heavyPaid" | "activeCommunity" | "includeTestLink", label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox checked={form[k]} onCheckedChange={(v) => setForm({ ...form, [k]: v === true })} />
      {label}
    </label>
  );

  const pattern = active ? getPublisherPattern(active.pattern_id) : undefined;
  const dims = (active?.dimension_scores ?? {}) as Record<string, number>;
  const priorities = (active?.priorities ?? []) as { title: string; detail: string }[];
  const inputs = (active?.inputs ?? {}) as Record<string, unknown>;
  const facts = (Array.isArray(active?.facts_used) ? active.facts_used : []) as { fact: string; source: string }[];
  // Teardowns saved before the opener existed have none; they show the email only.
  const hasOpener = !!active?.linkedin_opener;
  const contactName = typeof inputs["contactName"] === "string" ? inputs["contactName"] : "";
  const issues = active && hasOpener
    ? lintMessages({
        opener, emailBody: body, contactName, includeTestLink: inputs["includeTestLink"] === true,
        sourceText: sourceText({ ...inputs, brandName: active.brand_name, website: active.website ?? "" }),
        // Checked against the About Jeff text the run used; older teardowns fall back to the current one.
        aboutJeff: typeof inputs["aboutJeff"] === "string" ? inputs["aboutJeff"] : about.data?.aboutJeff ?? "",
      })
    : { opener: [], email: [] };
  const warn = (list: string[]) => list.length > 0 && (
    <ul className="space-y-0.5 border-l-2 border-destructive pl-3 text-xs text-destructive">
      {list.map((m) => <li key={m}>{m}</li>)}
    </ul>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="font-serif">Brand Scout</CardTitle>
            <p className="text-sm text-muted-foreground">Enter what you can see publicly. Get a scored diagnosis, a LinkedIn opener and an email that only use what you entered.</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="bs-name">Brand name</Label>
              <Input id="bs-name" value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-contact">Contact first name (optional)</Label>
              <Input id="bs-contact" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-role">Their role and what they own (optional)</Label>
              <Textarea id="bs-role" rows={2} maxLength={1000} placeholder="Brand Marketing Lead UK&I; owns brand, not performance media" value={form.contactRole} onChange={(e) => setForm({ ...form, contactRole: e.target.value })} /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="bs-web">Website</Label>
                <Input id="bs-web" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Vertical</Label>
                <Select value={form.vertical} onValueChange={(v) => setForm({ ...form, vertical: v as Form["vertical"] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["beauty", "fashion", "food", "wellness", "other"].map((v) => (
                      <SelectItem key={v} value={v} className="capitalize">{v.charAt(0).toUpperCase() + v.slice(1)}</SelectItem>))}
                  </SelectContent>
                </Select></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="bs-handles">Social handles & reach</Label>
              <Input id="bs-handles" placeholder="IG 150k, TikTok 40k sporadic" value={form.handles} onChange={(e) => setForm({ ...form, handles: e.target.value })} /></div>
            <div className="grid gap-2 sm:grid-cols-2">
              {flag("editorialNewsletter", "Editorial newsletter")}
              {flag("recurringSeries", "Recurring series")}
              {flag("heavyPaid", "Heavy paid ads")}
              {flag("activeCommunity", "Active community")}
            </div>
            <div className="space-y-1.5"><Label htmlFor="bs-notes">What you noticed</Label>
              <Textarea id="bs-notes" rows={4} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              <p className="text-xs text-muted-foreground">The messages only state what you write here and above. Thin notes give shorter messages.</p></div>
            {flag("includeTestLink", "Include the Publisher Test link in the email")}
            <Button className="w-full" disabled={!form.brandName.trim() || mutation.isPending} onClick={() => mutation.mutate()}>
              {mutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Analyzing…</> : "Run teardown"}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="font-serif text-base">About Jeff</CardTitle>
            <p className="text-sm text-muted-foreground">The only things a message may say about you. Every run uses this, at most one line per message.</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <Label htmlFor="bs-about" className="sr-only">About Jeff</Label>
            <Textarea id="bs-about" rows={8} maxLength={4000} value={aboutDraft} disabled={!about.data?.canEdit} onChange={(e) => setAboutDraft(e.target.value)} />
            {about.data && !about.data.canEdit && <p className="text-xs text-muted-foreground">Only admins can edit this.</p>}
            {about.data?.canEdit && (
              <Button variant="outline" size="sm" disabled={aboutMutation.isPending || aboutDraft === about.data.aboutJeff} onClick={() => aboutMutation.mutate()}>
                {aboutMutation.isPending ? "Saving…" : "Save About Jeff"}
              </Button>)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="font-serif text-base">Past teardowns</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {(history.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
            {(history.data ?? []).map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 border-b border-border py-2 last:border-0">
                <button className="min-w-0 flex-1 text-left text-sm hover:underline" onClick={() => setActive(r)}>
                  <span className="font-medium">{r.brand_name}</span>
                  <span className="text-muted-foreground"> · {r.overall_score} · {getPublisherPattern(r.pattern_id)?.name ?? r.pattern_id}</span>
                </button>
                <Button size="icon" variant="ghost" aria-label="Delete teardown" onClick={() => remove.mutate(r.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-6 p-6">
          {!active ? <p className="text-sm text-muted-foreground">Run a teardown or open a past one to see results here.</p> : (
            <>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{active.brand_name}</p>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="font-serif text-5xl">{active.overall_score}</span>
                  <span className="text-sm text-muted-foreground">Estimated Publisher Index</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
                {CATEGORIES.map((c) => (
                  <div key={c.id}>
                    <div className="flex justify-between text-xs"><span>{c.label}</span><span>{dims[c.id] ?? 0}</span></div>
                    <div className="mt-1 h-1.5 bg-muted"><div className="h-full bg-primary" style={{ width: `${dims[c.id] ?? 0}%` }} /></div>
                  </div>))}
              </div>
              <div>
                <p className="font-serif text-lg">{pattern?.name ?? active.pattern_id}</p>
                <p className="text-sm text-muted-foreground">{active.pattern_reason}</p>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">Top 90-day priorities</p>
                {priorities.map((p, i) => (
                  <div key={i} className="text-sm"><span className="font-medium">{i + 1}. {p.title}</span> — {p.detail}</div>))}
              </div>
              {hasOpener && (
                <div className="space-y-3 border-t border-border pt-4">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="bs-opener">LinkedIn opener{contactName ? ` to ${contactName}` : ""} <span className="font-normal text-muted-foreground">· {wordCount(opener)} words</span></Label>
                    <Button size="sm" variant="outline" onClick={() => copy(opener, "Opener")}><Copy className="mr-1 h-3.5 w-3.5" />Copy</Button></div>
                  <Textarea id="bs-opener" rows={6} value={opener} onChange={(e) => setOpener(e.target.value)} />
                  {warn(issues.opener)}
                  <div>
                    <p className="text-sm font-medium">Facts used</p>
                    {facts.length === 0 ? <p className="text-sm text-muted-foreground">None listed.</p> : (
                      <ul className="mt-1 space-y-1 text-sm">
                        {facts.map((f, i) => (
                          <li key={i}>{f.fact} <span className="text-muted-foreground">· {FACT_SOURCE_LABELS[f.source as FactSource] ?? f.source}</span></li>))}
                      </ul>)}
                  </div>
                </div>
              )}
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center justify-between"><Label htmlFor="bs-subj">Email subject</Label>
                  <Button size="sm" variant="outline" onClick={() => copy(subject, "Subject")}><Copy className="mr-1 h-3.5 w-3.5" />Copy</Button></div>
                <Input id="bs-subj" value={subject} onChange={(e) => setSubject(e.target.value)} />
                <div className="flex items-center justify-between"><Label htmlFor="bs-body">Email body <span className="font-normal text-muted-foreground">· {wordCount(body)} words</span></Label>
                  <Button size="sm" variant="outline" onClick={() => copy(body, "Email")}><Copy className="mr-1 h-3.5 w-3.5" />Copy</Button></div>
                <Textarea id="bs-body" rows={14} value={body} onChange={(e) => setBody(e.target.value)} />
                {warn(issues.email)}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
