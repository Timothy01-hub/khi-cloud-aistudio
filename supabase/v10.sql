-- KHI Offering System · v10 features:
-- 1. Granular Admin-to-Secretary Permission Delegation (Strict Subset of Admin Privileges)
-- 2. Cascading Revocation when an Admin loses privileges, is disabled, or is deleted
-- 3. Database-enforced privilege ceiling & audit trail
-- Run ONCE in Supabase > SQL Editor, AFTER v9.sql. Safe to run again.

-- 1. Delegation attribution columns on staff
alter table staff add column if not exists delegated_by bigint references staff(id) on delete set null;
alter table staff add column if not exists delegated_by_name text;
alter table staff add column if not exists delegated_at timestamptz;

-- 2. Update staff_shape CHECK constraint:
--    Super Admin privileges remain '{}'
--    Admin privileges stay within the 15 grantable Admin powers
--    Secretary privileges are strictly capped to the 10 delegable branch-level add-ons
--    (Non-delegable powers: units, admins, leaders, accounts, attendance, assets, budgets, features, profile)
alter table staff drop constraint if exists staff_shape;
alter table staff add constraint staff_shape check (
 (role='superadmin' and branch_id is null and slot is null and privileges='{}') or
 (role='admin' and branch_id is not null and slot is null and privileges <@ array['accounts','members','events','programs','attendance','reports','void','audit','assets','expenses','announcements','budgets','departments','leaders','engagements']) or
 (role='secretary' and branch_id is not null and slot is not null and privileges <@ array['members','events','programs','announcements','engagements','departments','expenses','audit','void','reports'])
);

-- 3. Canonical list of Secretary-delegable privileges
create or replace function secretary_delegable_privileges()
returns text[] language sql immutable as $$
 select array['members','events','programs','announcements','engagements','departments','expenses','audit','void','reports']::text[]
$$;

-- 4. Server-enforced Admin/SuperAdmin/Dev delegation RPC (prevents privilege escalation & cross-unit grants)
create or replace function delegate_secretary_privileges(
 p_actor_id bigint,
 p_sec_id bigint,
 p_privileges text[],
 p_actor_label text default null
) returns text[] language plpgsql security definer set search_path=public as $$
declare
 sec record;
 actor record;
 v_clean text[];
 v_invalid text;
 v_allowed text[] := secretary_delegable_privileges();
 v_prev text[];
 v_added text[];
 v_removed text[];
 v_del_by bigint;
 v_del_name text;
 v_actor_tag text;
 v_br text;
begin
 if not is_dev() and current_setting('role', true) in ('anon', 'authenticated') then
  raise exception 'Forbidden: server or developer authorisation required.';
 end if;

 select * into sec from staff where id = p_sec_id and role = 'secretary' for update;
 if not found then
  raise exception 'Secretary account not found.';
 end if;

 select coalesce(array_agg(k order by first_ord), '{}'::text[]) into v_clean
 from (
  select trim(val) as k, min(ord) as first_ord
  from unnest(coalesce(p_privileges, '{}'::text[])) with ordinality as t(val, ord)
  where trim(coalesce(val, '')) <> ''
  group by trim(val)
 ) sub;

 select k into v_invalid from unnest(v_clean) as k where not (k = any(v_allowed)) limit 1;
 if v_invalid is not null then
  raise exception 'Privilege "%" is reserved and cannot be delegated to a Secretary.', v_invalid;
 end if;

 if p_actor_id is not null then
  select * into actor from staff where id = p_actor_id and active = true;
  if not found then
   raise exception 'Active Admin or Super Admin account required.';
  end if;
  if actor.role = 'admin' then
   if not ('accounts' = any(coalesce(actor.privileges, '{}'::text[]))) then
    raise exception 'You need the Manage secretary accounts privilege to delegate powers.';
   end if;
   if not (sec.branch_id = any(coalesce(unit_scope(actor.branch_id), '{}'::bigint[]))) then
    raise exception 'That secretary belongs to a church outside your assigned area.';
   end if;
   select k into v_invalid from unnest(v_clean) as k where not (k = any(actor.privileges)) limit 1;
   if v_invalid is not null then
    raise exception 'Privilege "%" cannot be delegated because your Admin account does not hold it.', v_invalid;
   end if;
   v_del_by := actor.id;
   v_del_name := coalesce(nullif(trim(p_actor_label), ''), actor.full_name);
   v_actor_tag := 'admin:' || actor.username;
  elsif actor.role = 'superadmin' then
   v_del_by := actor.id;
   v_del_name := coalesce(nullif(trim(p_actor_label), ''), actor.full_name);
   v_actor_tag := 'superadmin:' || actor.username;
  else
   raise exception 'Only an Admin, Super Admin, or Developer can delegate Secretary powers.';
  end if;
 else
  v_del_by := null;
  v_del_name := coalesce(nullif(trim(p_actor_label), ''), 'Developer');
  v_actor_tag := 'developer';
 end if;

 v_prev := coalesce(sec.privileges, '{}'::text[]);
 select coalesce(array_agg(k order by ord), '{}'::text[]) into v_added
 from unnest(v_clean) with ordinality as t(k, ord)
 where not (k = any(v_prev));
 select coalesce(array_agg(k order by ord), '{}'::text[]) into v_removed
 from unnest(v_prev) with ordinality as t(k, ord)
 where not (k = any(v_clean));

 if cardinality(v_clean) = 0 then
  update staff
  set privileges = '{}'::text[],
      delegated_by = null,
      delegated_by_name = null,
      delegated_at = null
  where id = sec.id;
 else
  update staff
  set privileges = v_clean,
      delegated_by = v_del_by,
      delegated_by_name = v_del_name,
      delegated_at = now()
  where id = sec.id;
 end if;

 select coalesce(unit_label(name, kind), 'Branch #' || sec.branch_id) into v_br from branches where id = sec.branch_id;
 insert into audit_log(actor, action, detail)
 values (
  v_actor_tag,
  'secretary_permissions_updated',
  sec.full_name || ' (@' || sec.username || ' · ' || coalesce(v_br, 'Unit') || ') · Active: [' ||
   coalesce(nullif(array_to_string(v_clean, ', '), ''), 'Default duties only') || ']' ||
   case when cardinality(v_added) > 0 then ' · +Added: ' || array_to_string(v_added, ', ') else '' end ||
   case when cardinality(v_removed) > 0 then ' · -Removed: ' || array_to_string(v_removed, ', ') else '' end
 );

 return v_clean;
end $$;

-- 5. Cascading revocation triggers on Admin privilege updates / disable / deletion
create or replace function cascade_secretary_privileges_update()
returns trigger language plpgsql security definer set search_path=public as $$
declare
 v_allowed text[];
 s record;
 v_kept text[];
 v_stripped text[];
begin
 if old.role <> 'admin' then
  return new;
 end if;
 if new.privileges is not distinct from old.privileges
    and new.active is not distinct from old.active
    and new.role is not distinct from old.role then
  return new;
 end if;

 v_allowed := case
  when new.active and new.role = 'admin' then coalesce(new.privileges, '{}'::text[])
  else '{}'::text[]
 end;

 for s in
  select id, username, full_name, privileges
  from staff
  where role = 'secretary' and delegated_by = new.id and cardinality(privileges) > 0
  for update
 loop
  select coalesce(array_agg(k order by ord), '{}'::text[]) into v_kept
  from unnest(s.privileges) with ordinality as t(k, ord)
  where k = any(v_allowed);

  select coalesce(array_agg(k order by ord), '{}'::text[]) into v_stripped
  from unnest(s.privileges) with ordinality as t(k, ord)
  where not (k = any(v_allowed));

  if cardinality(v_stripped) > 0 then
   update staff
   set privileges = v_kept,
       delegated_by = case when cardinality(v_kept) = 0 then null else delegated_by end,
       delegated_by_name = case when cardinality(v_kept) = 0 then null else delegated_by_name end,
       delegated_at = case when cardinality(v_kept) = 0 then null else delegated_at end
   where id = s.id;

   insert into audit_log(actor, action, detail)
   values (
    'system:cascade',
    'secretary_permissions_updated',
    'Cascaded from Admin @' || old.username || ' -> ' || s.full_name || ' (@' || s.username || ') · -Removed: ' || array_to_string(v_stripped, ', ')
   );
  end if;
 end loop;

 return new;
end $$;

drop trigger if exists trg_cascade_secretary_privileges_update on staff;
create trigger trg_cascade_secretary_privileges_update
after update of privileges, active, role on staff
for each row execute function cascade_secretary_privileges_update();

create or replace function cascade_secretary_privileges_delete()
returns trigger language plpgsql security definer set search_path=public as $$
declare
 s record;
begin
 if old.role <> 'admin' then
  return old;
 end if;

 for s in
  select id, username, full_name, privileges
  from staff
  where role = 'secretary' and delegated_by = old.id and cardinality(privileges) > 0
  for update
 loop
  update staff
  set privileges = '{}'::text[],
      delegated_by = null,
      delegated_by_name = null,
      delegated_at = null
  where id = s.id;

  insert into audit_log(actor, action, detail)
  values (
   'system:cascade',
   'secretary_permissions_updated',
   'Cascaded from deleted Admin @' || old.username || ' -> ' || s.full_name || ' (@' || s.username || ') · -Removed: ' || array_to_string(s.privileges, ', ')
  );
 end loop;

 return old;
end $$;

drop trigger if exists trg_cascade_secretary_privileges_delete on staff;
create trigger trg_cascade_secretary_privileges_delete
before delete on staff
for each row execute function cascade_secretary_privileges_delete();

-- 6. Idempotent seed: Main Secretary at HQ Centre gets ['events', 'departments'] (when unconfigured)
do $$
declare
 v_main_id bigint;
 v_sec record;
 v_adm record;
 v_seed text[] := array['events', 'departments'];
 v_grant text[];
begin
 select id into v_main_id from branches where is_main = true limit 1;
 if v_main_id is null then return; end if;
 select * into v_sec from staff where role = 'secretary' and branch_id = v_main_id and slot = 'main' limit 1;
 if not found then return; end if;
 if cardinality(coalesce(v_sec.privileges, '{}'::text[])) = 0 and v_sec.delegated_at is null then
  select * into v_adm
  from staff
  where role = 'admin' and active = true and branch_id = v_main_id
    and 'accounts' = any(coalesce(privileges, '{}'::text[]))
  order by id asc
  limit 1;
  if found then
   select coalesce(array_agg(k order by ord), '{}'::text[]) into v_grant
   from unnest(v_seed) with ordinality as t(k, ord)
   where k = any(coalesce(v_adm.privileges, '{}'::text[]));
   if cardinality(v_grant) > 0 then
    update staff
    set privileges = v_grant,
        delegated_by = v_adm.id,
        delegated_by_name = v_adm.full_name,
        delegated_at = now()
    where id = v_sec.id;
   end if;
  else
   update staff
   set privileges = v_seed,
       delegated_by = null,
       delegated_by_name = 'Apostle Felix Mwamba',
       delegated_at = now()
   where id = v_sec.id;
  end if;
 end if;
end $$;

-- 7. Preserve strict function execution lockdown and grant required roles
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function is_dev() to authenticated, service_role;
grant execute on function secretary_delegable_privileges() to authenticated, service_role;
grant execute on function feature_enabled(text,bigint), my_features(bigint), unit_brand(bigint), dev_login(text,text) to service_role;
grant execute on function delegate_secretary_privileges(bigint,bigint,text[],text) to service_role, authenticated;
grant execute on function dev_change_password(bigint,text), dev_create_staff(text,bigint,text,text,text,text,text[]), dev_set_staff_password(bigint,text), dev_reset_member_password(bigint), dev_create_member(bigint,text,text,text,text,date,date,text,text,text) to authenticated;
