// v7 features: Child Ministries department & Day-by-Day Departmental Duty Roster in PGlite Postgres
import {PGlite} from '@electric-sql/pglite';import fs from 'fs';
const db=new PGlite();let fails=0;const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const rejects=async(sql,part)=>{try{await db.exec(sql);return false}catch(e){return part?String(e.message).toLowerCase().includes(part.toLowerCase()):true}};
const q=async(sql,p)=>(await db.query(sql,p)).rows;const one=async(sql,p)=>(await q(sql,p))[0];

await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema extensions;
 alter default privileges in schema public grant all on tables to service_role; alter default privileges in schema public grant all on functions to service_role; alter default privileges in schema public grant all on sequences to service_role;
 create function extensions.gen_salt(t text) returns text language sql as $$ select 'S' $$;
 create function extensions.crypt(p text,s text) returns text language sql as $$ select 'h:'||md5(p) $$;
 create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(md5(random()::text),'hex') $$;`);

for(const f of ['schema','auth','birthdays','departments','staff','hierarchy','dev','v2','v3','v4','v5','v6']){
 await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8').replace(/create extension[^;]*;/i,''));
}

await db.exec(fs.readFileSync('supabase/v7.sql','utf8'));
await db.exec(fs.readFileSync('supabase/v7.sql','utf8'));
ok('v7.sql runs cleanly after v6.sql and is idempotent',true);

const depts=await q(`select id,name,branch_id,standard_duties,sms_status from church_departments order by id`);
const childDept=depts.find(d=>d.name==='Child Ministries');
ok('v7.sql seeds 7th department Child Ministries under KHI City Centre',
 depts.length===7&&!!childDept&&childDept.sms_status==='active'&&childDept.standard_duties.includes('Sunday School'));

// Insert roster & tasks
await db.exec(`insert into people(branch_id,full_name,address,phone,email,kind) values (1,'Grace Phiri','Lusaka','0971234567','grace@khi.local','member'),(1,'Mary Tembo','Lusaka','0951234567','mary@khi.local','member')`);
const grace=await one(`select id from people where full_name='Grace Phiri'`);
const mary=await one(`select id from people where full_name='Mary Tembo'`);

const rIns=await one(`insert into department_rosters(department_id,branch_id,duty_date,day_label,target_type,start_time,lead_person_id,lead_name,lead_phone) values ($1,1,'2030-06-02','Sunday Service','custom','08:30',$2,'Grace Phiri','0971234567') returning id`,[childDept.id,grace.id]);
await db.query(`insert into department_roster_tasks(roster_id,person_id,full_name,phone,task_title,reporting_time,sort_order) values ($1,$2,'Grace Phiri','0971234567','Check-in Desk & Parent Tags','08:00',0),($1,$3,'Mary Tembo','0951234567','Juniors Class Bible Lesson','08:30',1)`,[rIns.id,grace.id,mary.id]);

const tasks=await q(`select full_name,task_title,reporting_time from department_roster_tasks where roster_id=$1 order by sort_order`,[rIns.id]);
ok('department_rosters and department_roster_tasks store Lead in Charge and member task assignments',
 tasks.length===2&&tasks[0].task_title.includes('Check-in')&&tasks[1].full_name==='Mary Tembo');

// Cascade delete test
await db.query(`delete from department_rosters where id=$1`,[rIns.id]);
const remTasks=await q(`select id from department_roster_tasks where roster_id=$1`,[rIns.id]);
ok('deleting a roster day cascades and removes its tasks',remTasks.length===0);

ok('anon role is refused access to department_rosters and department_roster_tasks',
 await rejects(`set role anon; select * from department_rosters`).finally(()=>db.exec('reset role'))&&
 await rejects(`set role anon; select * from department_roster_tasks`).finally(()=>db.exec('reset role')));

console.log(fails?`\n${fails} FAILED`:'\nAll v7 SQL checks verified in a real Postgres engine');
process.exit(fails?1:0);
