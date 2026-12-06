-- KHI Offering System · v9 features:
-- 1. Full Global Multi-Language (10 languages: en, bem, ny, fr, pt, sw, es, ar, zh, hi)
-- 2. Strict E.164 International Phone Normalization & Profile Country / Preferred Language Persistence
-- 3. Migration of existing local Zambian numbers (+260...) & international currency/language defaults
-- Run ONCE in Supabase > SQL Editor, AFTER v8.sql. Safe to run again.

-- 1. Add country_code and preferred_language columns to members, people, and staff (backfilling from branch on first run)
do $$ begin
 if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='members' and column_name='country_code') then
  alter table members add column country_code text not null default 'ZM';
  update members m set country_code = upper(b.country_code) from branches b where b.id = m.branch_id and coalesce(b.country_code,'') <> '';
 end if;
 if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='members' and column_name='preferred_language') then
  alter table members add column preferred_language text not null default 'en';
  update members m set preferred_language = lower(b.default_lang) from branches b
   where b.id = m.branch_id and lower(coalesce(b.default_lang,'')) in ('en','bem','ny','fr','pt','sw','es','ar','zh','hi');
 end if;

 if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='people' and column_name='country_code') then
  alter table people add column country_code text not null default 'ZM';
  update people p set country_code = upper(b.country_code) from branches b where b.id = p.branch_id and coalesce(b.country_code,'') <> '';
 end if;
 if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='people' and column_name='preferred_language') then
  alter table people add column preferred_language text not null default 'en';
  update people p set preferred_language = lower(b.default_lang) from branches b
   where b.id = p.branch_id and lower(coalesce(b.default_lang,'')) in ('en','bem','ny','fr','pt','sw','es','ar','zh','hi');
 end if;

 if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='staff' and column_name='country_code') then
  alter table staff add column country_code text not null default 'ZM';
  update staff s set country_code = upper(b.country_code) from branches b where b.id = s.branch_id and coalesce(b.country_code,'') <> '';
 end if;
 if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='staff' and column_name='preferred_language') then
  alter table staff add column preferred_language text not null default 'en';
  update staff s set preferred_language = lower(b.default_lang) from branches b
   where b.id = s.branch_id and lower(coalesce(b.default_lang,'')) in ('en','bem','ny','fr','pt','sw','es','ar','zh','hi');
 end if;
end $$;

alter table members drop constraint if exists members_preferred_language_check;
alter table members add constraint members_preferred_language_check
 check (preferred_language in ('en','bem','ny','fr','pt','sw','es','ar','zh','hi'));

alter table people drop constraint if exists people_preferred_language_check;
alter table people add constraint people_preferred_language_check
 check (preferred_language in ('en','bem','ny','fr','pt','sw','es','ar','zh','hi'));

alter table staff drop constraint if exists staff_preferred_language_check;
alter table staff add constraint staff_preferred_language_check
 check (preferred_language in ('en','bem','ny','fr','pt','sw','es','ar','zh','hi'));

-- 2. SQL E.164 normalization helper
create or replace function normalize_e164(p_phone text, p_country text default 'ZM')
returns text language plpgsql immutable as $$
declare
 s text := trim(coalesce(p_phone, ''));
 d text;
 cc text := upper(coalesce(nullif(trim(p_country), ''), 'ZM'));
 dial text;
begin
 if s = '' then return null; end if;
 d := regexp_replace(s, '\D', '', 'g');
 if d = '' then return null; end if;
 if left(s, 1) = '+' then
  if left(d, 4) = '2600' and length(d) = 13 then return '+260' || substr(d, 5); end if;
  if length(d) between 7 and 15 then return '+' || d; end if;
  return null;
 end if;
 if left(d, 2) = '00' then
  d := substr(d, 3);
  if left(d, 4) = '2600' and length(d) = 13 then return '+260' || substr(d, 5); end if;
  if length(d) between 7 and 15 then return '+' || d; end if;
  return null;
 end if;
 if cc = 'ZM' then
  if left(d, 4) = '2600' and length(d) = 13 then return '+260' || substr(d, 5); end if;
  if left(d, 3) = '260' and length(d) = 12 then return '+' || d; end if;
  if left(d, 1) = '0' and length(d) = 10 then return '+260' || substr(d, 2); end if;
  if length(d) = 9 and left(d, 1) <> '0' then return '+260' || d; end if;
 end if;
 dial := case cc
  when 'ZA' then '27' when 'CD' then '243' when 'MZ' then '258'
  when 'MW' then '265' when 'TZ' then '255' when 'KE' then '254'
  when 'ZW' then '263' when 'BW' then '267' when 'NA' then '264'
  when 'GB' then '44' when 'US' then '1' when 'CA' then '1'
  when 'FR' then '33' when 'PT' then '351' when 'ES' then '34'
  when 'CN' then '86' when 'IN' then '91' when 'AE' then '971'
  when 'SA' then '966' when 'EG' then '20' when 'NG' then '234'
  when 'UG' then '256' when 'RW' then '250' else '260'
 end;
 if left(d, length(dial)) = dial and length(d) between 7 and 15 then
  if substr(d, length(dial) + 1, 1) = '0' and length(d) - length(dial) > 8 then
   return '+' || dial || substr(d, length(dial) + 2);
  end if;
  return '+' || d;
 end if;
 if left(d, 1) = '0' then d := substr(d, 2); end if;
 if length(dial || d) between 7 and 15 then return '+' || dial || d; end if;
 return null;
end $$;

-- 3. Idempotent migration of legacy local phone numbers to strict E.164
update members m
set phone = normalize_e164(m.phone, coalesce(nullif(m.country_code,''), b.country_code, 'ZM'))
from branches b
where b.id = m.branch_id
  and m.phone is not null
  and left(trim(m.phone), 1) <> '+'
  and normalize_e164(m.phone, coalesce(nullif(m.country_code,''), b.country_code, 'ZM')) is not null
  and not exists (
   select 1 from members m2
   where m2.id <> m.id
     and m2.phone = normalize_e164(m.phone, coalesce(nullif(m.country_code,''), b.country_code, 'ZM'))
  );

update people p
set phone = coalesce(normalize_e164(p.phone, coalesce(nullif(p.country_code,''), b.country_code, 'ZM')), p.phone)
from branches b
where b.id = p.branch_id
  and p.phone is not null
  and trim(p.phone) <> ''
  and left(trim(p.phone), 1) <> '+';

update staff s
set phone = coalesce(normalize_e164(s.phone, coalesce(nullif(s.country_code,''), (select country_code from branches where id = s.branch_id), 'ZM')), s.phone)
where s.phone is not null and trim(s.phone) <> '' and left(trim(s.phone), 1) <> '+';

update department_members dm
set phone = coalesce(normalize_e164(dm.phone, 'ZM'), dm.phone)
where dm.phone is not null and trim(dm.phone) <> '' and left(trim(dm.phone), 1) <> '+';

update church_departments cd
set head_phone = coalesce(normalize_e164(cd.head_phone, 'ZM'), cd.head_phone),
    assistant_phone = coalesce(normalize_e164(cd.assistant_phone, 'ZM'), cd.assistant_phone)
where (cd.head_phone is not null and left(trim(cd.head_phone), 1) <> '+')
   or (cd.assistant_phone is not null and left(trim(cd.assistant_phone), 1) <> '+');

update department_rosters r
set lead_phone = coalesce(normalize_e164(r.lead_phone, 'ZM'), r.lead_phone)
where r.lead_phone is not null and trim(r.lead_phone) <> '' and left(trim(r.lead_phone), 1) <> '+';

-- 4. Update member_login & member_register to normalize E.164 and save country_code & preferred_language
create or replace function member_login(p_phone text, p_password text)
returns bigint language sql stable as $$
 with norm as (select normalize_e164(p_phone, 'ZM') as e)
 select m.id
 from members m, norm
 where m.password_hash = extensions.crypt(p_password, m.password_hash)
   and (
    m.phone = trim(p_phone)
    or (norm.e is not null and normalize_e164(m.phone, m.country_code) = norm.e)
   )
 limit 1
$$;

drop function if exists member_register(bigint,text,text,text,text,date,date,text);
drop function if exists member_register(bigint,text,text,text,text,date,date,text,text,text);
create function member_register(
 p_branch bigint,
 p_name text,
 p_phone text,
 p_password text,
 p_address text,
 p_birth date,
 p_marriage date default null,
 p_department text default null,
 p_country text default null,
 p_language text default null
) returns bigint language plpgsql as $$
declare
 mid bigint;
 pid bigint;
 b_cc text;
 b_lang text;
 v_cc text;
 v_lang text;
 v_phone text;
begin
 select country_code, default_lang into b_cc, b_lang from branches where id = p_branch;
 v_cc := upper(coalesce(nullif(trim(p_country), ''), b_cc, 'ZM'));
 v_lang := lower(coalesce(nullif(trim(p_language), ''), b_lang, 'en'));
 if v_lang not in ('en','bem','ny','fr','pt','sw','es','ar','zh','hi') then v_lang := 'en'; end if;
 v_phone := coalesce(normalize_e164(p_phone, v_cc), trim(p_phone));

 insert into members(branch_id, full_name, phone, password_hash, consent_at, birth_date, marriage_date, department, country_code, preferred_language)
  values (p_branch, trim(p_name), v_phone, extensions.crypt(p_password, extensions.gen_salt('bf')), now(), p_birth, p_marriage, p_department, v_cc, v_lang)
  returning id into mid;

 select id into pid from people
  where branch_id = p_branch and member_id is null
    and (phone = v_phone or normalize_e164(phone, coalesce(nullif(country_code,''), v_cc)) = v_phone)
  limit 1;
 if pid is not null then
  update people
   set kind = 'member', member_id = mid, full_name = trim(p_name), address = trim(p_address),
       phone = v_phone, department = p_department, country_code = v_cc, preferred_language = v_lang
   where id = pid;
 else
  insert into people(branch_id, full_name, address, phone, kind, member_id, created_by, department, country_code, preferred_language)
   values (p_branch, trim(p_name), trim(p_address), v_phone, 'member', mid, 'app', p_department, v_cc, v_lang);
 end if;
 return mid;
end $$;

drop function if exists dev_create_member(bigint,text,text,text,text,date,date,text);
drop function if exists dev_create_member(bigint,text,text,text,text,date,date,text,text,text);
create function dev_create_member(
 p_branch bigint, p_name text, p_phone text, p_password text, p_address text,
 p_birth date, p_marriage date default null, p_department text default null,
 p_country text default null, p_language text default null
) returns bigint language plpgsql security definer set search_path=public as $$
begin
 if not is_dev() then raise exception 'Not found'; end if;
 return member_register(p_branch, p_name, p_phone, p_password, p_address, p_birth, p_marriage, p_department, p_country, p_language);
end $$;

-- 5. Expand global intl setting with Mozambique (MZ), MZN, KES, EUR, CNY, INR and 10 languages idempotently
update settings
set value = jsonb_set(
 jsonb_set(
  jsonb_set(
   coalesce(value, '{}'::jsonb),
   '{enabledLanguages}',
   '["en","bem","ny","fr","pt","sw","es","ar","zh","hi"]'::jsonb,
   true
  ),
  '{enabledCountries}',
  '["ZM","ZA","CD","MZ","MW","TZ","KE","ZW","BW","NA","GB","US"]'::jsonb,
  true
 ),
 '{ratesToZmw}',
 '{"ZMW":1,"ZAR":1.45,"MWK":0.0155,"TZS":0.0102,"CDF":0.0095,"MZN":0.42,"KES":0.21,"USD":27.0,"BWP":1.98,"NAD":1.45,"GBP":34.2,"EUR":29.2,"CNY":3.75,"INR":0.32}'::jsonb || coalesce(value->'ratesToZmw', '{}'::jsonb),
 true
)
where key = 'intl';

-- 6. Preserve strict function execution lockdown and grant required roles
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function is_dev() to authenticated, service_role;
grant execute on function feature_enabled(text,bigint), my_features(bigint), unit_brand(bigint), dev_login(text,text) to service_role;
grant execute on function dev_change_password(bigint,text), dev_create_staff(text,bigint,text,text,text,text,text[]), dev_set_staff_password(bigint,text), dev_reset_member_password(bigint), dev_create_member(bigint,text,text,text,text,date,date,text,text,text) to authenticated;
