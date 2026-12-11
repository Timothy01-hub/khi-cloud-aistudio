-- KHI Offering System · v14 features:
-- 1. Delegate Fellowship creation & management under assigned Centre/Branch to Centre/Branch Admins
-- 2. Keep top-level Centres, Branches, and 'units' strictly reserved for the Super Admin
-- Run ONCE in Supabase > SQL Editor, AFTER v13.sql. Safe to run again (idempotent).

-- 1. Update staff_shape CHECK constraint to include 'fellowships' for Admin accounts
--    ('units' remains reserved; Secretary accounts remain strictly capped to the 10 delegable keys)
alter table staff drop constraint if exists staff_shape;
alter table staff add constraint staff_shape check (
 (role='superadmin' and branch_id is null and slot is null and privileges='{}') or
 (role='admin' and branch_id is not null and slot is null and privileges <@ array['accounts','members','events','programs','attendance','reports','void','audit','assets','expenses','announcements','budgets','departments','leaders','engagements','fellowships']) or
 (role='secretary' and branch_id is not null and slot is not null and privileges <@ array['members','events','programs','announcements','engagements','departments','expenses','audit','void','reports'])
);

-- 2. Grant 'fellowships' by default to active Centre & Branch Admins
update staff s
set privileges = array(
 select distinct unnest(coalesce(s.privileges, '{}'::text[]) || array['fellowships'])
)
from branches b
where s.branch_id = b.id
 and s.role = 'admin'
 and s.active = true
 and b.kind in ('center', 'branch')
 and not ('fellowships' = any(coalesce(s.privileges, '{}'::text[])));
