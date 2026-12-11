// v14 SQL migration tests: Hierarchical fellowship delegation ('fellowships' privilege for Centre/Branch Admins)
// while keeping 'units', 'admins', 'features', 'profile' strictly reserved for Super Admin and Secretary delegation capped at 10 keys.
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

for(const f of ['schema','auth','birthdays','departments','staff','hierarchy','dev','v2','v3','v4','v5','v6','v7','v8','v9','v10','v11','v12','v13']){
 await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8').replace(/create extension[^;]*;/i,''));
}

// Seed NIPA fellowship, City Centre Admin (branch 1, center), NIPA Admin (branch 2, fellowship), and HQ Secretary
await db.exec(`
 insert into branches(name,is_main,kind,parent_id,country_code,currency_code,default_lang)
  values ('NIPA FELLOWSHIP',false,'fellowship',1,'ZM','ZMW','en');
 insert into staff(branch_id,role,slot,full_name,username,password_hash,privileges,active) values
  (null,'superadmin',null,'Apostle Felix Mwamba','super',extensions.crypt('demo1234',extensions.gen_salt('bf')),'{}',true),
  (1,'admin',null,'City Centre Admin','cityadmin',extensions.crypt('demo1234',extensions.gen_salt('bf')),array['accounts','members','events','reports'],true),
  ((select id from branches where name='NIPA FELLOWSHIP'),'admin',null,'Nipa Admin','nipaadmin',extensions.crypt('demo1234',extensions.gen_salt('bf')),array['events','reports'],true),
  (1,'secretary','main','Mary Banda','sec1',extensions.crypt('demo1234',extensions.gen_salt('bf')),'{}',true);
`);

// Execute v14.sql twice to verify idempotency
await db.exec(fs.readFileSync('supabase/v14.sql','utf8'));
await db.exec(fs.readFileSync('supabase/v14.sql','utf8'));
ok('v14.sql runs cleanly after v13.sql and is idempotent',true);

const cityAdm=await one(`select privileges from staff where username='cityadmin'`);
const nipaAdm=await one(`select privileges from staff where username='nipaadmin'`);
ok('v14.sql grants "fellowships" by default to active Centre Admin, not fellowship-level Admin',
 Array.isArray(cityAdm?.privileges)&&cityAdm.privileges.includes('fellowships')&&
 Array.isArray(nipaAdm?.privileges)&&!nipaAdm.privileges.includes('fellowships'));

for(const bad of ['units','admins','features','profile']){
 ok(`staff_shape CHECK still refuses reserved key "${bad}" on Admin row`,
  await rejects(()=>db.query(`select create_staff('admin',1,null,'Bad Admin',$1,'Password123',array['fellowships',$2])`,['bad_'+bad,bad])));
}

ok('staff_shape CHECK refuses "fellowships" on Secretary row (delegable keys remain strictly capped)',
 await rejects(()=>db.query(`update staff set privileges=array['fellowships'] where username='sec1'`)));

// Super Admin creates KHI NDOLA CENTRE and child CBU Campus Fellowship + City Admin creates UNZA Fellowship
await db.exec(`
 insert into branches(name,kind,parent_id,is_main,country_code,currency_code,default_lang)
  values ('KHI NDOLA CENTRE','center',null,false,'ZM','ZMW','bem');
 insert into branches(name,kind,parent_id,is_main,country_code,currency_code,default_lang)
  values ('CBU Campus','fellowship',(select id from branches where name='KHI NDOLA CENTRE'),false,'ZM','ZMW','bem'),
         ('UNZA','fellowship',1,false,'ZM','ZMW','en');
`);

const ndola=await one(`select id,kind,parent_id,country_code,currency_code,unit_label(name,kind) lbl from branches where name='KHI NDOLA CENTRE'`);
const cbu=await one(`select kind,parent_id,country_code,currency_code,unit_label(name,kind) lbl from branches where name='CBU Campus'`);
const unza=await one(`select kind,parent_id,country_code,currency_code,unit_label(name,kind) lbl from branches where name='UNZA'`);
const scopeRows=await one(`select unit_scope(1) sc`);
ok('Postgres hierarchy stores KHI NDOLA CENTRE -> CBU Campus Fellowship and City Centre -> UNZA Fellowship',
 ndola?.kind==='center'&&ndola?.lbl==='KHI NDOLA CENTRE'&&
 cbu?.kind==='fellowship'&&cbu?.parent_id===ndola.id&&cbu?.lbl==='CBU Campus Fellowship'&&
 unza?.kind==='fellowship'&&unza?.parent_id===1&&unza?.lbl==='UNZA Fellowship'&&
 Array.isArray(scopeRows?.sc)&&scopeRows.sc.includes(1));

console.log(fails?`\n${fails} FAILED`:'\nAll v14 SQL checks verified in Postgres');
process.exit(fails?1:0);
