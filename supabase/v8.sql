-- KHI Offering System · v8 features:
-- 1. Department Leadership Hierarchy (Head & Assistant Head per Centre/Branch)
-- 2. Branch/Centre Admin `leaders` & `engagements` permissions + Leader Appointed By audit tracking
-- 3. Church Engagement Banns & Confidential Leadership Inbox + Developer feature.engagement_banns flag
-- Run ONCE in Supabase > SQL Editor, AFTER v7.sql. Safe to run again.

-- 1. Feature flag in Developer catalog (ON by default)
insert into feature_catalog(key, label, kind, default_enabled, note) values
 ('feature.engagement_banns', 'Engagement Banns & Member Objection Box', 'feature', true, null)
on conflict (key) do update set label=excluded.label, kind='feature', default_enabled=true, note=null;

-- 2. Admin privileges: allow `leaders` and `engagements` alongside existing privileges
alter table staff drop constraint if exists staff_shape;
alter table staff add constraint staff_shape check (
 (role='superadmin' and branch_id is null and slot is null and privileges='{}') or
 (role='admin' and branch_id is not null and slot is null and privileges <@ array['accounts','members','events','programs','attendance','reports','void','audit','assets','expenses','announcements','budgets','departments','leaders','engagements']) or
 (role='secretary' and branch_id is not null and slot is not null and privileges='{}'));

update staff set privileges = array_append(privileges, 'engagements')
 where role='admin' and array_length(privileges, 1) >= 9 and not ('engagements' = any(privileges));

-- 3. Department Assistant Head columns on church_departments
alter table church_departments add column if not exists assistant_person_id bigint references people(id) on delete set null;
alter table church_departments add column if not exists assistant_name text;
alter table church_departments add column if not exists assistant_phone text;
alter table church_departments add column if not exists assistant_email text;

-- 4. Track who appointed each Leader on people + update set_leader RPC
alter table people add column if not exists leader_appointed_by text;

create or replace function set_leader(p_person bigint, p_make boolean, p_by text) returns text language plpgsql as $$
declare pe record;
begin
 select * into pe from people where id=p_person for update;
 if not found then return 'Person not found.'; end if;
 perform set_config('khi.allow_leader', 'on', true);
 if p_make then
  update people set kind='leader', leader_since=current_date, leader_appointed_by=coalesce(nullif(trim(p_by),''),'Apostle Felix Mwamba') where id=p_person;
 else
  update people set kind='member', leader_since=null, leader_appointed_by=null where id=p_person;
 end if;
 insert into audit_log(actor, action, detail)
  values (coalesce(nullif(trim(p_by),''),'system'), case when p_make then 'make_leader' else 'remove_leader' end, pe.full_name||' (#'||p_person||')');
 return case when p_make then pe.full_name||' is now a Leader.' else pe.full_name||' is no longer a Leader.' end;
end $$;

-- 5. Seed core departments for child branches (e.g. NIPA FELLOWSHIP) if present & idempotent
insert into church_departments(branch_id, name, standard_duties, sms_status, created_by)
select b.id, d.name, d.duties, 'active', 'system'
from branches b
cross join (values
 ('Protocol & Ushering', 'Welcome NIPA students & visitors, seat congregation, collect offerings, and coordinate fellowship order.'),
 ('Child Ministries', 'Fellowship Sunday School teaching, children''s check-in & safety, and age-group care during services.')
) as d(name, duties)
where lower(b.name) like '%nipa%'
  and not exists (
   select 1 from church_departments cd where coalesce(cd.branch_id, 0) = b.id and lower(trim(cd.name)) = lower(trim(d.name))
  );

-- 6. Church Engagement Banns & Confidential Leadership Inbox
create table if not exists engagements(
 id bigint generated always as identity primary key,
 branch_id bigint references branches(id) on delete cascade,
 groom_person_id bigint references people(id) on delete set null,
 groom_name text not null check (length(trim(groom_name)) > 0),
 bride_person_id bigint references people(id) on delete set null,
 bride_name text not null check (length(trim(bride_name)) > 0),
 announcement_date date not null default current_date,
 banns_days int not null default 21 check (banns_days > 0 and banns_days <= 180),
 notice_text text not null default '',
 status text not null default 'active' check (status in ('active','archived','completed')),
 created_by text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now());
create index if not exists engagements_branch_status_idx on engagements (branch_id, status, announcement_date desc);

create table if not exists engagement_feedback(
 id bigint generated always as identity primary key,
 engagement_id bigint not null references engagements(id) on delete cascade,
 branch_id bigint references branches(id) on delete cascade,
 submitted_by_person_id bigint references people(id) on delete set null,
 submitted_by_member_id bigint references members(id) on delete set null,
 submitted_by_name text not null default 'Member',
 submitted_by_phone text,
 is_confidential boolean not null default false,
 message text not null check (length(trim(message)) > 0),
 status text not null default 'new' check (status in ('new','reviewing','resolved')),
 reviewed_by text,
 reviewed_at timestamptz,
 created_at timestamptz not null default now());
create index if not exists engagement_feedback_eng_idx on engagement_feedback (engagement_id, status, created_at desc);

-- Seed sample active engagement notice (idempotent)
insert into engagements(branch_id, groom_name, bride_name, announcement_date, banns_days, notice_text, status, created_by)
select b.id,
       'Br. Peter Mwansa',
       'Sr. Grace Phiri',
       current_date,
       21,
       'Church Announcement: Br. Peter Mwansa and Sr. Grace Phiri have expressed their desire to unite in holy matrimony. Should any member know of any biblical, legal, or moral reason why this union should not proceed, kindly submit a confidential message directly to church leadership.',
       'active',
       'Apostle Felix Mwamba'
from branches b
where b.is_main = true
  and not exists (select 1 from engagements);

-- 7. Row Level Security + Strict Leadership Confidentiality
do $$ declare t text; begin
 for t in select unnest(array['engagements','engagement_feedback']) loop
  execute format('alter table %I enable row level security', t);
  execute format('grant select,insert,update,delete on %I to authenticated', t);
  execute format('drop policy if exists dev_all on %I', t);
  execute format('create policy dev_all on %I for all to authenticated using (is_dev()) with check (is_dev())', t);
 end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;
revoke all on engagements, engagement_feedback from public, anon, authenticated;
