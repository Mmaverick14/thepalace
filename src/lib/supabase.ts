import { createClient, FunctionsHttpError } from "@supabase/supabase-js";

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

/** Zavolá Edge Function a vrátí českou chybovou hlášku, nebo null. */
export async function sendDiscord(body: Record<string, unknown>): Promise<string | null> {
  const { error } = await supabase.functions.invoke("discord", { body });
  if (!error) return null;
  if (error instanceof FunctionsHttpError) {
    const data = await error.context.json().catch(() => null);
    if (data?.error) return data.error;
  }
  return "Spojení se serverem selhalo. Zkuste to znovu.";
}
