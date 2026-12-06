// v11 SQL migration tests: 4 Future Modules gated OFF by default,
// online_transactions, assets v2 (tags/custodians/maintenance), system_backups, sms_log columns, and RLS.
import {PGlite} from '@electric-sql/pglite';
import fs from 'fs';

const db=new PGlite();
let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const rejects=async(fn,part)=>{try{await fn();return false}catch(e){return part?String(e.message).toLowerCase().includes(part.toLowerCase()):true}};
const q=async(sql,p)=>(await db.query(sql,p)).rows;
const one=async(sql,p)=>(await q(sql,p))[0];

await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema extensions;
 alter default privileges in schema public grant all on tables to service_role;
 alter default privileges in schema public grant all on functions to service_role;
 alter default privileges in schema public grant all on sequences to service_role;
 create function extensions.gen_salt(t text) returns text language sql as $$ select 'S' $$;
 create function extensions.crypt(p text,s text) returns text language sql as $$ select 'h:'||md5(p) $$;
 create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(md5(random()::text),'hex') $$;`);

for(const f of ['schema','auth','birthdays','departments','staff','hierarchy','dev','v2','v3','v4','v5','v6','v7','v8','v9','v10']){
 await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8').replace(/create extension[^;]*;/i,''));
}

// Seed NIPA unit & sample people so v11 seed DO block attaches custodians cleanly
await db.exec(`
 select set_config('khi.allow_leader', 'on', false);
 insert into branches(name,is_main,kind,parent_id,country_code,currency_code,default_lang)
  values ('NIPA',false,'fellowship',1,'ZM','ZMW','en');
 insert into people(branch_id,full_name,address,phone,kind) values
  (1,'Apostle Felix Mwamba','Lusaka','+260971111111','leader'),
  (1,'Elder John Banda','Lusaka','+260972222222','leader'),
  (2,'Grace Phiri','NIPA','+260951234567','member');
 select set_config('khi.allow_leader', '', false);
`);

// Run v11.sql twice (idempotency)
await db.exec(fs.readFileSync('supabase/v11.sql','utf8'));
await db.exec(fs.readFileSync('supabase/v11.sql','utf8'));
ok('v11.sql runs cleanly after v10.sql and is idempotent',true);

// 1. All 4 future modules exist in feature_catalog with default_enabled = false
const stubs=await q(`select key,kind,default_enabled from feature_catalog where key in ('stub.mobile_money','stub.assets','stub.backups_export','stub.sms_sender_id') order by key`);
ok('v11 feature_catalog registers all 4 stub.* modules as OFF by default',
 stubs.length===4&&stubs.every(s=>s.kind==='stub'&&s.default_enabled===false));

// 2. Seeded assets (KHI-AST-001..003) with no duplicates on re-run
const seededAssets=await q(`select asset_tag,name,category,condition,custodian_department_id,custodian_person_id from assets where asset_tag in ('KHI-AST-001','KHI-AST-002','KHI-AST-003') order by asset_tag`);
ok('v11 seeds exactly 3 Church Assets (KHI-AST-001..003) idempotently',
 seededAssets.length===3&&
 seededAssets[0].asset_tag==='KHI-AST-001'&&
 seededAssets[1].asset_tag==='KHI-AST-002'&&
 seededAssets[2].asset_tag==='KHI-AST-003');

// 3. Asset condition CHECK constraint allows both v11 and legacy values, rejects bogus values
await db.query(`update assets set condition='Needs Repair' where asset_tag='KHI-AST-001'`);
await db.query(`update assets set condition='Needs repair' where asset_tag='KHI-AST-001'`);
await db.query(`update assets set condition='Out of Service' where asset_tag='KHI-AST-001'`);
ok('assets_condition_check supports v11 & legacy conditions and rejects invalid status',
 await rejects(()=>db.query(`update assets set condition='Destroyed' where asset_tag='KHI-AST-001'`),'check'));

// 4. online_transactions, asset_maintenance, and system_backups constraints
const insTx=await one(`insert into online_transactions(branch_id,category,payment_method,account_masked,flw_ref,currency_code,gift_amount,provider_fee,vat_fee,dev_fee,total_charged,net_settled,status) values (1,'Offering','mtn_momo','+26097***567','FLW-KHI-20260001','ZMW',100,3,0.48,5,108.48,100,'succeeded') returning id`);
ok('online_transactions accepts valid gateway ledger entry and rejects invalid payment_method or negative gift',
 !!insTx?.id&&
 await rejects(()=>db.query(`insert into online_transactions(branch_id,category,payment_method,account_masked,flw_ref,gift_amount,total_charged,net_settled,status) values (1,'Offering','bitcoin','x','FLW-BAD-1',10,10,10,'succeeded')`),'check')&&
 await rejects(()=>db.query(`insert into online_transactions(branch_id,category,payment_method,account_masked,flw_ref,gift_amount,total_charged,net_settled,status) values (1,'Offering','card','Visa 4242','FLW-BAD-2',0,0,0,'succeeded')`),'check'));

const a1=await one(`select id from assets where asset_tag='KHI-AST-001'`);
const m1=await one(`insert into asset_maintenance(asset_id,branch_id,description,cost,logged_by) values ($1,1,'Replaced fader',250,'admin') returning id`,[a1.id]);
const b1=await one(`insert into system_backups(label,kind,sha256_hash,record_counts,payload) values ('Test Snap','manual','abc123','{"offerings":5}'::jsonb,'{"offerings":[]}'::jsonb) returning id`);
ok('asset_maintenance and system_backups insert cleanly',!!m1?.id&&!!b1?.id);

// 5. sms_log has sender_id, channel, lang, recipient_name columns and settings have backup_config + sms_sender_config
const smsColTest=await one(`insert into sms_log(to_phone,kind,message,status,ok) values ('+260971234567','test','Hello','sent',true) returning sender_id,channel,lang`);
const cfgRows=await q(`select key from settings where key in ('backup_config','sms_sender_config')`);
ok('sms_log defaults sender_id="KHI", channel="sms", lang="en" and settings store backup/sms config',
 smsColTest?.sender_id==='KHI'&&smsColTest?.channel==='sms'&&smsColTest?.lang==='en'&&cfgRows.length===2);

// 6. RLS enforces developer-only access on v11 tables (authenticated non-dev gets 0 rows, anon has no privileges)
await db.exec(`set role anon`);
ok('anon role is revoked from online_transactions, asset_maintenance, and system_backups',
 await rejects(()=>db.query(`select count(*) from online_transactions`))&&
 await rejects(()=>db.query(`select count(*) from asset_maintenance`))&&
 await rejects(()=>db.query(`select count(*) from system_backups`)));
await db.exec(`reset role`);

await db.exec(`set role authenticated`);
const authTx=await q(`select id from online_transactions`);
const authBk=await q(`select id from system_backups`);
ok('non-dev authenticated session cannot read online_transactions or system_backups via RLS',
 authTx.length===0&&authBk.length===0);
await db.exec(`reset role`);

console.log(fails?`\n${fails} FAILED`:'\nAll v11 SQL schema, seed, constraint, and RLS checks verified');
process.exit(fails?1:0);
