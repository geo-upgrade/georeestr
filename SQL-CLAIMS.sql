-- ГЕО-РЕЕСТР · SQL-CLAIMS.sql · 03.12.2026
-- Подтверждение владения компаниями + правки карточек через модерацию.
-- Выполнить ОДИН РАЗ в Supabase SQL Editor. Защищено от повторного запуска.

-- ============================================================
-- 0. Починка избранного: company_id был uuid, а у Топ-160 — текстовые id
-- ============================================================
alter table georeestr_fav alter column company_id type text using company_id::text;

-- ============================================================
-- 1. Заявки на подтверждение владения компанией
-- ============================================================
create table if not exists georeestr_claims (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  company_id text not null,
  company_name text,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  contact_name text,
  phone text,
  website text,
  role text not null default 'owner' check (role in ('owner','employee','agency')),
  message text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  note text,
  reviewed_at timestamptz
);
alter table georeestr_claims enable row level security;

-- читать: только свой заявитель и админы (контакты не публичны)
drop policy if exists georeestr_claims_read on georeestr_claims;
create policy georeestr_claims_read on georeestr_claims
  for select to authenticated
  using (user_id = auth.uid()
    or (select user_id from admins where user_id = auth.uid() limit 1) is not null);

drop policy if exists georeestr_claims_insert on georeestr_claims;
create policy georeestr_claims_insert on georeestr_claims
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists georeestr_claims_admin_update on georeestr_claims;
create policy georeestr_claims_admin_update on georeestr_claims
  for update to authenticated
  using ((select user_id from admins where user_id = auth.uid() limit 1) is not null);

-- одна заявка в обработке на пару (компания, email); на компанию — ровно один подтверждённый владелец
create unique index if not exists georeestr_claims_one_pending
  on georeestr_claims (company_id, email) where status = 'pending';
create unique index if not exists georeestr_claims_one_owner
  on georeestr_claims (company_id) where status = 'approved';

-- ============================================================
-- 2. Правки карточек (модерируемые; публично видны только одобренные)
-- ============================================================
create table if not exists georeestr_edits (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  company_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  note text,
  reviewed_at timestamptz
);
alter table georeestr_edits enable row level security;

-- публично (и анонам) виден только контент одобренных правок
drop policy if exists georeestr_edits_public_read on georeestr_edits;
create policy georeestr_edits_public_read on georeestr_edits
  for select using (status = 'approved');

-- свои заявки: видно автору и админам
drop policy if exists georeestr_edits_own_read on georeestr_edits;
create policy georeestr_edits_own_read on georeestr_edits
  for select to authenticated
  using (user_id = auth.uid()
    or (select user_id from admins where user_id = auth.uid() limit 1) is not null);

drop policy if exists georeestr_edits_insert on georeestr_edits;
create policy georeestr_edits_insert on georeestr_edits
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists georeestr_edits_admin_update on georeestr_edits;
create policy georeestr_edits_admin_update on georeestr_edits
  for update to authenticated
  using ((select user_id from admins where user_id = auth.uid() limit 1) is not null);

-- ============================================================
-- 3. RPC: публичный список подтверждённых компаний (без персональных данных)
-- ============================================================
create or replace function georeestr_verified_ids()
returns setof text
language sql stable security definer set search_path = public as $$
  select company_id from georeestr_claims where status = 'approved'
$$;
grant execute on function georeestr_verified_ids() to anon, authenticated;

-- ============================================================
-- 4. RPC: владелец ли текущий пользователь у данной компании
-- ============================================================
create or replace function georeestr_is_owner(p_company_id text)
returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_found boolean;
begin
  if v_uid is null then return false; end if;
  select count(*) > 0 into v_found
    from georeestr_claims
    where company_id = p_company_id and user_id = v_uid and status = 'approved';
  return v_found;
end $$;
grant execute on function georeestr_is_owner(text) to anon, authenticated;
