// Audit area D: migration safety. Runs on a local Miniflare D1 only (never production, no build needed).
//  1. every drizzle migration applies in order to a fresh D1;
//  2. migrations after 0047 are additive and re-run safe (static rules + a real second run);
//  3. a database seeded at the 0047 state keeps every existing row unchanged after the later migrations
//     (row counts + checksums per table), and also after running them a second time;
//  4. the upgraded schema equals the fresh schema.
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";

const BASELINE="0047";
const files=(await readdir("drizzle")).filter(f=>/^\d{4}_.*\.sql$/.test(f)).sort();
const upTo=files.filter(f=>f.slice(0,4)<=BASELINE),after=files.filter(f=>f.slice(0,4)>BASELINE);
const statements=async f=>(await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint").map(s=>s.trim()).filter(Boolean);
const newMf=()=>new Miniflare({modules:true,script:"export default {fetch(){return new Response('ok')}}",compatibilityDate:"2026-05-15",d1Databases:["DB"]});
async function apply(db,list){for(const f of list)for(const s of await statements(f))await db.prepare(s).run();}
const tablesOf=async db=>(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").all()).results.map(r=>r.name);
async function rows(db,t){
 try{return (await db.prepare(`SELECT rowid AS __rowid,* FROM "${t}" ORDER BY rowid`).all()).results;}
 catch{return (await db.prepare(`SELECT * FROM "${t}" ORDER BY 1`).all()).results.map((r,i)=>({__rowid:i,...r}));}
}
const sum=list=>createHash("sha256").update(JSON.stringify(list)).digest("hex");
async function snapshot(db,tables){
 const out={};
 for(const t of tables){const r=await rows(db,t);out[t]={count:r.length,max:r.reduce((m,x)=>Math.max(m,x.__rowid),0),sum:sum(r),rows:r};}
 return out;
}
const schemaOf=async db=>(await db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type,name").all()).results.map(r=>r.type+"|"+r.name+"|"+(r.sql??"").replace(/\s+/g," ").replace(/`|"/g,""));

// Realistic rows for the tables the product really lives on; every other table gets synthetic rows below.
async function seed(db){
 const now="2026-12-20T10:00:00.000Z";
 const run=(sql,...b)=>db.prepare(sql).bind(...b).run();
 await run("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES (?,?,?,?,?)","python-for-data-analytics","batch-1","open","20 December 2026, 8 pm IST","Online");
 await run("INSERT INTO course_settings(slug,batch,status,schedule,mode) VALUES (?,?,?,?,?)","c-by-horesh-sir","batch-1","closed","26 November 2026","Online");
 for(let i=1;i<=40;i++){
  const paid=i%3===0?"paid":i%7===0?"waived":"unpaid";
  await db.prepare("INSERT INTO applications(id,token_hash,slug,batch,name,email,college,created_at,amount,order_id,payment_id,payment_state) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind("SCS-"+String(i).padStart(20,"0"),"h"+i,i%2?"python-for-data-analytics":"c-by-horesh-sir","batch-1","Student "+i,"s"+i+"@example.com",i%4?"GL Bajaj":"Other College",now,paid==="waived"?0:149900,paid==="unpaid"?null:"order_"+i,paid==="paid"?"pay_"+i:null,paid).run();
 }
 await run("INSERT INTO admin_settings(key,value,updated_at) VALUES (?,?,?)","swarm2_feature_flags",JSON.stringify({seat_hold:false}),now);
 await run("INSERT INTO admin_audit(actor,action,target,created_at) VALUES (?,?,?,?)","owner","edit course","python-for-data-analytics",now);
}
async function synth(db,tables){
 for(const t of tables){
  const have=(await db.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).first()).n;
  if(have)continue;
  const cols=(await db.prepare(`PRAGMA table_info("${t}")`).all()).results;
  for(let i=1;i<=3;i++){
   const use=cols.filter(c=>!(c.pk&&/INT/i.test(c.type)&&cols.filter(x=>x.pk).length===1));
   if(!use.length)continue;
   const vals=use.map(c=>/INT|REAL|NUM|BOOL/i.test(c.type)?i:"v"+t.slice(0,6)+i+"-"+c.name);
   await db.prepare(`INSERT OR IGNORE INTO "${t}" (${use.map(c=>'"'+c.name+'"').join(",")}) VALUES (${use.map(()=>"?").join(",")})`).bind(...vals).run().catch(()=>null);
  }
 }
}

test("every migration applies in order to a fresh D1 and the later ones are additive and re-run safe (static rules)",async()=>{
 assert.ok(files.length>=48,"migrations found");
 const mf=newMf();
 try{
  const db=await mf.getD1Database("DB");
  await apply(db,files);
  assert.ok((await tablesOf(db)).length>60,"tables created");
  // Journal lists exactly the files that exist (drizzle runs the journal, not the folder).
  const journal=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")).entries.map(e=>e.tag).sort();
  assert.deepEqual(journal,files.map(f=>f.replace(/\.sql$/,"")).sort(),"journal and SQL files agree");
  const tags=new Set(journal);assert.equal(tags.size,journal.length,"no duplicate tags");
  // Numbers unique.
  const nums=files.map(f=>f.slice(0,4));assert.equal(new Set(nums).size,nums.length,"unique migration numbers");
 }finally{await mf.dispose();}
 for(const f of after){
  for(const s of await statements(f)){
   const head=s.replace(/^(--[^\n]*\n)+/,"").trim();
   assert.match(head,/^(CREATE TABLE IF NOT EXISTS|CREATE (UNIQUE )?INDEX IF NOT EXISTS|CREATE TRIGGER IF NOT EXISTS|INSERT OR IGNORE INTO)\b/i,f+": only idempotent additive statements allowed, got: "+head.slice(0,80));
   assert.doesNotMatch(head,/\b(ALTER\s+TABLE|DROP\s+(TABLE|INDEX|TRIGGER|COLUMN)|DELETE\s+FROM|UPDATE\s+\S+\s+SET|INSERT\s+OR\s+REPLACE|REPLACE\s+INTO)\b/i,f+": destructive keyword");
  }
 }
});

test("seeded 0047 database keeps every existing row after the later migrations, and again after re-running them",async()=>{
 const mf=newMf();
 try{
  const db=await mf.getD1Database("DB");
  await apply(db,upTo);
  const tables0047=await tablesOf(db);
  await seed(db);await synth(db,tables0047);
  const before=await snapshot(db,tables0047);
  const total=Object.values(before).reduce((n,t)=>n+t.count,0);
  assert.ok(total>=200,"realistic seed present ("+total+" rows)");
  assert.ok(before.applications.count===40);
  await apply(db,after);
  const mid=await snapshot(db,tables0047);
  const changed=[],added={};
  for(const t of tables0047){
   // Existing rows: same rowids with identical content.
   const old=before[t].rows,cur=new Map(mid[t].rows.map(r=>[r.__rowid,r]));
   for(const r of old)if(JSON.stringify(cur.get(r.__rowid))!==JSON.stringify(r))changed.push(t+"#"+r.__rowid);
   if(mid[t].count!==before[t].count)added[t]=mid[t].count-before[t].count;
  }
  assert.deepEqual(changed,[],"no existing row changed or lost");
  // The only existing table that gains a row is the programme list (the hidden independent programme).
  assert.deepEqual(added,{programs:1});
  // Run the later migrations a second time: nothing changes anywhere.
  await apply(db,after);
  const again=await snapshot(db,[...tables0047,...(await tablesOf(db)).filter(t=>!tables0047.includes(t))]);
  for(const t of Object.keys(again)){
   const m=mid[t]?.sum??null;
   if(m)assert.equal(again[t].sum,m,t+" unchanged by a second run");
  }
  // Applying a third time also works for the whole chain from the seeded baseline schema.
  await apply(db,after);
  // Upgraded schema equals a fresh install.
  const fresh=newMf();
  try{
   const fdb=await fresh.getD1Database("DB");await apply(fdb,files);
   assert.deepEqual(await schemaOf(db),await schemaOf(fdb),"upgraded schema equals fresh schema");
  }finally{await fresh.dispose();}
  console.log("MIGRATION-EVIDENCE "+JSON.stringify({tablesAt0047:tables0047.length,rowsSeeded:total,applications:before.applications.count,programsBefore:before.programs.count,programsAfter:mid.programs.count,tablesAfter:(await tablesOf(db)).length}));
 }finally{await mf.dispose();}
});

test("the checker itself detects a lost or changed row (so a pass means something)",async()=>{
 const mf=newMf();
 try{
  const db=await mf.getD1Database("DB");
  await apply(db,upTo);await seed(db);
  const before=await snapshot(db,["applications"]);
  await db.prepare("UPDATE applications SET amount=1 WHERE id=?").bind("SCS-"+String(3).padStart(20,"0")).run();
  const after=await snapshot(db,["applications"]);
  assert.notEqual(after.applications.sum,before.applications.sum);
  await db.prepare("DELETE FROM applications WHERE id=?").bind("SCS-"+String(4).padStart(20,"0")).run();
  assert.equal((await snapshot(db,["applications"])).applications.count,before.applications.count-1);
 }finally{await mf.dispose();}
});

test("journal timestamps strictly increase in migration order (drizzle skips an entry older than the last applied one)",async()=>{
 const entries=JSON.parse(await readFile("drizzle/meta/_journal.json","utf8")).entries;
 let prev=0;
 for(const e of entries){assert.ok(e.when>prev,e.tag+" has a journal time that is not later than the previous migration");prev=e.when;}
 assert.deepEqual(entries.map(e=>e.tag),[...entries.map(e=>e.tag)].sort());
});
