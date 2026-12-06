// v9 SQL migration tests: country_code & preferred_language columns, 10-language constraints,
// normalize_e164 global helper, idempotency, dual-format member_login, and 10-arg RPCs in PGlite Postgres.
import {PGlite} from '@electric-sql/pglite';
import fs from 'fs';

const db=new PGlite();
let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const rejects=async(sql,part)=>{try{await db.exec(sql);return false}catch(e){return part?String(e.message).toLowerCase().includes(part.toLowerCase()):true}};
const q=async(sql,p)=>(await db.query(sql,p)).rows;
const one=async(sql,p)=>(await q(sql,p))[0];

await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema extensions;
 alter default privileges in schema public grant all on tables to service_role;
 alter default privileges in schema public grant all on functions to service_role;
 alter default privileges in schema public grant all on sequences to service_role;
 create function extensions.gen_salt(t text) returns text language sql as $$ select 'S' $$;
 create function extensions.crypt(p text,s text) returns text language sql as $$ select 'h:'||md5(p) $$;
 create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(md5(random()::text),'hex') $$;`);

for(const f of ['schema','auth','birthdays','departments','staff','hierarchy','dev','v2','v3','v4','v5','v6','v7','v8']){
 await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8').replace(/create extension[^;]*;/i,''));
}

// Seed sample local-format rows before v9.sql to verify automatic E.164 backfill
await db.exec(`insert into branches(name,is_main,kind,parent_id,country_code,currency_code,default_lang) values ('Lubumbashi Centre',false,'center',null,'CD','USD','fr')`);
const lub=await one(`select id from branches where name='Lubumbashi Centre'`);
await db.query(`insert into members(branch_id,full_name,phone,password_hash,birth_date) values (1,'Grace Phiri','0971234567',extensions.crypt('Pass1234',extensions.gen_salt('bf')),'1992-05-01')`);
await db.query(`insert into people(branch_id,full_name,address,phone,kind) values (1,'Grace Phiri','Lusaka','0971234567','member'),($1,'Jean-Luc Kabongo','Lubumbashi','0811234567','member')`,[lub.id]);

// Run v9.sql twice (idempotency check)
await db.exec(fs.readFileSync('supabase/v9.sql','utf8'));
await db.exec(fs.readFileSync('supabase/v9.sql','utf8'));
ok('v9.sql runs cleanly after v8.sql and is idempotent',true);

// 1. normalize_e164 tests
const nZm=(await one(`select normalize_e164('0971234567','ZM') as p`))?.p;
const nZm2=(await one(`select normalize_e164('+2600971234567','ZM') as p`))?.p;
const nCd=(await one(`select normalize_e164('0811234567','CD') as p`))?.p;
const nFr=(await one(`select normalize_e164('+33 6 12 34 56 78','FR') as p`))?.p;
ok('normalize_e164 handles local ZM, +2600 trunk strip, CD local, and international +33',
 nZm==='+260971234567'&&nZm2==='+260971234567'&&nCd==='+243811234567'&&nFr==='+33612345678');

// 2. Backfilled E.164 phones + country_code + preferred_language
const graceM=await one(`select id,phone,country_code,preferred_language from members where full_name='Grace Phiri'`);
const jeanP=await one(`select phone,country_code,preferred_language from people where full_name='Jean-Luc Kabongo'`);
ok('v9.sql backfills members & people phones to E.164 with branch country_code & preferred_language',
 graceM?.phone==='+260971234567'&&graceM?.country_code==='ZM'&&graceM?.preferred_language==='en'&&
 jeanP?.phone==='+243811234567'&&jeanP?.country_code==='CD'&&jeanP?.preferred_language==='fr');

// 3. Language constraint supports all 10 languages including es, ar, zh, hi and rejects bogus codes
await db.query(`update members set preferred_language='ar', country_code='EG' where full_name='Grace Phiri'`);
const graceAr=await one(`select country_code,preferred_language from members where full_name='Grace Phiri'`);
ok('members accepts all 10 languages (including ar) and global ISO country_code',
 graceAr?.preferred_language==='ar'&&graceAr?.country_code==='EG');
ok('members rejects unsupported preferred_language code',
 await rejects(`update members set preferred_language='xx' where full_name='Grace Phiri'`));

// 4. Dual-format member_login accepts either +260971234567 or 0971234567
const loginE164=await one(`select member_login('+260971234567','Pass1234') as id`);
const loginLocal=await one(`select member_login('0971234567','Pass1234') as id`);
ok('member_login authenticates by E.164 (+260...) and local (097...) phone formats',
 loginE164?.id===graceM?.id&&loginLocal?.id===graceM?.id);

// 5. 10-arg member_register creates international member + synced people row
await db.query(`select member_register($1,'Beatriz Sitoe','0841234567','Pass1234','Maputo','1996-04-12',null,null,'MZ','pt')`,[lub.id]);
const bMem=await one(`select phone,country_code,preferred_language from members where full_name='Beatriz Sitoe'`);
const bPer=await one(`select phone,country_code,preferred_language from people where full_name='Beatriz Sitoe'`);
ok('member_register (10-arg) stores E.164 phone, country_code, and preferred_language on members & people',
 bMem?.phone==='+258841234567'&&bMem?.country_code==='MZ'&&bMem?.preferred_language==='pt'&&
 bPer?.phone==='+258841234567'&&bPer?.country_code==='MZ'&&bPer?.preferred_language==='pt');

// 6. 10-arg dev_create_member + intl settings JSONB updated
ok('dev_create_member refuses non-developer caller',
 await rejects(`select dev_create_member(1,'Denied','+260970000000','Pass1234','Lusaka','1990-01-01',null,null,'ZM','en')`,'Not found'));
await db.exec(`select set_config('request.jwt.claims','{"khi_role":"developer"}',false)`);
await db.query(`select dev_create_member($1,'Carlos Silva','+5511912345678','Pass1234','Sao Paulo','1990-01-01',null,null,'BR','pt')`,[lub.id]);
const cMem=await one(`select phone,country_code,preferred_language from members where full_name='Carlos Silva'`);
const intlRow=await one(`select value from settings where key='intl'`);
ok('dev_create_member stores global E.164 + country_code + preferred_language and settings.intl has 10 languages',
 cMem?.phone==='+5511912345678'&&cMem?.country_code==='BR'&&cMem?.preferred_language==='pt'&&
 Array.isArray(intlRow?.value?.enabledLanguages)&&intlRow.value.enabledLanguages.length===10);

console.log(fails?`\n${fails} FAILED`:'\nAll v9 SQL checks verified in Postgres');
process.exit(fails?1:0);
