-- KHI Offering System · v5 features: International Country, Multi-Currency & Multi-Language (i18n) Support
-- Run ONCE in Supabase > SQL Editor, AFTER v4.sql. Safe to run again.

-- 1. Branch / Unit country, currency, and default local language
alter table branches add column if not exists country_code text not null default 'ZM';
alter table branches add column if not exists currency_code text not null default 'ZMW';
alter table branches add column if not exists default_lang text not null default 'en';

-- 2. Default global international & localization configuration in settings
insert into settings(key, value) values (
 'intl',
 '{
   "hqCountry": "ZM",
   "consolidationCurrency": "ZMW",
   "defaultLang": "en",
   "enabledCountries": ["ZM","ZA","MW","TZ","CD","ZW","BW","NA","GB","US"],
   "enabledLanguages": ["en","bem","ny","fr","pt","sw"],
   "ratesToZmw": {"ZMW":1,"ZAR":1.45,"MWK":0.0155,"TZS":0.0102,"CDF":0.0095,"USD":27.0,"BWP":1.98,"NAD":1.45,"GBP":34.2}
 }'::jsonb
) on conflict (key) do nothing;

-- 3. Seed KHI Johannesburg Centre (South Africa · ZAR) if not already present
insert into branches(name, kind, parent_id, is_main, momo_number, code, country_code, currency_code, default_lang)
values ('KHI JOHANNESBURG CENTRE', 'center', null, false, '+27821000004', 'JHB', 'ZA', 'ZAR', 'en')
on conflict (name) do nothing;
