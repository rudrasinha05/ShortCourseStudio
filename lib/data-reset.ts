// One-time owner tool: download a backup, then clear student, faculty, course and payment data.
// Keeps admin sign-in, admin/staff lists, site settings, feature flags and the audit log.
import {audit} from "./admin-controls";

type D1=import("@cloudflare/workers-types").D1Database;
// Tables that are never touched by the wipe.
export const KEEP=new Set(["admin_audit","admin_settings","admin_staff","delegated_admins","owner_admin_credentials","owner_admin_google_attempts","site_controls","support_reply_templates","staff_handover_notes",
 // Expert engagement terms, adjustments and payouts are an append-only money ledger (database triggers refuse deletes), so a wipe never touches them.
 "course_engagements","engagement_terms","engagement_terms_notes","engagement_adjustments","engagement_adjustment_decisions","engagement_payouts"]);
// Sign-in and token tables: excluded from the backup file (short-lived secrets).
const NO_BACKUP=new Set(["portal_sessions","faculty_auth_sessions","faculty_email_verifications","faculty_oauth_attempts","faculty_auth_rate","student_google_attempts","owner_admin_google_attempts","password_reset_tokens","contact_otps","owner_admin_credentials"]);
export const CONFIRM_PHRASE="WIPE ALL DATA";

export async function tableNames(db:D1){
 const r=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'd1\\_%' ESCAPE '\\' ORDER BY name").all<{name:string}>();
 return r.results.map(x=>x.name);
}
export async function backupJson(db:D1){
 const out:Record<string,unknown[]>={};
 for(const t of await tableNames(db)){if(NO_BACKUP.has(t))continue;out[t]=(await db.prepare(`SELECT * FROM "${t}"`).all()).results;}
 return JSON.stringify({made_at:new Date().toISOString(),tables:out});
}
export async function countRows(db:D1){
 const out:Record<string,number>={};
 for(const t of await tableNames(db)){if(KEEP.has(t))continue;out[t]=(await db.prepare(`SELECT COUNT(*) c FROM "${t}"`).first<{c:number}>())?.c??0;}
 return out;
}
const emailList=(raw:string)=>[...new Set(raw.split(/[\s,;]+/).map(x=>x.trim().toLowerCase()).filter(x=>/^[^@\s]+@[^@\s]+$/.test(x)))];

// Deletes everything except KEEP tables. Faculty accounts whose email is in keepFaculty stay (profile, onboarding, agreement, payout bank, sign-in).
export async function wipeData(db:D1,actor:string,keepFaculty:string,only?:string[]){
 const keep=emailList(keepFaculty);
 const pick=only?new Set(only):null;
 const tables=(await tableNames(db)).filter(t=>!KEEP.has(t)&&(!pick||pick.has(t)));
 const before=await countRows(db);
 if(!tables.length)return {before,after:before,keptFaculty:keep};
 const ph=keep.map(()=>"?").join(",")||"''";
 const keptAcc=`(SELECT id FROM faculty_accounts WHERE lower(email) IN (${ph}))`;
 const keptProf=`(SELECT id FROM faculty_profiles WHERE lower(email) IN (${ph}))`;
 const facultyOwned:Record<string,string>={
  faculty_accounts:`lower(email) IN (${ph})`,
  faculty_profiles:`lower(email) IN (${ph})`,
  faculty_onboarding:`account_id IN ${keptAcc}`,
  faculty_agreements:`faculty_id IN ${keptProf} OR faculty_id IN ${keptAcc}`,
  faculty_payout_accounts:`faculty_id IN ${keptProf} OR faculty_id IN ${keptAcc}`,
  faculty_auth_sessions:`account_id IN ${keptAcc}`,
 };
 const stmts=[db.prepare("PRAGMA defer_foreign_keys=true")];
 for(const t of tables){
  if(t==="portal_sessions"){stmts.push(db.prepare("DELETE FROM portal_sessions WHERE role NOT IN ('admin','staff')"));continue;}
  const keepClause=facultyOwned[t];
  if(keepClause&&keep.length){
   const n=(keepClause.match(/\?/g)||[]).length/keep.length;
   const args=Array.from({length:n}).flatMap(()=>keep);
   stmts.push(db.prepare(`DELETE FROM "${t}" WHERE NOT (${keepClause})`).bind(...args));
  }else stmts.push(db.prepare(`DELETE FROM "${t}"`));
 }
 await db.batch(stmts);
 await audit(actor,"data reset",`cleared ${tables.length} tables; kept faculty: ${keep.join(", ")||"none"}`);
 return {before,after:await countRows(db),keptFaculty:keep};
}

// Rows of a table for the preview list, each with its SQLite row id so single rows can be picked.
// Secret-looking columns are masked and long values cut.
const SECRET=/pass|hash|token|secret|otp|salt|cookie|key/i;
export const ROW_LIMIT=200;
export type PreviewRow={rid:number;cells:Record<string,string>};
export async function previewRows(db:D1,table:string,limit=ROW_LIMIT):Promise<PreviewRow[]>{
 if(!(await tableNames(db)).includes(table)||KEEP.has(table))return [];
 let r:Record<string,unknown>[];
 try{r=(await db.prepare(`SELECT rowid AS "__rid",* FROM "${table}" ORDER BY rowid LIMIT ${Math.floor(limit)}`).all<Record<string,unknown>>()).results;}catch{return [];}
 return r.map(row=>{const {__rid,...rest}=row;return {rid:Number(__rid),cells:Object.fromEntries(Object.entries(rest).map(([k,v])=>[k,SECRET.test(k)?"••••":String(v??"").slice(0,60)]))};});
}

export const ROWS_PHRASE="DELETE ROWS";
export class RowsLinkedError extends Error{tables:string[];constructor(t:string[]){super("linked");this.tables=t;}}
// Deletes only the picked rows of one table. Admin and staff sign-in sessions are never removed here.
export async function deleteRows(db:D1,actor:string,table:string,ids:number[]){
 const names=await tableNames(db);
 if(!names.includes(table)||KEEP.has(table))throw new Error("table");
 const rids=[...new Set(ids.filter(n=>Number.isSafeInteger(n)))];
 if(!rids.length)return {deleted:0};
 // Never let a single-row delete reach other tables: refuse when any other table still points at a picked row
 // (ON DELETE CASCADE would remove those rows too, SET NULL would change them).
 const parentPk=(await db.prepare(`PRAGMA table_info("${table}")`).all<{name:string;pk:number}>()).results.filter(c=>c.pk>0).sort((x,y)=>x.pk-y.pk).map(c=>c.name);
 const linked:string[]=[];
 const guards:string[]=[];
 for(const child of names){
  if(child===table)continue;
  const fks=(await db.prepare(`PRAGMA foreign_key_list("${child}")`).all<{id:number;seq:number;table:string;from:string;to:string|null}>()).results.filter(f=>f.table===table);
  const groups=new Map<number,typeof fks>();
  for(const f of fks)groups.set(f.id,[...(groups.get(f.id)??[]),f]);
  for(const g of groups.values()){
   const ordered=g.sort((x,y)=>x.seq-y.seq);
   const from=ordered.map(f=>`"${f.from}"`).join(","),to=ordered.map((f,i)=>f.to?`"${f.to}"`:`"${parentPk[i]??"rowid"}"`).join(",");
   // Same rule as one atomic condition inside the DELETE itself: a row that gains a linked child after the check above is still kept.
   guards.push(` AND NOT EXISTS (SELECT 1 FROM "${child}" WHERE ${ordered.map((f,i)=>`"${child}"."${f.from}"="${table}".${f.to?`"${f.to}"`:`"${parentPk[i]??"rowid"}"`}`).join(" AND ")})`);
   for(let k=0;k<rids.length;k+=50){
    const part=rids.slice(k,k+50),ph=part.map(()=>"?").join(",");
    const hit=await db.prepare(`SELECT COUNT(*) c FROM "${child}" WHERE (${from}) IN (SELECT ${to} FROM "${table}" WHERE rowid IN (${ph}))`).bind(...part).first<{c:number}>();
    if((hit?.c??0)>0){linked.push(child);break;}
   }
  }
 }
 if(linked.length)throw new RowsLinkedError([...new Set(linked)]);
 const before=(await db.prepare(`SELECT COUNT(*) c FROM "${table}"`).first<{c:number}>())?.c??0;
 const stmts=[db.prepare("PRAGMA defer_foreign_keys=true")];
 for(let k=0;k<rids.length;k+=50){
  const part=rids.slice(k,k+50),ph=part.map(()=>"?").join(",");
  const extra=(table==="portal_sessions"?" AND role NOT IN ('admin','staff')":"")+guards.join("");
  stmts.push(db.prepare(`DELETE FROM "${table}" WHERE rowid IN (${ph})${extra}`).bind(...part));
 }
 await db.batch(stmts);
 const after=(await db.prepare(`SELECT COUNT(*) c FROM "${table}"`).first<{c:number}>())?.c??0;
 await audit(actor,"delete rows",`${table}: removed ${before-after} of ${rids.length} picked rows`);
 return {deleted:before-after};
}
