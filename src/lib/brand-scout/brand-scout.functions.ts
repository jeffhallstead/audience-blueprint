import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

import { intake } from "./intake";

export type Ctx = { supabase: any; userId: string };
export async function requireStaff({ supabase, userId }: Ctx) {
  const [a, b] = await Promise.all([
    supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    supabase.rpc("has_role", { _user_id: userId, _role: "analyst" }),
  ]);
  if (!a.data && !b.data) throw new Error("Forbidden");
}

export const listTeardowns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireStaff(context as Ctx);
    const { data, error } = await context.supabase
      .from("brand_teardowns").select("*").order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const deleteTeardown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await requireStaff(context as Ctx);
    const { error } = await context.supabase.from("brand_teardowns").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const runTeardown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => intake.parse(i))
  .handler(async ({ data, context }) => {
    await requireStaff(context as Ctx);
    const { generateTeardown } = await import("./engine");
    return generateTeardown(data, context.supabase, context.userId);
  });

export const getAboutJeff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireStaff(context as Ctx);
    const [{ loadAboutJeff }, admin] = await Promise.all([
      import("./engine"),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
    ]);
    return { aboutJeff: await loadAboutJeff(context.supabase), canEdit: admin.data === true };
  });

export const saveAboutJeff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ aboutJeff: z.string().trim().max(4000) }).parse(i))
  .handler(async ({ data, context }) => {
    // Row-level security lets only admins update this row; no row back means the caller is not one.
    const { data: rows, error } = await context.supabase.from("brand_scout_settings")
      .update({ about_jeff: data.aboutJeff, updated_by: context.userId, updated_at: new Date().toISOString() })
      .eq("id", true).select("about_jeff");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("Only admins can edit About Jeff.");
    return { aboutJeff: data.aboutJeff };
  });
