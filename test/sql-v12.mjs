// v12 SQL migration tests: feature_flag_explicit(p_key, p_unit) RPC
// Verifies unit-hierarchy resolution, global override, NULL when unset, idempotency,
// and that service_role/anon/authenticated still cannot directly access feature_flags/feature_catalog.
import {PGlite} from '@electric-sql/pglite';
import fs from 'fs';

const db=new PGlite();
let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const q=async(sql,p)=>(await db.query(sql,p)).rows;
const one=async(sql,p)=>(await q(sql,p))[0];
const as=async(role,claims,fn)=>{
 await db.query(`select set_config('request.jwt.claims',$1,false)`,[claims?JSON.stringify(claims):'']);
 await db.exec(`set role ${role}`);
 try{return await fn()}finally{
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claims','',false)`);
 }
};
const denied=async(role,claims,sql)=>as(role,claims,async()=>{
 try{await db.exec(sql);return false}
 catch(e){return /permission denied|row-level security|not found|violates/i.test(e.message)}
});

await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema extensions;
 alter default privileges in schema public grant all on tables to service_role;
 alter default privileges in schema public grant all on functions to service_role;
 alter default privileges in schema public grant all on sequences to service_role;
 create function extensions.gen_salt(t text) returns text language sql as $$ select 'S' $$;
 create function extensions.crypt(p text,s text) returns text language sql as $$ select 'h:'||md5(p) $$;
 create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(md5(random()::text),'hex') $$;`);

for(const f of ['schema','auth','birthdays','departments','staff','hierarchy','dev','v2','v3','v4','v5','v6','v7','v8','v9','v10','v11']){
 await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8').replace(/create extension[^;]*;/i,''));
}

// Seed test unit hierarchy under KHI CITY CENTRE (id=1): NIPA -> under 1, Matero -> under 1, Chilenje -> under Matero
const testUnits=await q(`
 with ins1 as (
  insert into branches(name,is_main,kind,parent_id,country_code,currency_code,default_lang) values
   ('V12 Nipa',false,'fellowship',1,'ZM','ZMW','en'),
   ('V12 Matero',false,'branch',1,'ZM','ZMW','en')
  returning id, name
 ),
 mat as (select id from ins1 where name='V12 Matero'),
 ins2 as (
  insert into branches(name,is_main,kind,parent_id,country_code,currency_code,default_lang)
  select 'V12 Chilenje',false,'fellowship',mat.id,'ZM','ZMW','en' from mat
  returning id, name
 )
 select id, name from ins1 union all select id, name from ins2;
`);
const uidBy=name=>testUnits.find(x=>x.name===name).id;
const nipaId=uidBy('V12 Nipa'),matId=uidBy('V12 Matero'),chiId=uidBy('V12 Chilenje');

// Run v12.sql twice (idempotency)
await db.exec(fs.readFileSync('supabase/v12.sql','utf8'));
await db.exec(fs.readFileSync('supabase/v12.sql','utf8'));
ok('v12.sql runs cleanly after v11.sql and is idempotent',true);

// 1. Table access to feature_flags & feature_catalog stays revoked for service_role, anon, authenticated (non-dev)
ok('service_role still has NO direct table access to feature_flags or feature_catalog',
 await denied('service_role',null,'select * from feature_flags')&&
 await denied('service_role',null,'select * from feature_catalog'));
ok('anon and authenticated cannot call feature_flag_explicit',
 await denied('anon',null,`select feature_flag_explicit('stub.assets',1)`)&&
 await denied('authenticated',null,`select feature_flag_explicit('stub.assets',1)`)&&
 await denied('authenticated',{khi_role:'developer'},`select feature_flag_explicit('stub.assets',1)`));

// 2. When no explicit row exists in feature_flags, returns NULL (never falls back to default_enabled)
const unset=await as('service_role',null,()=>one(`
 select
  feature_flag_explicit('app.member',1) as a,
  feature_flag_explicit('stub.assets',null) as s1,
  feature_flag_explicit('stub.sms_sender_id',$1) as s2,
  feature_flag_explicit('nonexistent.key',1) as n
`,[chiId]));
ok('feature_flag_explicit returns NULL when no row exists in feature_flags (no default_enabled fallback)',
 unset.a===null&&unset.s1===null&&unset.s2===null&&unset.n===null);

// 3. Developer sets global and per-unit flags, then service_role queries feature_flag_explicit
const DEV={khi_role:'developer'};
await as('authenticated',DEV,async()=>{
 await db.query(`
  insert into feature_flags(key,unit_id,enabled) values
   ('stub.sms_sender_id',null,true),
   ('stub.assets',null,true),
   ('stub.assets',1,true),
   ('stub.assets',$1,false),
   ('stub.assets',$2,false);
 `,[matId,nipaId]);
});

const res=await as('service_role',null,()=>one(`
 select
  feature_flag_explicit('stub.sms_sender_id',null) as sms_gl,
  feature_flag_explicit('stub.sms_sender_id',$1) as sms_u4,
  feature_flag_explicit('stub.assets',null) as ast_gl,
  feature_flag_explicit('stub.assets',1) as ast_c1,
  feature_flag_explicit('stub.assets',$2) as ast_f2,
  feature_flag_explicit('stub.assets',$3) as ast_b3,
  feature_flag_explicit('stub.assets',$1) as ast_f4
`,[chiId,nipaId,matId]));
ok('feature_flag_explicit resolves global TRUE for stub.sms_sender_id and nearest unit override for stub.assets',
 res.sms_gl===true&&res.sms_u4===true&&res.ast_gl===true&&res.ast_c1===true&&res.ast_f2===false&&res.ast_b3===false&&res.ast_f4===false);

// 4. Child override ON beats parent OFF (Chilenje ON beats Matero OFF)
await as('authenticated',DEV,()=>db.query(`insert into feature_flags(key,unit_id,enabled) values ('stub.assets',$1,true)`,[chiId]));
const res2=await as('service_role',null,()=>one(`
 select feature_flag_explicit('stub.assets',$1) as b3, feature_flag_explicit('stub.assets',$2) as f4
`,[matId,chiId]));
ok('child unit override ON beats parent branch OFF while sibling/parent keeps OFF',
 res2.b3===false&&res2.f4===true);

// 5. Verify supabase/reset_empty.sql cleanly empties all operational tables & units while preserving root logins
await db.exec(fs.readFileSync('supabase/reset_empty.sql','utf8'));
const afterEmpty=await one(`
 select
  (select count(*)::int from branches) as branches,
  (select count(*)::int from members) as members,
  (select count(*)::int from offerings) as offerings,
  (select count(*)::int from engagements) as engagements,
  (select count(*)::int from assets) as assets,
  (select count(*)::int from church_departments) as depts,
  (select count(*)::int from feature_flags) as flags,
  (select count(*)::int from staff where role='superadmin') as supers,
  (select count(*)::int from staff where role<>'superadmin') as other_staff,
  (select count(*)::int from feature_catalog) as catalog_rows
`);
ok('reset_empty.sql empties all units & operational tables while preserving Super Admin & feature_catalog',
 afterEmpty.branches===0&&afterEmpty.members===0&&afterEmpty.offerings===0&&afterEmpty.engagements===0&&
 afterEmpty.assets===0&&afterEmpty.depts===0&&afterEmpty.flags===0&&afterEmpty.other_staff===0&&
 afterEmpty.supers>=1&&afterEmpty.catalog_rows>0);

console.log(fails?`\n${fails} FAILED`:'\nAll v12 feature_flag_explicit SQL & permission checks verified');
process.exit(fails?1:0);
