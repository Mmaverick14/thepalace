import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import Reservation from "./Reservation";

// Otevírací dobu si uprav tady
const HOURS = [
  ["Středa a čtvrtek", "20:00 – 02:00"],
  ["Pátek a sobota", "21:00 – 05:00"],
  ["Neděle až úterý", "Zavřeno"],
];
const CATEGORIES = [["drink", "Drinky"], ["vip", "VIP balíčky"], ["sluzba", "Služby"]];

type Event = { id: string; title: string; description: string | null; starts_at: string };
type Offer = { id: string; category: string; name: string; description: string | null; price: number };

export default function Home() {
  const [events, setEvents] = useState<Event[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    supabase.from("events").select("*").eq("published", true)
      .gte("starts_at", new Date().toISOString()).order("starts_at").limit(6)
      .then(({ data, error }) => { setEvents(data ?? []); if (error) setFailed(true); });
    supabase.from("offers").select("*").eq("published", true).order("sort").order("name")
      .then(({ data, error }) => { setOffers(data ?? []); if (error) setFailed(true); });
  }, []);

  return (
    <>
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4">
        <a href="#" className="font-display text-xl text-gold">The Palace</a>
        <nav className="flex flex-wrap gap-5 text-smoke">
          <a href="#akce">Akce</a>
          <a href="#nabidka">Nabídka</a>
          <a href="#rezervace">Rezervace</a>
          <Link to="/prihlaseni">Pro zaměstnance</Link>
        </nav>
      </header>

      <section className="px-5 pt-6">
        <div className="arch mx-auto flex min-h-[34rem] max-w-2xl flex-col items-center justify-end px-6 pb-14 text-center">
          <h1 className="text-5xl leading-none sm:text-7xl">The Palace<br />NightClub</h1>
          <p className="mt-6 max-w-sm text-smoke">Za sametovým lanem začíná noc se zlatým leskem, hlubokým basem a stolem, který čeká jen na vás.</p>
          <a href="#rezervace" className="btn mt-8">Rezervovat stůl</a>
        </div>
      </section>

      <main className="mx-auto max-w-5xl space-y-24 px-5 py-20">
        {failed && <p role="alert">Program a nabídku se nepodařilo načíst. Obnovte prosím stránku.</p>}

        <section aria-label="Otevírací doba">
          <h2 className="text-3xl">Otevírací doba</h2>
          <dl className="mt-6 grid gap-6 sm:grid-cols-3">
            {HOURS.map(([d, h]) => (
              <div key={d} className="border-t border-gold pt-3">
                <dt className="text-smoke">{d}</dt>
                <dd className="font-display text-2xl">{h}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="akce">
          <h2 className="text-3xl">Plánované akce</h2>
          {!events.length && <p className="mt-4 text-smoke">Další program brzy zveřejníme.</p>}
          <ul className="mt-4">
            {events.map((e) => (
              <li key={e.id} className="grid gap-2 border-b border-line py-5 sm:grid-cols-[11rem_1fr]">
                <time className="text-gold">{new Date(e.starts_at).toLocaleString("cs-CZ", { dateStyle: "medium", timeStyle: "short" })}</time>
                <div>
                  <h3 className="text-2xl">{e.title}</h3>
                  <p className="text-smoke">{e.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section id="nabidka">
          <h2 className="text-3xl">Nabídka</h2>
          {!offers.length && <p className="mt-4 text-smoke">Nabídku právě připravujeme.</p>}
          <div className="mt-6 grid gap-10 md:grid-cols-3">
            {CATEGORIES.map(([key, label]) => {
              const list = offers.filter((o) => o.category === key);
              return list.length > 0 && (
                <div key={key}>
                  <h3 className="text-2xl text-gold">{label}</h3>
                  {list.map((o) => (
                    <div key={o.id} className="border-b border-line py-3">
                      <div className="flex justify-between gap-4">
                        <span>{o.name}</span>
                        <span className="whitespace-nowrap">{Number(o.price).toLocaleString("cs-CZ")} $</span>
                      </div>
                      <p className="text-sm text-smoke">{o.description}</p>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </section>

        <Reservation />
      </main>
      <footer className="border-t border-line py-8 text-center text-smoke">The Palace NightClub</footer>
    </>
  );
}
