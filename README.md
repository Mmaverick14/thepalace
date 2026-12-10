# The Palace NightClub – architektura a zapojení

## Stack
React + Vite + TypeScript + Tailwind CSS + supabase-js, Supabase (Auth, PostgreSQL, RLS, Edge Functions).

```
palace/
├── supabase/
│   ├── config.toml
│   ├── migrations/001_init.sql
│   └── functions/discord/index.ts
└── src/                      (další část)
    ├── lib/                  supabase klient, oprávnění
    ├── pages/public/         úvod, nabídka, rezervace, přihlášení
    └── pages/portal/         nástěnka, omluvenky, tržby, sklad, faktury, správa
```

**Tok na Discord:** web uloží záznam do DB → zavolá funkci `discord` jen s typem a ID → funkce ověří oprávnění, sama sestaví embed z databáze a odešle ho. Adresy webhooků se tak k běžným zaměstnancům nedostanou.

## Zapojení
1. Založ **nový** projekt na supabase.com.
2. SQL Editor → vlož celý `001_init.sql` → Run.
3. Authentication → v nastavení přihlašování **vypni veřejnou registraci**.
4. Authentication → Users → Add user (tvůj e-mail a heslo).
5. V SQL Editoru ze sebe udělej Vedení:
```sql
update public.profiles
set active = true,
    position_id = (select id from public.positions where name = 'Vedení')
where id = (select id from auth.users where email = 'tvuj@email.cz');
```
6. V Settings → API Keys vytvoř (pokud chybí) **publishable** a **secret** klíče.
7. Do `supabase/config.toml` (po `supabase init`) přidej:
```toml
[functions.discord]
verify_jwt = false
```
Funkce si přihlášení ověřuje sama; rezervace je veřejná.

8. Nasazení funkce:
```bash
npx supabase login
npx supabase link --project-ref TVOJE_REF
npx supabase functions deploy discord
npx supabase secrets set ALLOWED_ORIGIN=https://tvoje-domena.cz
```
`ALLOWED_ORIGIN` nastav až po nasazení webu.

## Volání funkce z webu
| Tělo požadavku | Co udělá |
|---|---|
| `{type:"reservation", kind, name, contact, reserved_for, guests, note}` (`kind`: `stul`, `vip`, `event`) | uloží rezervaci a pošle ji na Discord |
| `{type:"absence" \| "announcement" \| "sale" \| "stock" \| "invoice", id}` | odešle uložený záznam |
| `{type:"sales_report", from, to}` | souhrnný report tržeb |

## Poznámky
- Kdo má právo „Správa pozic a oprávnění“, může si přidělit cokoliv. Dávej ho jen vedení.
- Webhook URL pro vlákno: přidej `?thread_id=ID` na konec.

## Spuštění webu
Potřebuješ Node.js 20 nebo novější.
```bash
cp .env.example .env     # doplň URL projektu a publishable klíč
npm install
npm run dev              # http://localhost:5173
```
Produkční verze: `npm run build`, nahraj složku `dist`. Na hostingu nastav obě proměnné `VITE_...` a přesměrování všech cest na `index.html` (SPA rewrite).

Webhook pro rezervace zatím vlož přes SQL Editor:
```sql
insert into public.webhooks (kind, url)
values ('reservation', 'https://discord.com/api/webhooks/ID/TOKEN');
```
Ukázkový event a položka nabídky:
```sql
insert into public.events (title, description, starts_at)
values ('Zlatá noc', 'DJ, welcome drink a VIP program.', now() + interval '7 days');
insert into public.offers (category, name, price) values ('vip', 'Královský stůl', 5000);
```
