import {db} from "./enrollment";

// Course ID (e.g. CPF) and batch ID (e.g. CPF-2611-B1) are created once and never change.
// Certificate numbers are built from the batch ID: SCS-CPF-2611-B1-0042.
const MONTHS=["january","february","march","april","may","june","july","august","september","october","november","december"];
const clean=(s:string)=>s.replace(/[^A-Za-z0-9 ]/g," ").trim();

export function courseCodeFor(title:string,slug:string){
 const words=clean(title).split(/\s+/).filter(w=>w&&!/^(and|of|the|for|to|in|a|an)$/i.test(w));
 let code=words.length>1?words.slice(0,3).map(w=>w[0]).join(""):(words[0]??clean(slug).replace(/\s/g,"")).slice(0,3);
 code=code.toUpperCase().replace(/[^A-Z0-9]/g,"");
 return code.length>=2?code:(code+"XX").slice(0,3);
}
// First class day if scheduled, else the date written in the batch schedule text, else today (IST).
export function startDateFrom(firstClass:string|null,schedule:string|null,now=Date.now()){
 const iso=(firstClass??"").slice(0,10);
 if(/^\d{4}-\d{2}-\d{2}$/.test(iso))return iso;
 const m=(schedule??"").toLowerCase().match(/(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\s+(\d{4})/);
 const mon=m?MONTHS.indexOf(m[2]):-1;
 if(m&&mon>=0)return m[3]+"-"+String(mon+1).padStart(2,"0")+"-"+m[1].padStart(2,"0");
 return new Date(now+19800000).toISOString().slice(0,10);
}
 export async function courseCode(slug:string,title:string){
  const d=db(),have=await d.prepare("SELECT code FROM course_codes WHERE slug=?").bind(slug).first<{code:string}>();
  if(have)return have.code;
  const base=courseCodeFor(title,slug);
  for(let i=0;i<100;i++){
   const code=i?base+i:base;
   const r=await d.prepare("INSERT INTO course_codes(slug,code,created_at) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM course_codes WHERE code=?) ON CONFLICT(slug) DO NOTHING").bind(slug,code,new Date().toISOString(),code).run();
   const now=await d.prepare("SELECT code FROM course_codes WHERE slug=?").bind(slug).first<{code:string}>();
   if(now)return now.code;
   if(!r.meta.changes&&i===99)break;
  }
  throw new Error("Could not assign a course ID");
 }
 // Read-only formatting for a batch ID when no persisted batch_codes row exists yet.
 export function formatBatchCode(courseId:string,batch:string,schedule:string|null=null){
  if(generatedBatchKey.test(batch))return batch.toUpperCase();
  const start=startDateFrom(null,schedule);
  const num=parseInt(batch.match(/^batch-(\d{1,4})$/)?.[1]??"",10)||1;
  return courseId+"-"+start.slice(2,4)+start.slice(5,7)+"-B"+num;
 }
 // Read-only lookup returning collision-safe Course ID and Batch ID for admin pickers and tables.
 export async function courseAndBatchIds(items:{slug:string;batch:string;title:string;schedule?:string}[]){
  const d=db();
  const [ccRows,bcRows]=await Promise.all([
   d.prepare("SELECT slug,code FROM course_codes").all<{slug:string;code:string}>(),
   d.prepare("SELECT slug,batch,code FROM batch_codes").all<{slug:string;batch:string;code:string}>(),
  ]);
  const savedCourse=new Map(ccRows.results.map(r=>[r.slug,r.code]));
  const takenCodes=new Set(ccRows.results.map(r=>r.code));
  const savedBatch=new Map(bcRows.results.map(r=>[r.slug+"/"+r.batch,r.code]));
  const map=new Map<string,{courseId:string;batchId:string}>();
  for(const item of items){
   let cid=savedCourse.get(item.slug);
   if(!cid){
    const base=courseCodeFor(item.title,item.slug);
    cid=base;
    for(let i=1;takenCodes.has(cid)&&i<100;i++)cid=base+i;
    savedCourse.set(item.slug,cid);
    takenCodes.add(cid);
   }
   const bid=savedBatch.get(item.slug+"/"+item.batch)??formatBatchCode(cid,item.batch,item.schedule??null);
   map.set(item.slug,{courseId:cid,batchId:bid});
  }
  return map;
 }
// New batches get a readable key: course ID + start month (YYMM) + a two-digit serial, e.g. cpf-2612-01.
export const batchKeyPattern=/^[a-z0-9][a-z0-9-]{0,29}$/;
const generatedBatchKey=/^[a-z0-9]{2,6}-\d{4}-\d{2}$/;
export function nextBatchKey(courseId:string,taken:string[],now=Date.now()){
 const ist=new Date(now+19800000).toISOString(),prefix=courseId.toLowerCase()+"-"+ist.slice(2,4)+ist.slice(5,7)+"-",used=new Set(taken);
 let n=1;while(used.has(prefix+String(n).padStart(2,"0"))&&n<99)n++;
 return prefix+String(n).padStart(2,"0");
}
// Read-only course ID for pages: the stored one, else what would be assigned.
export async function courseIdFor(slug:string,title:string){
 const row=await db().prepare("SELECT code FROM course_codes WHERE slug=?").bind(slug).first<{code:string}>();
 return row?.code??courseCodeFor(title,slug);
}
export async function batchCode(slug:string,batch:string,title:string){
 const d=db(),have=await d.prepare("SELECT code,start_date FROM batch_codes WHERE slug=? AND batch=?").bind(slug,batch).first<{code:string;start_date:string}>();
 if(have)return have;
 const [cc,first,settings,count]=await Promise.all([courseCode(slug,title),
  d.prepare("SELECT starts_at FROM class_sessions WHERE slug=? AND batch=? AND starts_at<>'' ORDER BY day LIMIT 1").bind(slug,batch).first<{starts_at:string}>(),
  d.prepare("SELECT schedule FROM course_settings WHERE slug=?").bind(slug).first<{schedule:string}>(),
  d.prepare("SELECT COUNT(*) AS n FROM batch_codes WHERE slug=?").bind(slug).first<{n:number}>()]);
 const start=startDateFrom(first?.starts_at??null,settings?.schedule??null);
 const num=parseInt(batch.match(/^batch-(\d{1,4})$/)?.[1]??"",10)||((count?.n??0)+1);
 const code=generatedBatchKey.test(batch)?batch.toUpperCase():cc+"-"+start.slice(2,4)+start.slice(5,7)+"-B"+num;
 await d.prepare("INSERT INTO batch_codes(slug,batch,code,start_date,created_at) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING").bind(slug,batch,code,start,new Date().toISOString()).run();
 const row=await d.prepare("SELECT code,start_date FROM batch_codes WHERE slug=? AND batch=?").bind(slug,batch).first<{code:string;start_date:string}>();
 if(!row)throw new Error("Could not assign a batch ID");
 return row;
}
// Reserves the next serial in the batch and returns the certificate number.
export async function nextCertificateNumber(slug:string,batch:string,title:string){
 const {code}=await batchCode(slug,batch,title);
 const row=await db().prepare("UPDATE batch_codes SET next_serial=next_serial+1 WHERE slug=? AND batch=? RETURNING next_serial-1 AS serial").bind(slug,batch).first<{serial:number}>();
 return "SCS-"+code+"-"+String(row?.serial??1).padStart(4,"0");
}
export const certificatePattern=/^(CERT-[A-F0-9]{24}|SCS-[A-Z0-9]{2,6}-\d{4}-B\d{1,4}-\d{4,6}|SCS-[A-Z0-9]{2,6}-\d{4}-\d{2}-\d{4,6})$/;
