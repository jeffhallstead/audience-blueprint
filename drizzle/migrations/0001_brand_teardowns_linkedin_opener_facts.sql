ALTER TABLE public.brand_teardowns ADD COLUMN IF NOT EXISTS linkedin_opener text;
ALTER TABLE public.brand_teardowns ADD COLUMN IF NOT EXISTS facts_used jsonb NOT NULL DEFAULT '[]'::jsonb;