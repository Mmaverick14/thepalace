// Údaje z NOVÉHO projektu pro The Palace
const SUPABASE_URL = "https://cufbeahjechwpyvldztr.supabase.co";
const SUPABASE_KEY = "sb_publishable_DDA3iGZJldfyhXLAAo8IQQ_BwuGPPY4"; // nikdy sb_secret_

class FunctionsHttpError extends Error {
  constructor(public readonly context: Response) {
    super(`Edge Function request failed with status ${context.status}`);
    this.name = "FunctionsHttpError";
  }
}

export const supabase = {
  functions: {
    async invoke(name: string, { body }: { body: Record<string, unknown> }) {
      try {
        const response = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
          },
          body: JSON.stringify(body),
        });
        return { error: response.ok ? null : new FunctionsHttpError(response) };
      } catch (error) {
        return { error };
      }
    },
  },
};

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