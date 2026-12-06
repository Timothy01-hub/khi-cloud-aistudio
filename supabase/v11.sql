-- KHI Offering System · v11 features: Future Feature Stubs Built Into Full Modules (Gated OFF by default)
-- 1) Online Giving Gateway (Flutterwave MoMo/Card + transparent fees + Settlements)
-- 2) Church Asset & Equipment Management v2 (Tags, Custodian Dept/Leader, Transfers, Maintenance -> Expense)
-- 3) Automated Cloud Backups & Point-in-Time Snapshots (Schedule, SHA-256, JSON Export & Restore)
-- 4) Custom "KHI" Branded SMS Sender ID & Dispatch Monitor
-- Run ONCE in Supabase > SQL Editor, AFTER v10.sql. Safe to run again.

-- 1. Feature Catalog: ensure all 4 master switches exist in Developer Console as OFF by default
insert into feature_catalog(key, label, kind, default_enabled, note) values
 ('stub.mobile_money',   'Online Giving Gateway (Flutterwave)',       'stub', false, 'Gated module: MTN MoMo, Airtel Money, Zamtel & Cards'),
 ('stub.assets',         'Church Asset & Equipment Management',       'stub', false, 'Gated module: Hierarchical assets, custody & maintenance'),
 ('stub.backups_export', 'Automated Cloud Backups & Snapshots',       'stub', false, 'Gated module: Scheduled snapshots, SHA-256 & restore'),
 ('stub.sms_sender_id',  'Custom "KHI" Branded SMS Sender ID',        'stub', false, 'Gated module: Branded KHI Sender ID & dispatch monitor')
on conflict (key) do update
 set label = excluded.label,
     kind = 'stub',
     default_enabled = false,
     note = excluded.note;

-- 2. Online Giving Gateway transactions (Flutterwave simulated/live ledger)
create table if not exists online_transactions(
 id bigint generated always as identity primary key,
 branch_id bigint not null references branches(id) on delete cascade,
 member_id bigint references members(id) on delete set null,
 pledge_id bigint references pledges(id) on delete set null,
 category text not null,
 payment_method text not null check (payment_method in ('mtn_momo','airtel_money','zamtel_kwacha','card')),
 account_masked text not null,
 flw_ref text not null unique,
 currency_code text not null default 'ZMW',
 gift_amount numeric(14,2) not null check (gift_amount > 0),
 provider_fee numeric(14,2) not null default 0 check (provider_fee >= 0),
 vat_fee numeric(14,2) not null default 0 check (vat_fee >= 0),
 dev_fee numeric(14,2) not null default 0 check (dev_fee >= 0),
 giver_covers_fees boolean not null default true,
 total_charged numeric(14,2) not null check (total_charged >= 0),
 net_settled numeric(14,2) not null check (net_settled >= 0),
 status text not null check (status in ('pending','succeeded','failed')),
 receipt_no text,
 offering_id bigint references offerings(id) on delete set null,
 created_by text,
 created_at timestamptz not null default now()
);
create index if not exists online_transactions_branch_idx on online_transactions(branch_id, created_at desc);
create index if not exists online_transactions_member_idx on online_transactions(member_id, created_at desc);

-- 3. Church Assets & Equipment v2
alter table assets add column if not exists asset_tag text;
alter table assets add column if not exists custodian_department_id bigint references church_departments(id) on delete set null;
alter table assets add column if not exists custodian_person_id bigint references people(id) on delete set null;
alter table assets add column if not exists photo_url text;

alter table assets drop constraint if exists assets_condition_check;
alter table assets add constraint assets_condition_check
 check (condition in ('Excellent','Good','Needs Repair','Out of Service','New','Fair','Poor','Needs repair'));

create unique index if not exists assets_tag_uidx on assets(asset_tag) where asset_tag is not null;

create table if not exists asset_maintenance(
 id bigint generated always as identity primary key,
 asset_id bigint not null references assets(id) on delete cascade,
 branch_id bigint not null references branches(id) on delete cascade,
 maintenance_date date not null default current_date,
 description text not null,
 cost numeric(12,2) not null default 0 check (cost >= 0),
 expense_id bigint references expenses(id) on delete set null,
 logged_by text not null,
 created_at timestamptz not null default now()
);
create index if not exists asset_maintenance_asset_idx on asset_maintenance(asset_id, maintenance_date desc);

-- Idempotent seed of 3 Church Assets across KHI City Centre and NIPA Fellowship
do $$
declare
 v_hq bigint;
 v_nipa bigint;
 v_media_dept bigint;
 v_proto_dept bigint;
 v_kids_dept bigint;
 v_lead1 bigint;
 v_lead2 bigint;
 v_lead3 bigint;
begin
 select id into v_hq from branches where is_main = true order by id limit 1;
 if v_hq is null then select id into v_hq from branches order by id limit 1; end if;
 select id into v_nipa from branches where lower(name) like '%nipa%' order by id limit 1;
 if v_nipa is null then v_nipa := v_hq; end if;

 select id into v_media_dept from church_departments where branch_id = v_hq and lower(name) like '%media%' order by id limit 1;
 select id into v_proto_dept from church_departments where branch_id = v_hq and lower(name) like '%protocol%' order by id limit 1;
 select id into v_kids_dept  from church_departments where branch_id = v_nipa and lower(name) like '%child%' order by id limit 1;

 select id into v_lead1 from people where branch_id = v_hq order by id limit 1;
 select id into v_lead2 from people where branch_id = v_hq order by id offset 1 limit 1;
 select id into v_lead3 from people where branch_id = v_nipa order by id limit 1;

 if v_hq is not null and not exists (select 1 from assets where asset_tag = 'KHI-AST-001') then
  insert into assets(branch_id, asset_tag, name, category, quantity, value, condition, acquired_on, custodian_department_id, custodian_person_id, notes, created_by)
  values (v_hq, 'KHI-AST-001', 'Behringer X32 Digital Sound Desk', 'Audio & Media', 1, 45000.00, 'Excellent', '2024-03-15', v_media_dept, coalesce(v_lead2, v_lead1), 'Main Sanctuary FOH console with wireless rack.', 'system');
 end if;

 if v_hq is not null and not exists (select 1 from assets where asset_tag = 'KHI-AST-002') then
  insert into assets(branch_id, asset_tag, name, category, quantity, value, condition, acquired_on, custodian_department_id, custodian_person_id, notes, created_by)
  values (v_hq, 'KHI-AST-002', 'Toyota HiAce Church Minibus (16-Seater)', 'Vehicles & Transport', 1, 285000.00, 'Good', '2023-08-10', v_proto_dept, v_lead1, 'Outreach & fellowship shuttle bus.', 'system');
 end if;

 if v_nipa is not null and not exists (select 1 from assets where asset_tag = 'KHI-AST-003') then
  insert into assets(branch_id, asset_tag, name, category, quantity, value, condition, acquired_on, custodian_department_id, custodian_person_id, notes, created_by)
  values (v_nipa, 'KHI-AST-003', 'Portable PA Speaker & Kids Projector Kit', 'Audio & Media', 2, 14500.00, 'Good', '2025-01-20', v_kids_dept, coalesce(v_lead3, v_lead1), 'Used for NIPA Fellowship & Child Ministries classes.', 'system');
 end if;
end $$;

-- 4. Automated Cloud Backups & Point-in-Time Snapshots
create table if not exists system_backups(
 id bigint generated always as identity primary key,
 label text not null,
 kind text not null default 'manual' check (kind in ('auto','manual')),
 frequency text not null default 'Daily at 02:00 CAT',
 retention_days int not null default 30 check (retention_days >= 1 and retention_days <= 3650),
 sha256_hash text not null,
 record_counts jsonb not null default '{}'::jsonb,
 encrypted boolean not null default true,
 payload jsonb not null default '{}'::jsonb,
 created_by text,
 created_at timestamptz not null default now()
);
create index if not exists system_backups_created_idx on system_backups(created_at desc, id desc);

insert into settings(key, value) values
 ('backup_config',     '{"frequency":"Daily at 02:00 CAT","retention_days":30,"encrypted":true}'),
 ('sms_sender_config', '{"sender_id":"KHI"}')
on conflict (key) do nothing;

-- 5. Custom "KHI" Branded SMS Sender ID & Dispatch Log columns
alter table sms_log add column if not exists sender_id text not null default 'KHI';
alter table sms_log add column if not exists channel text not null default 'sms';
alter table sms_log add column if not exists lang text not null default 'en';
alter table sms_log add column if not exists recipient_name text;

-- 6. Lock down all new v11 tables with RLS + Developer-only direct authenticated access
do $$
declare t text;
begin
 for t in select unnest(array['online_transactions','asset_maintenance','system_backups']) loop
  execute format('alter table %I enable row level security', t);
  execute format('grant select,insert,update,delete on %I to authenticated', t);
  execute format('drop policy if exists dev_all on %I', t);
  execute format('create policy dev_all on %I for all to authenticated using (is_dev()) with check (is_dev())', t);
  execute format('revoke all on %I from public, anon', t);
 end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;
