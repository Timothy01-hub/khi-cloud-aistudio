-- KHI Offering System · v12: Worker-callable explicit feature flag RPC
-- Since dev.sql and v2.sql revoke service_role direct access to feature_flags and feature_catalog,
-- expose a narrow SECURITY DEFINER RPC for explicit overrides (unit hierarchy -> global -> NULL)
-- without re-granting table access or falling back to default_enabled.
-- Run ONCE in Supabase > SQL Editor, AFTER v11.sql. Safe to run again (idempotent).

create or replace function feature_flag_explicit(p_key text, p_unit bigint default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
 with recursive up as (
  select id, parent_id, 0 as d
  from branches
  where id = p_unit
  union all
  select b.id, b.parent_id, up.d + 1
  from branches b
  join up on b.id = up.parent_id
 )
 select coalesce(
  (select f.enabled from feature_flags f join up on up.id = f.unit_id where f.key = p_key order by up.d limit 1),
  (select f.enabled from feature_flags f where f.key = p_key and f.unit_id is null limit 1)
 );
$$;

revoke execute on function feature_flag_explicit(text, bigint) from public, anon, authenticated;
grant execute on function feature_flag_explicit(text, bigint) to service_role;
