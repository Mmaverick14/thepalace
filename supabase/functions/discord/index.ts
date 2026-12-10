import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SECRET = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"];
const PUBLIC = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")!)["default"];
const admin = createClient(URL_, SECRET);

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: cors });
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Field = [string, unknown];
const cut = (v: unknown, n: number) => String(v || "—").slice(0, n);
const money = (n: unknown) => `${Number(n).toLocaleString("cs-CZ")} $`;
const day = (d: string) => new Date(d).toLocaleDateString("cs-CZ", { timeZone: "Europe/Prague" });

async function post(url: string, title: string, fields: Field[], description?: string) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      allowed_mentions: { parse: [] },
      embeds: [{
        title: cut(title, 256),
        description: description?.slice(0, 3500),
        color: 0xc9a227,
        fields: fields.map(([name, value]) => ({ name, value: cut(value, 300), inline: true })),
        footer: { text: "The Palace NightClub" },
        timestamp: new Date().toISOString(),
      }],
    }),
  });
  if (!res.ok) throw new HttpError(502, `Discord odmítl zprávu (${res.status}).`);
}

async function hook(kind: string): Promise<string> {
  const { data } = await admin.from("webhooks").select("url").eq("kind", kind).maybeSingle();
  if (!data) throw new HttpError(400, "Webhook pro tuto sekci není nastaven.");
  return data.url;
}

async function reservation(b: Record<string, unknown>) {
  if (b.website) return reply({ ok: true }); // honeypot proti botům
  const row = {
    type: String(b.kind), name: String(b.name ?? "").trim(),
    contact: String(b.contact ?? "").trim(), reserved_for: String(b.reserved_for),
    guests: Number(b.guests), note: String(b.note ?? "").trim(),
  };
  if (!(Date.parse(row.reserved_for) > Date.now())) throw new HttpError(400, "Zvolte budoucí termín.");

  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const recent = () => admin.from("reservations")
    .select("*", { count: "exact", head: true }).gte("created_at", since);
  const [all, mine] = await Promise.all([recent(), recent().eq("contact", row.contact)]);
  if ((all.count ?? 0) >= 20 || (mine.count ?? 0) >= 2) {
    throw new HttpError(429, "Příliš mnoho rezervací. Zkuste to za chvíli.");
  }

  const { error } = await admin.from("reservations").insert(row);
  if (error) throw new HttpError(400, "Zkontrolujte vyplněné údaje.");

  // Rezervace je uložená i tehdy, když Discord selže
  try {
    await post(await hook("reservation"), "🥂 Nová rezervace", [
      ["Typ", row.type], ["Jméno", row.name], ["Kontakt", row.contact],
      ["Termín", new Date(row.reserved_for).toLocaleString("cs-CZ", { timeZone: "Europe/Prague" })],
      ["Hostů", row.guests], ["Poznámka", row.note],
    ]);
  } catch (e) { console.error(e); }
  return reply({ ok: true });
}

// typ -> tabulka, potřebné oprávnění
const TYPES: Record<string, [string, string]> = {
  absence: ["absences", "absences.write"],
  announcement: ["announcements", "board.write"],
  sale: ["sales", "sales.write"],
  stock: ["stock_movements", "stock.write"],
  invoice: ["invoices", "invoices.write"],
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    if (body.type === "reservation") return await reservation(body);

    const token = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) throw new HttpError(401, "Nejste přihlášeni.");
    const asUser = createClient(URL_, PUBLIC, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const can = async (p: string) => (await asUser.rpc("has_perm", { p })).data === true;
    const nameOf = async (id: string) =>
      (await admin.from("profiles").select("full_name").eq("id", id).single()).data?.full_name;

    if (body.type === "sales_report") {
      if (!(await can("sales.view"))) throw new HttpError(403, "Nemáte oprávnění.");
      const { data, error } = await admin.from("sales").select("category, amount")
        .gte("sold_on", body.from).lte("sold_on", body.to).limit(1000);
      if (error) throw new HttpError(400, "Neplatné období.");
      if (data.length === 1000) throw new HttpError(400, "Zvolte kratší období.");
      const sums: Record<string, number> = {};
      for (const s of data) sums[s.category] = (sums[s.category] ?? 0) + Number(s.amount);
      const total = data.reduce((a, s) => a + Number(s.amount), 0);
      await post(await hook("sales"), `📊 Report tržeb ${day(body.from)} – ${day(body.to)}`, [
        ["Celkem", money(total)], ["Počet záznamů", data.length],
        ...Object.entries(sums).slice(0, 20).map(([k, v]): Field => [k, money(v)]),
      ]);
      return reply({ ok: true });
    }

    const cfg = TYPES[body.type];
    if (!cfg) throw new HttpError(400, "Neznámý typ zprávy.");
    const [table, perm] = cfg;
    if (!(await can(perm))) throw new HttpError(403, "Nemáte oprávnění.");

    const { data: r } = await admin.from(table).select("*").eq("id", body.id).maybeSingle();
    if (!r) throw new HttpError(404, "Záznam nenalezen.");
    if (body.type !== "invoice" && body.type !== "announcement" && r.created_by !== user.id) {
      throw new HttpError(403, "Můžete odeslat jen vlastní záznam.");
    }

    let url: string, title: string, fields: Field[], text: string | undefined;
    const author = await nameOf(r.created_by);
    if (body.type === "invoice") {
      const { data: w } = await admin.from("employee_webhooks")
        .select("url").eq("profile_id", r.employee_id).maybeSingle();
      if (!w) throw new HttpError(400, "Zaměstnanec nemá nastavený webhook.");
      url = w.url;
      title = `🧾 Faktura č. ${r.number}`;
      text = r.description + "\n\n" + r.items
        .map((i: { name: string; qty: number; price: number }) => `• ${i.name} — ${i.qty} × ${money(i.price)}`)
        .join("\n");
      fields = [["Pro", await nameOf(r.employee_id)], ["Částka", money(r.total)],
        ["Datum", day(r.issued_on)], ["Vystavil", author], ["Doklad", r.document_url]];
    } else if (body.type === "absence") {
      url = await hook("absence");
      title = "📅 Nová omluvenka";
      fields = [["Zaměstnanec", author], ["Od", day(r.date_from)], ["Do", day(r.date_to)],
        ["Důvod", r.reason], ["Poznámka", r.note]];
    } else if (body.type === "announcement") {
      url = await hook("announcement");
      title = `📢 ${r.title}`;
      text = r.body;
      fields = [["Kategorie", r.category], ["Autor", author]];
    } else if (body.type === "sale") {
      url = await hook("sales");
      title = "💰 Zapsaná tržba";
      fields = [["Částka", money(r.amount)], ["Kategorie", r.category],
        ["Datum", day(r.sold_on)], ["Zapsal", author], ["Poznámka", r.note]];
    } else {
      url = await hook("stock");
      const { data: item } = await admin.from("stock_items").select("name, unit").eq("id", r.item_id).single();
      const labels: Record<string, string> = { in: "Naskladnění", out: "Vyskladnění", inventory: "Inventura" };
      title = `📦 ${labels[r.type]}: ${item?.name}`;
      fields = [["Množství", `${r.amount} ${item?.unit}`], ["Nový stav", `${r.new_quantity} ${item?.unit}`],
        ["Provedl", author], ["Poznámka", r.note]];
    }

    // Nejdřív záznam zamluvíme, aby se neodeslal dvakrát
    const { data: claimed } = await admin.from(table)
      .update({ discord_sent_at: new Date().toISOString() })
      .eq("id", r.id).is("discord_sent_at", null).select("id");
    if (!claimed?.length) throw new HttpError(409, "Už bylo odesláno.");
    try {
      await post(url, title, fields, text);
    } catch (e) {
      await admin.from(table).update({ discord_sent_at: null }).eq("id", r.id);
      throw e;
    }
    return reply({ ok: true });
  } catch (e) {
    if (e instanceof HttpError) return reply({ error: e.message }, e.status);
    console.error(e);
    return reply({ error: "Chyba serveru." }, 500);
  }
});
