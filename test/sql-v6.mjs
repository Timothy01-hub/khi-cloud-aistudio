// v6 features: Church Departments, Duty Assignments & Automated SMS Reminder Engine in PGlite Postgres
import {PGlite} from '@electric-sql/pglite';import fs from 'fs';
const db=new PGlite();let fails=0;const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const rejects=async(sql,part)=>{try{await db.exec(sql);return false}catch(e){return part?String(e.message).toLowerCase().includes(part.toLowerCase()):true}};
const q=async(sql,p)=>(await db.query(sql,p)).rows;const one=async(sql,p)=>(await q(sql,p))[0];

await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema extensions;
 alter default privileges in schema public grant all on tables to service_role; alter default privileges in schema public grant all on functions to service_role; alter default privileges in schema public grant all on sequences to service_role;
 create function extensions.gen_salt(t text) returns text language sql as $$ select 'S' $$;
 create function extensions.crypt(p text,s text) returns text language sql as $$ select 'h:'||md5(p) $$;
 create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(md5(random()::text),'hex') $$;`);

for(const f of ['schema','auth','birthdays','departments','staff','hierarchy','dev','v2','v3','v4','v5']){
 await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8').replace(/create extension[^;]*;/i,''));
}

// Seed an admin with full 9+ privileges and a limited admin before running v6
await db.exec(`select create_staff('admin',1,null,'City Admin','cityadmin','Password123',array['accounts','members','events','programs','attendance','reports','void','audit','assets'])`);
await db.exec(`select create_staff('admin',1,null,'Limited Admin','limadmin','Password123',array['events','attendance','reports'])`);

await db.exec(fs.readFileSync('supabase/v6.sql','utf8'));
await db.exec(fs.readFileSync('supabase/v6.sql','utf8'));
ok('v6.sql runs cleanly after v5.sql and is idempotent',true);

const feat=await one(`select key,default_enabled from feature_catalog where key='feature.dept_sms'`);
ok('v6.sql adds feature.dept_sms (default ON) to feature_catalog',feat?.key==='feature.dept_sms'&&feat?.default_enabled===true);

const fullAdmin=await one(`select privileges from staff where username='cityadmin'`);
const limAdmin=await one(`select privileges from staff where username='limadmin'`);
ok('v6.sql appends departments privilege to full admins only, preserving limited admins',
 fullAdmin?.privileges?.includes('departments')&&!limAdmin?.privileges?.includes('departments'));

const depts=await q(`select name,branch_id,sms_status from church_departments order by id`);
ok('v6.sql seeds 6 KHI City Centre departments',
 depts.length===6&&['Protocol & Ushering','Media & Sound','Praise & Worship','Intercessory & Prayer','Finance & Treasury','Hospitality & Welfare'].every(n=>depts.some(d=>d.name===n&&d.sms_status==='active')));

const cfg=await one(`select value from settings where key='dept_sms'`);
ok('v6.sql seeds settings.dept_sms with enabled=true and dispatchTime=09:00',
 cfg?.value?.enabled===true&&cfg?.value?.dispatchTime==='09:00');

// Test inserting department member, duty assignment, and dispatch log
await db.exec(`insert into people(branch_id,full_name,address,phone,email,kind) values (1,'Grace Phiri','Lusaka','0971234567','grace@khi.local','member')`);
await db.exec(`insert into events(branch_id,title,event_date,event_time,location) values (1,'Revival','2030-05-05','18:00','Main Hall')`);
const dept1=await one(`select id from church_departments where name='Media & Sound'`);
const ev1=await one(`select id from events where title='Revival'`);
const pe1=await one(`select id from people where full_name='Grace Phiri'`);
await db.exec(`insert into department_members(department_id,person_id,full_name,phone,email) values (${dept1.id},${pe1.id},'Grace Phiri','0971234567','grace@khi.local')`);
await db.exec(`insert into duty_assignments(department_id,target_type,target_id,custom_duties,sms_enabled) values (${dept1.id},'event',${ev1.id},'Run sound desk',true)`);
await db.exec(`insert into dept_sms_dispatches(department_id,branch_id,cadence_kind,lang,message,recipients_count,sms_sent,email_fallback) values (${dept1.id},1,'two_day','en','Reminder',1,1,0)`);
const da=await one(`select custom_duties,status,two_day_count from duty_assignments where target_id=${ev1.id}`);
ok('duty_assignments & dept_sms_dispatches tables store event duty & logs',da?.custom_duties==='Run sound desk'&&da?.status==='scheduled'&&da?.two_day_count===0);

ok('anon role is refused access to church_departments',
 await rejects(`set role anon; select * from church_departments`).finally(()=>db.exec('reset role')));

console.log(fails?`\n${fails} FAILED`:'\nAll v6 SQL checks verified in a real Postgres engine');
process.exit(fails?1:0);
