CREATE TABLE public.brand_scout_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  about_jeff text NOT NULL DEFAULT '',
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.brand_scout_settings TO authenticated;
GRANT ALL ON public.brand_scout_settings TO service_role;
ALTER TABLE public.brand_scout_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read brand scout settings" ON public.brand_scout_settings FOR SELECT TO authenticated
USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'analyst'));
CREATE POLICY "Admins update brand scout settings" ON public.brand_scout_settings FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

INSERT INTO public.brand_scout_settings (id, about_jeff) VALUES (true,
'- Writes The Branded Entertainment Brief, a weekly newsletter on how brands invest in entertainment.
- Helps consumer brands build content strategies around branded entertainment, and designs and installs in-house media engines (AI workflows, content databases, production pipelines).
- Worked with Robin Wright to create and launch Pillow Talk, a YouTube series that extended the mission of Pour Les Femmes, the fashion brand she co-founded.
- Based in Los Angeles.');