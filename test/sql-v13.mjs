// v13 SQL migration tests: Department Roster Attribution (assigned_by, assigned_by_role, index, RLS/revokes)
import {PGlite} from '@electric-sql/pglite';
import fs from 'fs';

const db=new PGlite();
let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const q=async(sql,p)=>(await db.query(sql,p)).rows;
const one=async(sql,p)=>(await q(sql,p))[0];
const denied=async(role,sql)=>{
 await db.exec(`set role ${role}`);
 try{await db.exec(sql);return false}
 catch(e){return /permission denied|row-level security|not found|violates/i.test(e.message)}
 finally{await db.exec('reset role')}
};

await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema extensions;
 alter default privileges in schema public grant all on tables to service_role;
 alter default privileges in schema public grant all on functions to service_role;
 alter default privileges in schema public grant all on sequences to service_role;
 create function extensions.gen_salt(t text) returns text language sql as $$ select 'S' $$;
 create function extensions.crypt(p text,s text) returns text language sql as $$ select 'h:'||md5(p) $$;
 create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(md5(random()::text),'hex') $$;`);

for(const f of ['schema','auth','birthdays','departments','staff','hierarchy','dev','v2','v3','v4','v5','v6','v7','v8','v9','v10','v11','v12']){
 await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8').replace(/create extension[^;]*;/i,''));
}

// Seed a department and legacy roster row BEFORE running v13.sql to test backfill
const dep=await one(`insert into church_departments(branch_id,name,standard_duties,sms_status) values (1,'V13 Test Ministries','Sunday School','active') returning id`);
const legacy=await one(`insert into department_rosters(department_id,branch_id,duty_date,day_label,target_type,start_time,lead_name) values ($1,1,'2030-01-05','Legacy Sunday','custom','09:00','Grace Phiri') returning id`,[dep.id]);

// Run v13.sql twice to verify idempotency
await db.exec(fs.readFileSync('supabase/v13.sql','utf8'));
await db.exec(fs.readFileSync('supabase/v13.sql','utf8'));
ok('v13.sql runs cleanly after v12.sql and is idempotent',true);

// 1. Columns exist on department_rosters
const cols=await q(`select column_name from information_schema.columns where table_schema='public' and table_name='department_rosters' and column_name in ('assigned_by','assigned_by_role')`);
ok('v13.sql adds assigned_by and assigned_by_role columns to department_rosters',cols.length===2);

// 2. Legacy rows backfilled to Church Administration
const backfilled=await one(`select assigned_by, assigned_by_role from department_rosters where id=$1`,[legacy.id]);
ok('v13.sql backfills legacy null/blank assigned_by rows to Church Administration',backfilled.assigned_by==='Church Administration'&&backfilled.assigned_by_role===null);

// 3. Index created
const idx=await one(`select indexname from pg_indexes where tablename='department_rosters' and indexname='department_rosters_branch_dept_idx'`);
ok('v13.sql creates department_rosters_branch_dept_idx index',!!idx);

// 4. Insert with Dept Head attribution persists accurately
const headRow=await one(`insert into department_rosters(department_id,branch_id,duty_date,day_label,target_type,start_time,lead_name,assigned_by,assigned_by_role) values ($1,1,'2030-01-12','Children Rally','custom','09:00','Peter Mwansa','Grace Phiri (Department Head)','Department Head') returning assigned_by, assigned_by_role`,[dep.id]);
ok('department_rosters stores Dept Head attribution in assigned_by and assigned_by_role',
 headRow.assigned_by==='Grace Phiri (Department Head)'&&headRow.assigned_by_role==='Department Head');

// 5. Security: public/anon still cannot read or mutate department tables
ok('anon has no access to department_rosters or church_departments',
 await denied('anon','select * from department_rosters')&&
 await denied('anon','select * from church_departments')&&
 await denied('anon','select * from department_roster_tasks'));

console.log(fails?`\n${fails} FAILED`:'\nAll v13 Department Attribution SQL checks verified');
process.exit(fails?1:0);
