-- KHI Offering System · v13 features: Department Roster Attribution (Assigned By Leader)
-- Run ONCE in Supabase > SQL Editor, AFTER v12.sql. Safe to run again.

-- 1. Track who assigned / updated each day-by-day duty roster entry
alter table department_rosters
 add column if not exists assigned_by text,
 add column if not exists assigned_by_role text;

update department_rosters
set assigned_by = coalesce(nullif(trim(assigned_by), ''), 'Church Administration')
where assigned_by is null or trim(assigned_by) = '';

create index if not exists department_rosters_branch_dept_idx
 on department_rosters (branch_id, department_id, duty_date asc, id asc);

-- 2. Keep locked-down RLS & privileges intact
revoke all on department_rosters, department_roster_tasks, church_departments, department_members from public, anon;
