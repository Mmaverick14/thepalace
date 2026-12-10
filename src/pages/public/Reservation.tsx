import { useState, type FormEvent } from "react";
import { sendDiscord } from "../../lib/supabase";

export default function Reservation() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form));
    setBusy(true);
    setMsg(null);
    const error = await sendDiscord({
      ...f,
      type: "reservation",
      reserved_for: new Date(String(f.reserved_for)).toISOString(),
    });
    setBusy(false);
    setMsg({ ok: !error, text: error ?? "Rezervaci jsme přijali. Potvrzení vám pošleme na uvedený kontakt." });
    if (!error) form.reset();
  }

  return (
    <section id="rezervace" className="mx-auto max-w-xl">
      <h2 className="text-3xl">Rezervace</h2>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label>Co rezervujete
          <select name="kind" className="field">
            <option value="stul">Stůl</option>
            <option value="vip">VIP salonek</option>
            <option value="event">Soukromou akci</option>
          </select>
        </label>
        <label>Počet hostů
          <input name="guests" type="number" min={1} max={50} defaultValue={2} required className="field" />
        </label>
        <label>Jméno
          <input name="name" minLength={2} maxLength={80} required className="field" />
        </label>
        <label>Telefon nebo Discord
          <input name="contact" minLength={3} maxLength={80} required className="field" />
        </label>
        <label className="sm:col-span-2">Datum a čas
          <input name="reserved_for" type="datetime-local" required className="field" />
        </label>
        <label className="sm:col-span-2">Poznámka
          <textarea name="note" maxLength={500} rows={3} className="field" />
        </label>
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        <button disabled={busy} className="btn sm:col-span-2">{busy ? "Odesílám…" : "Odeslat rezervaci"}</button>
      </form>
      {msg && <p role="status" className={`mt-4 ${msg.ok ? "text-gold" : "text-red-400"}`}>{msg.text}</p>}
    </section>
  );
}
