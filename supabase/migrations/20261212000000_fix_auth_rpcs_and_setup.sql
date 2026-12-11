-- Idempotent migration fixing public auth RPCs (login_locked, dev_login, staff_login, create_dev),
-- adding extensions.crypt / extensions.gen_salt('bf') qualification, and supporting secure First-Time Setup.
-- Safe to run repeatedly on fresh or existing Supabase databases without touching existing schema files.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.login_attempts(
 id bigint generated always as identity primary key,
 ident text not null,
 ip text not null,
 created_at timestamptz not null default now()
);
create index if not exists login_attempts_ident_created_idx on public.login_attempts(ident, created_at);
create index if not exists login_attempts_ip_created_idx on public.login_attempts(ip, created_at);

create table if not exists public.audit_log(
 id bigint generated always as identity primary key,
 actor text not null,
 action text not null,
 detail text,
 ip text,
 created_at timestamptz not null default now()
);

alter table public.dev_accounts add column if not exists must_change_password boolean not null default false;
alter table public.dev_accounts alter column password_hash drop not null;

alter table public.staff add column if not exists must_change_password boolean not null default false;
alter table public.staff alter column password_hash drop not null;

create or replace function public.login_locked(p_ident text, p_ip text)
returns boolean
language sql stable security definer set search_path = public, extensions as $$
 select (select count(*) from public.login_attempts where ident = p_ident and created_at > now() - interval '15 minutes') >= 5
     or (select count(*) from public.login_attempts where ip = p_ip and created_at > now() - interval '15 minutes') >= 20
$$;

create or replace function public.login_fail(p_ident text, p_ip text)
returns void
language sql security definer set search_path = public, extensions as $$
 insert into public.login_attempts(ident, ip) values (left(coalesce(p_ident, ''), 80), coalesce(p_ip, ''));
 insert into public.audit_log(actor, action, detail, ip) values ('anonymous', 'login_failed', left(coalesce(p_ident, ''), 80), coalesce(p_ip, ''))
$$;

create or replace function public.login_clear(p_ident text)
returns void
language sql security definer set search_path = public, extensions as $$
 delete from public.login_attempts where ident = p_ident
$$;

create or replace function public.dev_login(p_username text, p_password text)
returns bigint
language sql stable security definer set search_path = public, extensions as $$
 select id
 from public.dev_accounts
 where lower(username) = lower(trim(coalesce(p_username, '')))
   and active
   and password_hash is not null
   and password_hash <> ''
   and password_hash = extensions.crypt(coalesce(p_password, ''), password_hash)
 limit 1
$$;

create or replace function public.staff_login(p_username text, p_password text, p_role text)
returns table(id bigint, role text)
language sql stable security definer set search_path = public, extensions as $$
 select s.id, s.role
 from public.staff s
 where lower(s.username) = lower(trim(coalesce(p_username, '')))
   and s.role = p_role
   and s.active
   and s.password_hash is not null
   and s.password_hash <> ''
   and s.password_hash = extensions.crypt(coalesce(p_password, ''), s.password_hash)
 limit 1
$$;

create or replace function public.create_dev(p_name text, p_username text, p_password text)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare i bigint;
begin
 if length(coalesce(p_password, '')) < 10 then
  raise exception 'Developer password must be 10+ characters';
 end if;
 insert into public.dev_accounts(username, full_name, password_hash, must_change_password)
 values (lower(trim(p_username)), trim(p_name), extensions.crypt(p_password, extensions.gen_salt('bf')), false)
 returning id into i;
 return i;
end $$;

create or replace function public.dev_change_password(p_id bigint, p_password text)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
 if not public.is_dev() then raise exception 'Not found'; end if;
 if length(coalesce(p_password, '')) < 10 then raise exception 'Password must be 10+ characters'; end if;
 update public.dev_accounts
 set password_hash = extensions.crypt(p_password, extensions.gen_salt('bf')),
     must_change_password = false
 where id = p_id;
end $$;

create or replace function public.staff_set_password(p_id bigint, p_password text)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
 if length(coalesce(p_password, '')) < 8 then raise exception 'Password must be 8+ characters'; end if;
 update public.staff
 set password_hash = extensions.crypt(p_password, extensions.gen_salt('bf')),
     must_change_password = false
 where id = p_id;
end $$;

create or replace function public.dev_first_time_setup(p_username text default null)
returns table(ok boolean, id bigint, username text, full_name text, err text)
language plpgsql security definer set search_path = public, extensions as $$
declare
 v_un text := nullif(lower(trim(coalesce(p_username, ''))), '');
 v_active_cnt integer;
 v_row public.dev_accounts%rowtype;
begin
 select count(*)::int into v_active_cnt from public.dev_accounts where active;
 if v_active_cnt = 0 then
  if v_un is not null and v_un <> 'timothy' then
   return query select false, null::bigint, null::text, null::text, 'Developer account not found.'::text;
   return;
  end if;
  select * into v_row from public.dev_accounts where lower(dev_accounts.username) = 'timothy' limit 1;
  if found then
   return query select false, null::bigint, null::text, null::text, 'Developer account is disabled.'::text;
   return;
  end if;
  insert into public.dev_accounts(username, full_name, password_hash, active, must_change_password)
  values ('timothy', 'Timothy', null, true, true)
  returning * into v_row;
  return query select true, v_row.id, v_row.username, v_row.full_name, null::text;
  return;
 end if;

 if v_un is not null then
  select * into v_row from public.dev_accounts where active and lower(dev_accounts.username) = v_un limit 1;
 else
  select * into v_row from public.dev_accounts
  where active
  order by (password_hash is null or password_hash = '' or must_change_password) desc,
           (lower(dev_accounts.username) = 'timothy') desc,
           dev_accounts.id asc
  limit 1;
 end if;

 if not found then
  return query select false, null::bigint, null::text, null::text, 'Developer account not found.'::text;
  return;
 end if;

 if v_row.password_hash is not null and v_row.password_hash <> '' and not coalesce(v_row.must_change_password, false) then
  return query select false, null::bigint, null::text, null::text, 'Setup already completed — please sign in with your password'::text;
  return;
 end if;

 update public.dev_accounts set must_change_password = true where dev_accounts.id = v_row.id;
 return query select true, v_row.id, v_row.username, v_row.full_name, null::text;
end $$;

create or replace function public.staff_first_time_setup(p_username text default null, p_role text default 'superadmin')
returns table(ok boolean, id bigint, username text, full_name text, branch_id bigint, err text)
language plpgsql security definer set search_path = public, extensions as $$
declare
 v_un text := nullif(lower(trim(coalesce(p_username, ''))), '');
 v_role text := coalesce(nullif(lower(trim(coalesce(p_role, ''))), ''), 'superadmin');
 v_row public.staff%rowtype;
begin
 if v_role <> 'superadmin' then
  return query select false, null::bigint, null::text, null::text, null::bigint, 'First-time setup is only available for Super Admin.'::text;
  return;
 end if;

 if v_un is not null then
  select * into v_row from public.staff where active and role = v_role and lower(staff.username) = v_un limit 1;
 else
  select * into v_row from public.staff
  where active and role = v_role
  order by (password_hash is null or password_hash = '' or must_change_password) desc,
           staff.id asc
  limit 1;
 end if;

 if not found then
  return query select false, null::bigint, null::text, null::text, null::bigint, 'Super Admin account not found.'::text;
  return;
 end if;

 if v_row.password_hash is not null and v_row.password_hash <> '' and not coalesce(v_row.must_change_password, false) then
  return query select false, null::bigint, null::text, null::text, null::bigint, 'Setup already completed — please sign in with your password'::text;
  return;
 end if;

 update public.staff set must_change_password = true where staff.id = v_row.id;
 return query select true, v_row.id, v_row.username, v_row.full_name, v_row.branch_id, null::text;
end $$;

revoke all on function public.create_dev(text, text, text) from public, anon, authenticated, service_role;

revoke all on function public.login_locked(text, text) from public, anon, authenticated;
grant execute on function public.login_locked(text, text) to service_role;

revoke all on function public.login_fail(text, text) from public, anon, authenticated;
grant execute on function public.login_fail(text, text) to service_role;

revoke all on function public.login_clear(text) from public, anon, authenticated;
grant execute on function public.login_clear(text) to service_role;

revoke all on function public.dev_login(text, text) from public, anon, authenticated;
grant execute on function public.dev_login(text, text) to service_role;

revoke all on function public.staff_login(text, text, text) from public, anon, authenticated;
grant execute on function public.staff_login(text, text, text) to service_role;

revoke all on function public.staff_set_password(bigint, text) from public, anon, authenticated;
grant execute on function public.staff_set_password(bigint, text) to service_role;

revoke all on function public.dev_first_time_setup(text) from public, anon, authenticated;
grant execute on function public.dev_first_time_setup(text) to service_role;

revoke all on function public.staff_first_time_setup(text, text) from public, anon, authenticated;
grant execute on function public.staff_first_time_setup(text, text) to service_role;

revoke all on function public.dev_change_password(bigint, text) from public, anon, service_role;
grant execute on function public.dev_change_password(bigint, text) to authenticated;

NOTIFY pgrst, 'reload schema';
