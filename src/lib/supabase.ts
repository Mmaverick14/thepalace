import { createClient, FunctionsHttpError } from "@supabase/supabase-js";

// Údaje z NOVÉHO projektu pro The Palace
const SUPABASE_URL = "https://cufbeahjechwpyvldztr.supabase.co";
const SUPABASE_KEY = "sb_publishable_DDA3iGZJldfyhXLAAo8IQQ_BwuGPPY4"; // nikdy sb_secret_

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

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
