-- The Palace NightClub – základní schéma (spusť v novém Supabase projektu)

-- ===== TABULKY =====
create table public.positions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  level int not null default 0,
  is_system boolean not null default false
);
create table public.permissions (
  key text primary key,
  kind text not null check (kind in ('view','write')),
  label text not null
);
create table public.position_permissions (
  position_id uuid references public.positions on delete cascade,
  permission text references public.permissions on delete cascade,
  primary key (position_id, permission)
);
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  position_id uuid references public.positions on delete restrict,
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.webhooks (
  kind text primary key check (kind in ('absence','announcement','sales','stock','reservation')),
  url text not null check (url ~ '^https://(ptb\.|canary\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+(\?thread_id=[0-9]+)?$')
);
create table public.employee_webhooks (
  profile_id uuid primary key references public.profiles on delete cascade,
  url text not null check (url ~ '^https://(ptb\.|canary\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+(\?thread_id=[0-9]+)?$'),
  channel_note text
);
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null, description text,
  starts_at timestamptz not null,
  published boolean not null default true
);
create table public.offers (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('drink','vip','sluzba')),
  name text not null, description text,
  price numeric(12,2) not null check (price >= 0),
  published boolean not null default true,
  sort int not null default 0
);
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('stul','vip','event')),
  name text not null check (char_length(name) between 2 and 80),
  contact text not null check (char_length(contact) between 3 and 80),
  reserved_for timestamptz not null,
  guests int not null check (guests between 1 and 50),
  note text check (char_length(note) <= 500),
  status text not null default 'nova' check (status in ('nova','potvrzena','zamitnuta')),
  created_at timestamptz not null default now()
);
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('nabor','zmena','info')),
  title text not null, body text not null,
  created_by uuid not null default auth.uid() references public.profiles,
  created_at timestamptz not null default now(),
  discord_sent_at timestamptz
);
create table public.absences (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references public.profiles,
  reason text not null, note text,
  date_from date not null, date_to date not null check (date_to >= date_from),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  discord_sent_at timestamptz
);
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  sold_on date not null default current_date,
  category text not null, amount numeric(12,2) not null check (amount > 0),
  note text,
  created_by uuid not null default auth.uid() references public.profiles,
  created_at timestamptz not null default now(),
  discord_sent_at timestamptz
);
create table public.stock_items (
  id uuid primary key default gen_random_uuid(),
  name text not null unique, category text, unit text not null default 'ks',
  quantity numeric(12,2) not null default 0 check (quantity >= 0),
  min_quantity numeric(12,2) not null default 0
);
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.stock_items on delete restrict,
  type text not null check (type in ('in','out','inventory')),
  amount numeric(12,2) not null check (amount >= 0),
  new_quantity numeric(12,2),
  note text,
  created_by uuid not null default auth.uid() references public.profiles,
  created_at timestamptz not null default now(),
  discord_sent_at timestamptz
);
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  employee_id uuid not null references public.profiles,
  issued_on date not null default current_date,
  description text not null,
  items jsonb not null,  -- [{"name":"Směna","qty":2,"price":500}]
  total numeric(12,2) not null default 0,
  document_url text check (document_url ~ '^https://'),
  created_by uuid not null default auth.uid() references public.profiles,
  created_at timestamptz not null default now(),
  discord_sent_at timestamptz
);

-- ===== FUNKCE =====
create function public.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;
create function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles pr
    join public.position_permissions pp on pp.position_id = pr.position_id
    where pr.id = auth.uid() and pr.active and pp.permission = p);
$$;
create function public.my_permissions() returns setof text
language sql stable security definer set search_path = '' as $$
  select pp.permission from public.profiles pr
  join public.position_permissions pp on pp.position_id = pr.position_id
  where pr.id = auth.uid() and pr.active;
$$;

-- Nový účet = neaktivní Nováček, dokud ho vedení neschválí
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, position_id)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email),
          (select id from public.positions where name = 'Nováček'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Pozici a aktivaci smí měnit jen správa rolí, a ne sama sobě
create function public.guard_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null
     and (new.position_id is distinct from old.position_id or new.active <> old.active)
     and (not public.has_perm('roles.manage') or old.id = auth.uid()) then
    raise exception 'Nemáte oprávnění měnit tuto pozici nebo aktivaci.';
  end if;
  return new;
end $$;
create trigger guard_profile before update on public.profiles
  for each row execute function public.guard_profile();

-- Systémovou pozici (Vedení) nelze z webu upravit ani smazat
create function public.guard_system() returns trigger
language plpgsql set search_path = '' as $$
declare sys boolean;
begin
  if tg_table_name = 'positions' then sys := old.is_system;
  else select is_system into sys from public.positions where id = old.position_id;
  end if;
  if auth.uid() is not null and sys then
    raise exception 'Systémovou pozici nelze měnit.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger guard_pos before update or delete on public.positions
  for each row execute function public.guard_system();
create trigger guard_perm before update or delete on public.position_permissions
  for each row execute function public.guard_system();

-- Pohyb skladu: zamkne položku a přepočítá stav
create function public.apply_movement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare q numeric;
begin
  select quantity into q from public.stock_items where id = new.item_id for update;
  q := case new.type when 'in' then q + new.amount
                     when 'out' then q - new.amount
                     else new.amount end;
  if q < 0 then raise exception 'Na skladě není dostatečné množství.'; end if;
  update public.stock_items set quantity = q where id = new.item_id;
  new.new_quantity := q;
  new.discord_sent_at := null;
  return new;
end $$;
create trigger apply_movement before insert on public.stock_movements
  for each row execute function public.apply_movement();

-- Součet faktury počítá databáze
create function public.invoice_total() returns trigger
language plpgsql set search_path = '' as $$
begin
  select sum((i->>'qty')::numeric * (i->>'price')::numeric) into new.total
  from jsonb_array_elements(new.items) i;
  if new.total is null or new.total < 0 then raise exception 'Neplatné položky faktury.'; end if;
  return new;
end $$;
create trigger invoice_total before insert or update of items, total on public.invoices
  for each row execute function public.invoice_total();

-- ===== RLS =====
do $$ declare t text; begin
  foreach t in array array['positions','permissions','position_permissions','profiles','webhooks',
    'employee_webhooks','events','offers','reservations','announcements','absences','sales',
    'stock_items','stock_movements','invoices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant select on public.events, public.offers to anon;
-- Množství na skladě se mění pouze pohybem
revoke insert, update on public.stock_items from authenticated;
grant insert (name, category, unit, min_quantity),
      update (name, category, unit, min_quantity) on public.stock_items to authenticated;
revoke execute on function public.has_perm(text), public.is_active(), public.my_permissions() from public, anon;
grant execute on function public.has_perm(text), public.is_active(), public.my_permissions() to authenticated, service_role;

create policy r on public.positions for select to authenticated using (true);
create policy w on public.positions for all to authenticated using (has_perm('roles.manage')) with check (has_perm('roles.manage') and not is_system);
create policy r on public.permissions for select to authenticated using (true);
create policy r on public.position_permissions for select to authenticated using (true);
create policy w on public.position_permissions for all to authenticated using (has_perm('roles.manage')) with check (has_perm('roles.manage'));

create policy r on public.profiles for select to authenticated using (id = auth.uid() or has_perm('employees.view') or has_perm('invoices.write') or has_perm('absences.view_all'));
create policy u on public.profiles for update to authenticated using (has_perm('employees.write')) with check (has_perm('employees.write'));

create policy w on public.webhooks for all to authenticated using (has_perm('webhooks.manage')) with check (has_perm('webhooks.manage'));
create policy w on public.employee_webhooks for all to authenticated using (has_perm('webhooks.manage')) with check (has_perm('webhooks.manage'));

create policy pub on public.events for select to anon using (published);
create policy r on public.events for select to authenticated using (published or has_perm('content.manage'));
create policy w on public.events for all to authenticated using (has_perm('content.manage')) with check (has_perm('content.manage'));
create policy pub on public.offers for select to anon using (published);
create policy r on public.offers for select to authenticated using (published or has_perm('content.manage'));
create policy w on public.offers for all to authenticated using (has_perm('content.manage')) with check (has_perm('content.manage'));

-- Rezervace od veřejnosti vkládá pouze Edge Function
create policy r on public.reservations for select to authenticated using (has_perm('reservations.view'));
create policy u on public.reservations for update to authenticated using (has_perm('reservations.write')) with check (has_perm('reservations.write'));

create policy r on public.announcements for select to authenticated using (has_perm('board.view') or has_perm('board.write'));
create policy w on public.announcements for all to authenticated using (has_perm('board.write')) with check (has_perm('board.write'));

create policy r on public.absences for select to authenticated using ((created_by = auth.uid() and is_active()) or has_perm('absences.view_all'));
create policy i on public.absences for insert to authenticated with check (created_by = auth.uid() and status = 'pending' and has_perm('absences.write'));
create policy u on public.absences for update to authenticated using (has_perm('absences.approve')) with check (has_perm('absences.approve'));

create policy r on public.sales for select to authenticated using ((created_by = auth.uid() and is_active()) or has_perm('sales.view'));
create policy i on public.sales for insert to authenticated with check (created_by = auth.uid() and has_perm('sales.write'));
create policy d on public.sales for delete to authenticated using (has_perm('roles.manage'));

create policy r on public.stock_items for select to authenticated using (has_perm('stock.view') or has_perm('stock.write'));
create policy w on public.stock_items for all to authenticated using (has_perm('stock.write')) with check (has_perm('stock.write'));
create policy r on public.stock_movements for select to authenticated using (has_perm('stock.view') or has_perm('stock.write'));
create policy i on public.stock_movements for insert to authenticated with check (created_by = auth.uid() and has_perm('stock.write'));

create policy r on public.invoices for select to authenticated using ((employee_id = auth.uid() and is_active()) or has_perm('invoices.view'));
create policy i on public.invoices for insert to authenticated with check (created_by = auth.uid() and has_perm('invoices.write'));

-- ===== VÝCHOZÍ DATA =====
insert into public.permissions (key, kind, label) values
 ('dashboard.view','view','Dashboard'), ('sales.view','view','Přehled tržeb'),
 ('stock.view','view','Sklad'), ('employees.view','view','Zaměstnanci'),
 ('invoices.view','view','Všechny faktury'), ('board.view','view','Nástěnka'),
 ('absences.view_all','view','Všechny omluvenky'), ('reservations.view','view','Rezervace'),
 ('roles.manage','write','Správa pozic a oprávnění'), ('webhooks.manage','write','Správa webhooků'),
 ('content.manage','write','Eventy a nabídka'), ('board.write','write','Psát oznámení'),
 ('absences.write','write','Podávat omluvenky'), ('absences.approve','write','Schvalovat omluvenky'),
 ('sales.write','write','Zapisovat tržby'), ('stock.write','write','Upravovat sklad'),
 ('invoices.write','write','Vystavovat a odesílat faktury'), ('employees.write','write','Upravovat zaměstnance'),
 ('reservations.write','write','Vyřizovat rezervace');

insert into public.positions (name, level, is_system) values
 ('Vedení',100,true), ('Manažer',80,false), ('Barman',40,false), ('Ochranka',40,false), ('Nováček',10,false);

insert into public.position_permissions
select p.id, k.key from public.positions p join public.permissions k on
  p.name = 'Vedení'
  or (p.name = 'Manažer' and k.key not in ('roles.manage','webhooks.manage'))
  or (p.name = 'Barman' and k.key in ('board.view','absences.write','sales.write','stock.view','stock.write'))
  or (p.name = 'Ochranka' and k.key in ('board.view','absences.write','reservations.view'))
  or (p.name = 'Nováček' and k.key in ('board.view','absences.write'));
