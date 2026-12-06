// v8 features: Department Head/Assistant, Admin leaders & engagements privileges, Leader Appointed By, Engagement Banns & RLS in PGlite Postgres
import {PGlite} from '@electric-sql/pglite';import fs from 'fs';
const db=new PGlite();let fails=0;const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const rejects=async(sql,part)=>{try{await db.exec(sql);return false}catch(e){return part?String(e.message).toLowerCase().includes(part.toLowerCase()):true}};
const q=async(sql,p)=>(await db.query(sql,p)).rows;const one=async(sql,p)=>(await q(sql,p))[0];

await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema extensions;
 alter default privileges in schema public grant all on tables to service_role; alter default privileges in schema public grant all on functions to service_role; alter default privileges in schema public grant all on sequences to service_role;
 create function extensions.gen_salt(t text) returns text language sql as $$ select 'S' $$;
 create function extensions.crypt(p text,s text) returns text language sql as $$ select 'h:'||md5(p) $$;
 create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(md5(random()::text),'hex') $$;`);

for(const f of ['schema','auth','birthdays','departments','staff','hierarchy','dev','v2','v3','v4','v5','v6','v7']){
 await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8').replace(/create extension[^;]*;/i,''));
}

// Seed NIPA FELLOWSHIP branch + full & limited admins before running v8.sql
await db.exec(`insert into branches(name,is_main,kind,parent_id) values ('NIPA FELLOWSHIP',false,'fellowship',1)`);
await db.exec(`select create_staff('admin',1,null,'City Admin','cityadmin','Password123',array['accounts','members','events','programs','attendance','reports','void','audit','assets','departments'])`);
await db.exec(`select create_staff('admin',2,null,'Limited Admin','limadmin','Password123',array['events','attendance','reports'])`);

await db.exec(fs.readFileSync('supabase/v8.sql','utf8'));
await db.exec(fs.readFileSync('supabase/v8.sql','utf8'));
ok('v8.sql runs cleanly after v7.sql and is idempotent',true);

// 1. feature.engagement_banns in feature_catalog
const bannsFeat=await one(`select key,default_enabled from feature_catalog where key='feature.engagement_banns'`);
ok('v8.sql adds feature.engagement_banns (default ON) to feature_catalog',bannsFeat?.key==='feature.engagement_banns'&&bannsFeat?.default_enabled===true);

// 2. staff_shape permits leaders & engagements privileges
const nipaBranch=await one(`select id from branches where name='NIPA FELLOWSHIP'`);
const cityAdm=await one(`select privileges from staff where username='cityadmin'`);
const limAdm=await one(`select privileges from staff where username='limadmin'`);
await db.query(`select create_staff('admin',$1,null,'Nipa Admin','nipaadmin','Password123',array['leaders','departments','engagements','events'])`,[nipaBranch.id]);
const nipaAdm=await one(`select privileges from staff where username='nipaadmin'`);
ok('v8.sql allows admin privileges leaders & engagements and grants engagements to full admins only',
 cityAdm?.privileges?.includes('engagements')&&!limAdm?.privileges?.includes('engagements')&&
 nipaAdm?.privileges?.includes('leaders')&&nipaAdm?.privileges?.includes('engagements'));

// 3. church_departments assistant columns + NIPA core department seed
const nipaDepts=await q(`select name,branch_id from church_departments where branch_id=$1 order by id`,[nipaBranch.id]);
ok('v8.sql seeds Protocol & Ushering and Child Ministries under NIPA FELLOWSHIP idempotently',
 nipaDepts.length===2&&nipaDepts.some(d=>d.name==='Protocol & Ushering')&&nipaDepts.some(d=>d.name==='Child Ministries'));

await db.exec(`insert into people(branch_id,full_name,address,phone,email,kind) values (1,'Grace Phiri','Lusaka','0971234567','grace@khi.local','member'),(1,'Peter Mwansa','Lusaka','0972223344','peter@khi.local','member'),(${nipaBranch.id},'Mary Tembo','Lusaka','0951234567','mary@khi.local','member')`);
const grace=await one(`select id from people where full_name='Grace Phiri'`);
const peter=await one(`select id from people where full_name='Peter Mwansa'`);
const mary=await one(`select id from people where full_name='Mary Tembo'`);

await db.query(`update church_departments set head_person_id=$1,head_name='Grace Phiri',head_phone='0971234567',assistant_person_id=$2,assistant_name='Peter Mwansa',assistant_phone='0972223344',assistant_email='peter@khi.local' where branch_id=1 and name='Child Ministries'`,[grace.id,peter.id]);
const cm=await one(`select head_name,assistant_name,assistant_phone,assistant_email from church_departments where branch_id=1 and name='Child Ministries'`);
ok('church_departments stores Head & Assistant Head columns cleanly',
 cm?.head_name==='Grace Phiri'&&cm?.assistant_name==='Peter Mwansa'&&cm?.assistant_phone==='0972223344'&&cm?.assistant_email==='peter@khi.local');

// 4. set_leader records leader_appointed_by and clears on removal
const promoteMsg=(await one(`select set_leader($1,true,'Nipa Admin (NIPA FELLOWSHIP)') as msg`,[mary.id]))?.msg;
const maryAfterPromote=await one(`select kind,leader_appointed_by from people where id=$1`,[mary.id]);
const promoteAudit=await one(`select actor,action,detail from audit_log where action='make_leader' order by id desc limit 1`);
ok('set_leader(true) sets kind=leader, records leader_appointed_by, and writes audit_log',
 promoteMsg?.includes('now a Leader')&&maryAfterPromote?.kind==='leader'&&
 maryAfterPromote?.leader_appointed_by==='Nipa Admin (NIPA FELLOWSHIP)'&&
 promoteAudit?.actor==='Nipa Admin (NIPA FELLOWSHIP)');

await one(`select set_leader($1,false,'Nipa Admin (NIPA FELLOWSHIP)') as msg`,[mary.id]);
const maryAfterDemote=await one(`select kind,leader_appointed_by from people where id=$1`,[mary.id]);
const demoteAudit=await one(`select actor,action from audit_log where action='remove_leader' order by id desc limit 1`);
ok('set_leader(false) demotes back to member, clears leader_appointed_by, and writes audit_log',
 maryAfterDemote?.kind==='member'&&maryAfterDemote?.leader_appointed_by===null&&demoteAudit?.action==='remove_leader');

// 5. engagements & engagement_feedback CRUD + RLS
const seededEngs=await q(`select id,branch_id,groom_name,bride_name,status from engagements`);
ok('v8.sql seeds sample active engagement notice idempotently',
 seededEngs.length===1&&seededEngs[0].groom_name==='Br. Peter Mwansa'&&seededEngs[0].status==='active');

await db.query(`insert into engagement_feedback(engagement_id,branch_id,submitted_by_person_id,submitted_by_name,submitted_by_phone,is_confidential,message,status) values ($1,1,$2,'Grace Phiri','0971234567',true,'Confidential pastoral note','new')`,[seededEngs[0].id,grace.id]);
const fbRow=await one(`select engagement_id,is_confidential,message,status from engagement_feedback`);
ok('engagement_feedback stores confidential feedback linked to engagement',
 fbRow?.engagement_id===seededEngs[0].id&&fbRow?.is_confidential===true&&fbRow?.status==='new');

ok('anon and authenticated roles are refused access to engagements and engagement_feedback',
 await rejects(`set role anon; select * from engagements`).finally(()=>db.exec('reset role'))&&
 await rejects(`set role anon; select * from engagement_feedback`).finally(()=>db.exec('reset role'))&&
 await rejects(`set role authenticated; select * from engagements`).finally(()=>db.exec('reset role'))&&
 await rejects(`set role authenticated; select * from engagement_feedback`).finally(()=>db.exec('reset role')));

console.log(fails?`\n${fails} FAILED`:'\nAll v8 SQL checks verified in a real Postgres engine');
process.exit(fails?1:0);
