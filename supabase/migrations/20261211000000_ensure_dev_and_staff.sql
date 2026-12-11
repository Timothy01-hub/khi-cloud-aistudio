-- Idempotent migration ensuring pgcrypto, dev_accounts, dev_audit, and dev_login / staff_login RPCs exist.
-- Safe to run on both fresh and existing Supabase databases without re-running destructive seed resets.

create extension if not exists pgcrypto;
create schema if not exists extensions;

create table if not exists branches(
 id bigint generated always as identity primary key,
 name text not null unique,
 momo_number text unique,
 is_main boolean not null default false,
 kind text not null default 'fellowship',
 parent_id bigint references branches(id),
 created_at timestamptz not null default now()
);

create table if not exists staff(
 id bigint generated always as identity primary key,
 branch_id bigint references branches(id),
 role text not null,
 slot text check (slot in ('main','assistant')),
 full_name text not null,
 username text not null unique,
 password_hash text not null,
 email text,
 phone text,
 privileges text[] not null default '{}',
 active boolean not null default true
);
alter table staff add column if not exists email text;
alter table staff add column if not exists phone text;
alter table staff add column if not exists privileges text[] not null default '{}';

create table if not exists dev_accounts(
 id bigint generated always as identity primary key,
 username text not null unique,
 full_name text not null,
 password_hash text not null,
 email text,
 phone text,
 active boolean not null default true,
 created_at timestamptz not null default now()
);
alter table dev_accounts add column if not exists email text;
alter table dev_accounts add column if not exists phone text;

create table if not exists dev_audit(
 id bigint generated always as identity primary key,
 dev_id bigint,
 action text not null,
 detail text,
 ip text,
 created_at timestamptz not null default now()
);

create or replace function is_dev() returns boolean
language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'khi_role','')='developer'
$$;

create or replace function dev_login(p_username text, p_password text)
returns bigint
language sql stable security definer set search_path = public, extensions as $$
 select id
 from dev_accounts
 where lower(username) = lower(trim(p_username))
   and active
   and password_hash = crypt(p_password, password_hash)
 limit 1
$$;

create or replace function staff_login(p_username text, p_password text, p_role text)
returns table(id bigint, role text)
language sql stable security definer set search_path = public, extensions as $$
 select s.id, s.role
 from staff s
 where lower(s.username) = lower(trim(p_username))
   and s.role = p_role
   and s.active
   and s.password_hash = crypt(p_password, s.password_hash)
 limit 1
$$;

alter table dev_accounts enable row level security;
alter table dev_audit enable row level security;
grant select, insert, update, delete on dev_accounts, dev_audit to authenticated;
drop policy if exists dev_all on dev_accounts;
create policy dev_all on dev_accounts for all to authenticated using (is_dev()) with check (is_dev());
drop policy if exists dev_all on dev_audit;
create policy dev_all on dev_audit for all to authenticated using (is_dev()) with check (is_dev());
revoke all on dev_accounts, dev_audit from public, anon, service_role;

revoke all on function is_dev() from public;
grant execute on function is_dev() to authenticated, service_role;
revoke all on function dev_login(text, text) from public, anon, authenticated;
grant execute on function dev_login(text, text) to service_role;
revoke all on function staff_login(text, text, text) from public, anon, authenticated;
grant execute on function staff_login(text, text, text) to service_role;
