// v10 SQL migration tests: Granular Admin-to-Secretary Permission Delegation,
// staff_shape non-delegable CHECK constraints, delegate_secretary_privileges RPC,
// HQ Main Secretary seed, and cascading revocation triggers on Admin update/disable/delete.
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

for(const f of ['schema','auth','birthdays','departments','staff','hierarchy','dev','v2','v3','v4','v5','v6','v7','v8','v9']){
 await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8').replace(/create extension[^;]*;/i,''));
}

// Seed Super Admin, City Centre Admin (holding accounts, members, events, departments, void, reports),
// NIPA Branch, HQ Main Secretary (sec1), HQ Assistant Secretary (sec2), and NIPA Secretary (nipa1)
await db.exec(`
 insert into branches(name,is_main,kind,parent_id,country_code,currency_code,default_lang)
  values ('NIPA',false,'fellowship',1,'ZM','ZMW','en');
 insert into staff(branch_id,role,slot,full_name,username,password_hash,privileges,active) values
  (null,'superadmin',null,'Apostle Felix Mwamba','super',extensions.crypt('demo1234',extensions.gen_salt('bf')),'{}',true),
  (1,'admin',null,'City Centre Admin','cityadmin',extensions.crypt('demo1234',extensions.gen_salt('bf')),array['accounts','members','events','departments','void','reports'],true),
  (1,'secretary','main','Mary Banda','sec1',extensions.crypt('demo1234',extensions.gen_salt('bf')),'{}',true),
  (1,'secretary','assistant','Joe Zulu','sec2',extensions.crypt('demo1234',extensions.gen_salt('bf')),'{}',true),
  (2,'secretary','main','Nipa Secretary','nipa1',extensions.crypt('demo1234',extensions.gen_salt('bf')),'{}',true);
`);

// Run v10.sql twice (idempotency check)
await db.exec(fs.readFileSync('supabase/v10.sql','utf8'));
await db.exec(fs.readFileSync('supabase/v10.sql','utf8'));
ok('v10.sql runs cleanly after v9.sql and is idempotent',true);

const superRow=await one(`select id from staff where username='super'`);
const cityAdm=await one(`select id from staff where username='cityadmin'`);
const sec1=await one(`select id,privileges,delegated_by,delegated_by_name from staff where username='sec1'`);
const sec2=await one(`select id,privileges,delegated_by from staff where username='sec2'`);
const nipaSec=await one(`select id,privileges from staff where username='nipa1'`);

// 1. Seed verification + delegable catalog RPC
const delegableRows=await q(`select unnest(secretary_delegable_privileges()) as privilege_key`);
ok('secretary_delegable_privileges() returns all 10 delegable keys and v10.sql seeds sec1 with events & departments',
 delegableRows.length===10&&
 JSON.stringify(sec1?.privileges)==='["events","departments"]'&&
 sec1?.delegated_by===cityAdm?.id&&
 sec1?.delegated_by_name==='City Centre Admin'&&
 (sec2?.privileges||[]).length===0);

// 2. DB CHECK constraint rejects non-delegable reserved keys on secretary rows
for(const reserved of ['units','admins','leaders','accounts','attendance','assets','budgets']){
 ok(`staff_shape CHECK rejects reserved key "${reserved}" on secretary row`,
  await rejects(()=>db.query(`update staff set privileges=$1 where id=$2`,[[reserved],sec2.id])));
}

// 3. delegate_secretary_privileges RPC security guardrails
await db.exec(`set role authenticated`);
ok('delegate_secretary_privileges refuses non-service_role caller',
 await rejects(()=>db.query(`select delegate_secretary_privileges($1,$2,$3,'admin:cityadmin')`,[cityAdm.id,sec2.id,['events']]),'Forbidden'));
await db.exec(`reset role`);

// Admin cannot delegate a privilege they do not hold ('audit')
ok('delegate_secretary_privileges rejects unheld Admin privilege ("audit")',
 await rejects(()=>db.query(`select delegate_secretary_privileges($1,$2,$3,'admin:cityadmin')`,[cityAdm.id,sec2.id,['audit']]),'does not hold'));

// Admin cannot delegate reserved key ('budgets')
ok('delegate_secretary_privileges rejects reserved key ("budgets")',
 await rejects(()=>db.query(`select delegate_secretary_privileges($1,$2,$3,'admin:cityadmin')`,[cityAdm.id,sec2.id,['budgets']]),'reserved'));

// Cross-unit delegation rejected
ok('delegate_secretary_privileges rejects cross-branch delegation (City Admin -> NIPA Secretary)',
 await rejects(()=>db.query(`select delegate_secretary_privileges($1,$2,$3,'admin:cityadmin')`,[cityAdm.id,nipaSec.id,['events']]),'outside your assigned area'));

// Authorized delegation succeeds and logs audit_log
await db.query(`select delegate_secretary_privileges($1,$2,$3,'admin:cityadmin')`,[cityAdm.id,sec2.id,['members','events','void','reports']]);
const sec2After=await one(`select privileges,delegated_by,delegated_by_name from staff where id=$1`,[sec2.id]);
const aud1=await one(`select action,detail from audit_log where action='secretary_permissions_updated' order by id desc limit 1`);
ok('delegate_secretary_privileges saves valid subset onto Assistant Secretary and writes audit_log',
 JSON.stringify(sec2After?.privileges)==='["members","events","void","reports"]'&&
 sec2After?.delegated_by===cityAdm.id&&
 aud1?.action==='secretary_permissions_updated');

// Super Admin can grant all 10 delegable keys
const all10=delegableRows.map(r=>r.privilege_key);
await db.query(`select delegate_secretary_privileges($1,$2,$3,'superadmin:super')`,[superRow.id,nipaSec.id,all10]);
const nipaAfter=await one(`select privileges,delegated_by from staff where id=$1`,[nipaSec.id]);
ok('Super Admin can delegate all 10 delegable keys',
 (nipaAfter?.privileges||[]).length===10&&nipaAfter?.delegated_by===superRow.id);

// 4. Cascading revocation triggers
// 4a) Admin loses 'events' -> sec1 loses 'events' (keeps 'departments') and sec2 loses 'events' (keeps 'members','void','reports')
await db.query(`update staff set privileges=array['accounts','members','departments','void','reports'] where id=$1`,[cityAdm.id]);
const sec1Rev1=await one(`select privileges from staff where id=$1`,[sec1.id]);
const sec2Rev1=await one(`select privileges from staff where id=$1`,[sec2.id]);
ok('Cascade trigger on Admin privilege removal strips removed power ("events") from delegated secretaries',
 JSON.stringify(sec1Rev1?.privileges)==='["departments"]'&&
 JSON.stringify(sec2Rev1?.privileges)==='["members","void","reports"]');

// 4b) Admin is disabled (active=false) -> all delegated powers stripped & delegated_by cleared
await db.query(`update staff set active=false where id=$1`,[cityAdm.id]);
const sec1Rev2=await one(`select privileges,delegated_by from staff where id=$1`,[sec1.id]);
const sec2Rev2=await one(`select privileges,delegated_by from staff where id=$1`,[sec2.id]);
const revAudits=await q(`select count(*)::int as n from audit_log where action='secretary_permissions_updated'`);
ok('Cascade trigger on Admin disable strips all delegated powers and logs audit_log',
 (sec1Rev2?.privileges||[]).length===0&&sec1Rev2?.delegated_by===null&&
 (sec2Rev2?.privileges||[]).length===0&&sec2Rev2?.delegated_by===null&&
 (revAudits[0]?.n||0)>=3);

// 4c) Re-delegate via active Admin then delete Admin -> delete trigger clears secretary privileges before delete
await db.query(`update staff set active=true,privileges=array['accounts','departments'] where id=$1`,[cityAdm.id]);
await db.query(`select delegate_secretary_privileges($1,$2,$3,'admin:cityadmin')`,[cityAdm.id,sec1.id,['departments']]);
await db.query(`delete from staff where id=$1`,[cityAdm.id]);
const sec1Rev3=await one(`select privileges,delegated_by from staff where id=$1`,[sec1.id]);
ok('Cascade trigger on Admin delete strips delegated powers before row removal',
 (sec1Rev3?.privileges||[]).length===0&&sec1Rev3?.delegated_by===null);

console.log(fails?`\n${fails} FAILED`:'\nAll v10 SQL delegation checks verified in Postgres');
process.exit(fails?1:0);
