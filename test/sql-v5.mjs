// v5 features: International Country, Multi-Currency & Multi-Language (i18n) Support in PGlite Postgres
import {PGlite} from '@electric-sql/pglite';import fs from 'fs';
const db=new PGlite();let fails=0;const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const q=async(sql,p)=>(await db.query(sql,p)).rows;const one=async(sql,p)=>(await q(sql,p))[0];

await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema extensions;
 alter default privileges in schema public grant all on tables to service_role; alter default privileges in schema public grant all on functions to service_role; alter default privileges in schema public grant all on sequences to service_role;
 create function extensions.gen_salt(t text) returns text language sql as $$ select 'S' $$;
 create function extensions.crypt(p text,s text) returns text language sql as $$ select 'h:'||md5(p) $$;
 create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(md5(random()::text),'hex') $$;`);

for(const f of ['schema','auth','birthdays','departments','staff','hierarchy','dev','v2','v3','v4']){
 await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8').replace(/create extension[^;]*;/i,''));
}

await db.exec(fs.readFileSync('supabase/v5.sql','utf8'));
await db.exec(fs.readFileSync('supabase/v5.sql','utf8'));
ok('v5.sql runs cleanly after v4.sql and is idempotent',true);

const hq=await one(`select name,country_code,currency_code,default_lang from branches where is_main=true limit 1`);
ok('HQ branch defaults to ZM / ZMW / en',hq?.country_code==='ZM'&&hq?.currency_code==='ZMW'&&hq?.default_lang==='en');

const jhb=await one(`select name,kind,country_code,currency_code,default_lang,momo_number from branches where name='KHI JOHANNESBURG CENTRE'`);
ok('v5.sql seeds KHI JOHANNESBURG CENTRE (ZA / ZAR / en)',
 jhb?.kind==='center'&&jhb?.country_code==='ZA'&&jhb?.currency_code==='ZAR'&&jhb?.default_lang==='en'&&jhb?.momo_number==='+27821000004');

const intl=await one(`select value from settings where key='intl'`);
ok('v5.sql seeds settings.intl with HQ ZM and supported currencies/languages',
 intl?.value?.hqCountry==='ZM'&&intl?.value?.consolidationCurrency==='ZMW'&&intl?.value?.ratesToZmw?.USD===27&&intl?.value?.enabledLanguages?.includes('fr'));

console.log(fails?`\n${fails} FAILED`:'\nAll v5 SQL checks verified in a real Postgres engine');
process.exit(fails?1:0);
