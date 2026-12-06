-- KHI Offering System · v6 features: Church Departments, Duty Assignments & Automated SMS Reminder Engine
-- Run ONCE in Supabase > SQL Editor, AFTER v5.sql. Safe to run again.

-- 1. Feature flag in Developer catalog (ON by default)
insert into feature_catalog(key,label,kind,default_enabled,note) values
 ('feature.dept_sms','Department Duty SMS Reminders (Every 2 Days + 30m Prior)','feature',true,null)
on conflict (key) do update set label=excluded.label, kind='feature', default_enabled=true, note=null;

-- 2. Admin privilege for Departments
alter table staff drop constraint if exists staff_shape;
alter table staff add constraint staff_shape check (
 (role='superadmin' and branch_id is null and slot is null and privileges='{}') or
 (role='admin' and branch_id is not null and slot is null and privileges <@ array['accounts','members','events','programs','attendance','reports','void','audit','assets','expenses','announcements','budgets','departments']) or
 (role='secretary' and branch_id is not null and slot is not null and privileges='{}'));

update staff set privileges = array_append(privileges, 'departments')
 where role='admin' and array_length(privileges,1) >= 9 and not ('departments' = any(privileges));

-- 3. Time & Email columns on events, programs, services, members, people
alter table events add column if not exists event_time text not null default '09:00';
alter table programs add column if not exists start_date date;
alter table programs add column if not exists start_time text not null default '09:00';
alter table services add column if not exists service_time text not null default '09:00';
alter table members add column if not exists email text;
alter table people add column if not exists email text;

-- 4. Church Departments (branch_id NULL = Church-Wide)
create table if not exists church_departments(
 id bigint generated always as identity primary key,
 branch_id bigint references branches(id) on delete cascade,
 name text not null check (length(trim(name)) > 0),
 head_person_id bigint references people(id) on delete set null,
 head_name text,
 head_phone text,
 head_email text,
 standard_duties text not null default '',
 sms_status text not null default 'active' check (sms_status in ('active','paused')),
 created_by text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now());
create unique index if not exists church_departments_unit_name_uidx on church_departments (coalesce(branch_id, 0), lower(trim(name)));

-- 5. Department Members Roster
create table if not exists department_members(
 id bigint generated always as identity primary key,
 department_id bigint not null references church_departments(id) on delete cascade,
 person_id bigint references people(id) on delete cascade,
 member_id bigint references members(id) on delete cascade,
 full_name text not null,
 phone text,
 email text,
 created_at timestamptz not null default now());
create unique index if not exists department_members_dept_person_uidx on department_members (department_id, person_id) where person_id is not null;

-- 6. Duty Assignments for Events, Pledge Programs & Services
create table if not exists duty_assignments(
 id bigint generated always as identity primary key,
 department_id bigint not null references church_departments(id) on delete cascade,
 target_type text not null check (target_type in ('event','program','service')),
 target_id bigint not null,
 custom_duties text not null default '',
 sms_enabled boolean not null default true,
 status text not null default 'scheduled' check (status in ('scheduled','alert_30m_sent','completed','paused')),
 last_two_day_sent_at timestamptz,
 two_day_count int not null default 0,
 urgent_30m_sent boolean not null default false,
 urgent_30m_sent_at timestamptz,
 created_by text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (department_id, target_type, target_id));
create index if not exists duty_assignments_target_idx on duty_assignments (target_type, target_id);

-- 7. Departmental SMS & Email Fallback Dispatch Log
create table if not exists dept_sms_dispatches(
 id bigint generated always as identity primary key,
 assignment_id bigint references duty_assignments(id) on delete set null,
 department_id bigint references church_departments(id) on delete set null,
 branch_id bigint references branches(id) on delete set null,
 cadence_kind text not null check (cadence_kind in ('two_day','urgent_30m')),
 lang text not null default 'en',
 message text not null,
 recipients_count int not null default 0,
 sms_sent int not null default 0,
 email_fallback int not null default 0,
 simulated boolean not null default false,
 dispatched_by text,
 created_at timestamptz not null default now());
create index if not exists dept_sms_dispatches_created_idx on dept_sms_dispatches (created_at desc, id desc);

-- 8. Global Department SMS Scheduler Settings
insert into settings(key, value) values (
 'dept_sms',
 '{"enabled":true,"dispatchTime":"09:00"}'::jsonb
) on conflict (key) do nothing;

-- 9. Seed 6 KHI City Centre Departments (idempotent)
insert into church_departments(branch_id, name, standard_duties, sms_status, created_by)
select b.id, d.name, d.duties, 'active', 'system'
from branches b
cross join (values
 ('Protocol & Ushering', 'Welcome guests, seat congregation, collect offerings, and assist Apostle Felix Mwamba.'),
 ('Media & Sound', 'Sound check, microphones, livestream setup, and recording.'),
 ('Praise & Worship', 'Vocal warm-up, instrument tuning, and leading praise & worship.'),
 ('Intercessory & Prayer', 'Pre-service prayer altar coverage and spiritual intercession.'),
 ('Finance & Treasury', 'Count offerings, verify mobile money sheets, and prepare treasury envelopes.'),
 ('Hospitality & Welfare', 'Prepare communion elements, guest refreshments, and welfare follow-up.')
) as d(name, duties)
where b.is_main = true
  and not exists (
   select 1 from church_departments cd where coalesce(cd.branch_id, 0) = b.id and lower(trim(cd.name)) = lower(trim(d.name))
  );

-- 10. Row Level Security + Developer Isolation
do $$ declare t text; begin
 for t in select unnest(array['church_departments','department_members','duty_assignments','dept_sms_dispatches']) loop
  execute format('alter table %I enable row level security', t);
  execute format('grant select,insert,update,delete on %I to authenticated', t);
  execute format('drop policy if exists dev_all on %I', t);
  execute format('create policy dev_all on %I for all to authenticated using (is_dev()) with check (is_dev())', t);
 end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;
revoke all on church_departments, department_members, duty_assignments, dept_sms_dispatches from public, anon;
