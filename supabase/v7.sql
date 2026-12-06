-- KHI Offering System · v7 features: Child Ministries Department & Day-by-Day Departmental Duty Roster
-- Run ONCE in Supabase > SQL Editor, AFTER v6.sql. Safe to run again.

-- 1. Seed "Child Ministries" Department under KHI City Centre (idempotent)
insert into church_departments(branch_id, name, standard_duties, sms_status, created_by)
select b.id,
       'Child Ministries',
       'Sunday School teaching, children''s check-in & safety, age-group classes (Toddlers, Juniors, Pre-Teens), and child welfare during services and events.',
       'active',
       'system'
from branches b
where b.is_main = true
  and not exists (
   select 1 from church_departments cd where coalesce(cd.branch_id, 0) = b.id and lower(trim(cd.name)) = 'child ministries'
  );

-- 2. Day-by-Day Departmental Duty Roster (who is in charge on each day/date)
create table if not exists department_rosters(
 id bigint generated always as identity primary key,
 department_id bigint not null references church_departments(id) on delete cascade,
 branch_id bigint references branches(id) on delete cascade,
 duty_date date not null,
 day_label text not null default '',
 target_type text not null default 'custom' check (target_type in ('event','program','service','custom')),
 target_id bigint,
 start_time text not null default '09:00',
 lead_person_id bigint references people(id) on delete set null,
 lead_name text,
 lead_phone text,
 notes text not null default '',
 created_by text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now());
create unique index if not exists department_rosters_dept_date_target_uidx
 on department_rosters (department_id, duty_date, target_type, coalesce(target_id, 0));
create index if not exists department_rosters_dept_date_idx
 on department_rosters (department_id, duty_date asc, id asc);

-- 3. Granular Task Assignments per Roster Day (who is handling what on that day)
create table if not exists department_roster_tasks(
 id bigint generated always as identity primary key,
 roster_id bigint not null references department_rosters(id) on delete cascade,
 person_id bigint references people(id) on delete set null,
 member_id bigint references members(id) on delete set null,
 full_name text not null,
 phone text,
 email text,
 task_title text not null check (length(trim(task_title)) > 0),
 reporting_time text not null default '',
 sort_order int not null default 0,
 created_at timestamptz not null default now());
create index if not exists department_roster_tasks_roster_idx
 on department_roster_tasks (roster_id, sort_order asc, id asc);

-- 4. Row Level Security + Developer Isolation
do $$ declare t text; begin
 for t in select unnest(array['department_rosters','department_roster_tasks']) loop
  execute format('alter table %I enable row level security', t);
  execute format('grant select,insert,update,delete on %I to authenticated', t);
  execute format('drop policy if exists dev_all on %I', t);
  execute format('create policy dev_all on %I for all to authenticated using (is_dev()) with check (is_dev())', t);
 end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;
revoke all on department_rosters, department_roster_tasks from public, anon;
