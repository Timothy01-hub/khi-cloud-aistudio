/*
  KHI Offering System — Clean Slate Reset (run manually in Supabase SQL Editor if you want an empty DB)
  Empties all church units, members, offerings, pledges, programs, events, departments, rosters,
  engagements, assets, financial records, notifications, SMS logs, audit logs, and custom feature flags
  so you can test everything from scratch, while preserving system configuration (feature_catalog,
  default settings) plus Super Admin & Developer login accounts so you are not locked out.
*/

begin;

truncate table
  engagement_feedback,
  engagements,
  dept_sms_dispatches,
  department_roster_tasks,
  department_rosters,
  duty_assignments,
  church_departments,
  asset_maintenance,
  assets,
  online_transactions,
  system_backups,
  notifications,
  pledge_payments,
  pledges,
  offerings,
  expenses,
  branch_budgets,
  announcements,
  approval_requests,
  attendance,
  services,
  events,
  programs,
  people,
  members,
  login_otps,
  login_attempts,
  sms_log,
  audit_log,
  dev_audit,
  feature_flags,
  receipt_counters
restart identity cascade;

delete from staff where role <> 'superadmin';
update staff set branch_id = null where role = 'superadmin';
delete from branches;
select setval(pg_get_serial_sequence('branches', 'id'), 1, false);

update settings set value = '{"assets":false}'::jsonb where key = 'features';

commit;
