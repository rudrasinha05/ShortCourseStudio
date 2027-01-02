// Course engagements: one expert teaching one course (optionally one batch) of an independent programme,
// with versioned revenue terms, adjustments and recorded payouts.
// This code only RECORDS payouts. It never moves money, never calls a bank or payment provider, and never writes refund wording.
// Not LLP partner profit sharing: different tables, different names.
import {db,batchIsLive} from "./enrollment";
import {isIndependent,programmeOfSlug} from "./programme-core";
import {eligiblePaid,eligiblePaidCount} from "./eligible-paid";
import {adjustmentKinds,statement as buildStatement,termsError,type Statement,type Terms,type TermsInput} from "./engagement-calc";

export {eligiblePaidCount};
export type Role="owner"|"finance"|"coordinator";
export type Auth={actor:string;role:Role};
export type Fail={ok:false;error:string;status:number};
type Ok<T extends object=object>={ok:true}&T;
const fail=(error:string,status=400):Fail=>({ok:false,error,status});
const nowIso=()=>new Date().toISOString();
const istToday=()=>new Date(Date.now()+5.5*3600000).toISOString().slice(0,10);
const clean=(s:string,max:number)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").trim().slice(0,max);
const engId=(s:string)=>/^eng_[0-9a-f-]{36}$/.test(s);
const audit=(actor:string,action:string,target:string,previous:string|null,next:string)=>db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(actor,action,target,nowIso(),previous,next);
const can=(a:Auth,...roles:Role[])=>roles.includes(a.role);

export type Engagement={id:string;programme:string;slug:string;batch:string;faculty_id:string;status:string;created_by:string;created_at:string};
export type TermsRow={id:number;engagement_id:string;version:number;method:string;amount:number;basis:string;refund_treatment:string;payout_terms:string;approval:string;valid_from:string;approved_by:string;created_by:string;created_at:string};
export const getEngagement=(id:string)=>engId(id)?db().prepare("SELECT * FROM course_engagements WHERE id=?").bind(id).first<Engagement>():Promise.resolve(null);

// ---------- engagements ----------
export async function createEngagement(a:Auth,i:{programme:string;slug:string;batch?:string;facultyId:string}):Promise<Ok<{id:string}>|Fail>{
 if(!can(a,"owner","coordinator"))return fail("Only the owner or a programme coordinator can create an engagement.",403);
 const programme=i.programme.trim(),slug=i.slug.trim(),batch=(i.batch??"").trim(),faculty=i.facultyId.trim();
 if(!isIndependent(programme)||!/^[a-z][a-z0-9-]{1,39}$/.test(programme))return fail("Engagements belong to independent programmes only.");
 if(!/^[a-z0-9-]{1,90}$/.test(slug)||(batch&&!/^[A-Za-z0-9_-]{1,30}$/.test(batch)))return fail("Check the course and batch.");
 if(await programmeOfSlug(slug)!==programme)return fail("That course is not part of this programme.");
 if(batch&&!await batchIsLive(slug,batch))return fail("That batch does not exist for this course.");
 const d=db();
 if(!await d.prepare("SELECT 1 x FROM faculty_profiles WHERE id=? AND active=1").bind(faculty).first())return fail("Choose an active instructor or expert profile.");
 if(await d.prepare("SELECT 1 x FROM course_engagements WHERE slug=? AND batch=? AND faculty_id=? AND status<>'cancelled'").bind(slug,batch,faculty).first())return fail("This expert already has an engagement for that course and batch.",409);
 const id="eng_"+crypto.randomUUID();
 await d.batch([
  d.prepare("INSERT INTO course_engagements(id,programme,slug,batch,faculty_id,status,created_by,created_at) VALUES(?,?,?,?,?,'proposed',?,?)").bind(id,programme,slug,batch,faculty,a.actor,nowIso()),
  audit(a.actor,"create engagement","engagement:"+id,null,programme+" "+slug+"/"+batch+" "+faculty),
 ]);
 return {ok:true,id};
}
export async function setEngagementStatus(a:Auth,id:string,status:string):Promise<Ok|Fail>{
 if(!can(a,"owner","coordinator"))return fail("Only the owner or a programme coordinator can change an engagement.",403);
 if(!["active","completed","cancelled"].includes(status))return fail("Choose active, completed or cancelled.");
 const e=await getEngagement(id);
 if(!e)return fail("Engagement not found.",404);
 if(e.status==="cancelled"||e.status===status)return fail("That change is not possible.",409);
 if(status==="active"&&!await effectiveTerms(id))return fail("Approved terms are needed before an engagement can become active.",409);
 await db().batch([db().prepare("UPDATE course_engagements SET status=? WHERE id=?").bind(status,id),audit(a.actor,"engagement "+status,"engagement:"+id,e.status,status)]);
 return {ok:true};
}

// ---------- terms (versioned, approved terms never change) ----------
export async function termsHistory(id:string){
 return (await db().prepare("SELECT t.*,COALESCE(n.reason,'') AS reason FROM engagement_terms t LEFT JOIN engagement_terms_notes n ON n.engagement_id=t.engagement_id AND n.version=t.version WHERE t.engagement_id=? ORDER BY t.version DESC").bind(id).all<TermsRow&{reason:string}>()).results;
}
/** The approved version that applies today: the highest approved version whose start date has arrived. */
export async function effectiveTerms(id:string,today=istToday()){
 return db().prepare("SELECT * FROM engagement_terms WHERE engagement_id=? AND approval='approved' AND (valid_from='' OR valid_from<=?) ORDER BY version DESC LIMIT 1").bind(id,today).first<TermsRow>();
}
/** True when any engagement of this course (and batch, when given) has approved terms. Applications for an independent course may open only then. */
export async function hasApprovedTerms(slug:string,batch?:string){
 return !!await db().prepare("SELECT 1 x FROM engagement_terms t JOIN course_engagements e ON e.id=t.engagement_id WHERE e.slug=? AND (?='' OR e.batch='' OR e.batch=?) AND e.status<>'cancelled' AND t.approval='approved' LIMIT 1").bind(slug,batch??"",batch??"").first();
}
/** Always creates a NEW draft version. A later version needs a written reason. Existing versions are never edited. */
export async function createTermsVersion(a:Auth,id:string,t:TermsInput,reason:string):Promise<Ok<{version:number}>|Fail>{
 if(!can(a,"owner","coordinator"))return fail("Only the owner or a programme coordinator can propose terms.",403);
 const e=await getEngagement(id);
 if(!e)return fail("Engagement not found.",404);
 if(e.status==="cancelled")return fail("This engagement is cancelled.",409);
 const bad=termsError(t);
 if(bad)return fail(bad);
 const d=db(),why=clean(reason,400),prior=(await d.prepare("SELECT COUNT(*) AS n FROM engagement_terms WHERE engagement_id=?").bind(id).first<{n:number}>())?.n??0;
 if(prior>0&&why.length<3)return fail("Say why the terms are changing. The reason is kept with the new version.");
 try{
  await d.batch([
   d.prepare("INSERT INTO engagement_terms(engagement_id,version,method,amount,basis,refund_treatment,payout_terms,approval,valid_from,approved_by,created_by,created_at) SELECT ?,COALESCE(MAX(version),0)+1,?,?,'eligible_paid',?,?,'draft',?,'',?,? FROM engagement_terms WHERE engagement_id=?")
    .bind(id,t.method,t.amount,t.refundTreatment.trim(),t.payoutTerms.trim(),t.validFrom,a.actor,nowIso(),id),
   d.prepare("INSERT INTO engagement_terms_notes(engagement_id,version,reason,actor,created_at) SELECT engagement_id,version,?,?,? FROM engagement_terms WHERE engagement_id=? AND version=(SELECT MAX(version) FROM engagement_terms WHERE engagement_id=?)").bind(why,a.actor,nowIso(),id,id),
   d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? FROM engagement_terms WHERE engagement_id=? AND version=(SELECT MAX(version) FROM engagement_terms WHERE engagement_id=?)").bind(a.actor,"propose engagement terms","engagement:"+id,nowIso(),why||null,t.method+" "+t.amount,id,id),
  ]);
 }catch{return fail("Another change was saved at the same time. Reload and try again.",409);}
 const v=(await d.prepare("SELECT MAX(version) AS v FROM engagement_terms WHERE engagement_id=?").bind(id).first<{v:number}>())?.v??1;
 return {ok:true,version:v};
}
/** Owner only. Approves one draft version. The row then becomes immutable (also enforced by a database trigger). */
export async function approveTerms(a:Auth,id:string,version:number):Promise<Ok|Fail>{
 if(!can(a,"owner"))return fail("Only the owner can approve engagement terms.",403);
 if(!engId(id)||!Number.isInteger(version)||version<1)return fail("Invalid terms.");
 const d=db(),today=istToday();
 const [u]=await d.batch([
  d.prepare("UPDATE engagement_terms SET approval='approved',approved_by=?,valid_from=CASE WHEN valid_from='' THEN ? ELSE valid_from END WHERE engagement_id=? AND version=? AND approval='draft'").bind(a.actor,today,id,version),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(a.actor,"approve engagement terms","engagement:"+id,nowIso(),"draft","approved v"+version),
 ]);
 return u.meta.changes?{ok:true}:fail("Only a draft version can be approved.",409);
}
export async function rejectTerms(a:Auth,id:string,version:number):Promise<Ok|Fail>{
 if(!can(a,"owner"))return fail("Only the owner can reject engagement terms.",403);
 if(!engId(id)||!Number.isInteger(version)||version<1)return fail("Invalid terms.");
 const d=db();
 const [u]=await d.batch([
  d.prepare("UPDATE engagement_terms SET approval='rejected' WHERE engagement_id=? AND version=? AND approval='draft'").bind(id,version),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(a.actor,"reject engagement terms","engagement:"+id,nowIso(),"draft","rejected v"+version),
 ]);
 return u.meta.changes?{ok:true}:fail("Only a draft version can be rejected.",409);
}

// ---------- adjustments (append-only; only approved ones count) ----------
export type AdjustmentRow={id:number;engagement_id:string;kind:string;amount:number;reference:string;note:string;actor:string;created_at:string;status:string;decided_by:string};
export async function adjustmentsOf(id:string){
 return (await db().prepare("SELECT j.*,COALESCE(x.status,'pending') AS status,COALESCE(x.decided_by,'') AS decided_by FROM engagement_adjustments j LEFT JOIN engagement_adjustment_decisions x ON x.adjustment_id=j.id WHERE j.engagement_id=? ORDER BY j.id").bind(id).all<AdjustmentRow>()).results;
}
export async function addAdjustment(a:Auth,id:string,i:{kind:string;amount:number;reference?:string;note?:string}):Promise<Ok<{id:number}>|Fail>{
 if(!can(a,"owner","finance"))return fail("Only the owner or finance can add an adjustment.",403);
 if(!(adjustmentKinds as readonly string[]).includes(i.kind)||!Number.isSafeInteger(i.amount)||i.amount<=0||i.amount>1_000_000_000_00)return fail("Choose a kind and enter a whole amount in paise greater than zero.");
 const note=clean(i.note??"",300),reference=clean(i.reference??"",80);
 if(note.length<3)return fail("Write a short note explaining the adjustment.");
 if(!await getEngagement(id))return fail("Engagement not found.",404);
 const d=db();
 const [ins]=await d.batch([
  d.prepare("INSERT INTO engagement_adjustments(engagement_id,kind,amount,reference,note,actor,created_at) VALUES(?,?,?,?,?,?,?)").bind(id,i.kind,i.amount,reference,note,a.actor,nowIso()),
  d.prepare("INSERT INTO engagement_adjustment_decisions(adjustment_id,status) VALUES(last_insert_rowid(),'pending')"),
  audit(a.actor,"add engagement adjustment","engagement:"+id,null,i.kind+" "+i.amount),
 ]);
 return {ok:true,id:Number(ins.meta.last_row_id)};
}
export async function decideAdjustment(a:Auth,adjustmentId:number,decision:string):Promise<Ok|Fail>{
 if(!can(a,"owner","finance"))return fail("Only the owner or finance can approve an adjustment.",403);
 if(!["approved","rejected"].includes(decision)||!Number.isInteger(adjustmentId))return fail("Invalid decision.");
 const d=db();
 const [u]=await d.batch([
  d.prepare("UPDATE engagement_adjustment_decisions SET status=?,decided_by=?,decided_at=? WHERE adjustment_id=? AND status='pending'").bind(decision,a.actor,nowIso(),adjustmentId),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(a.actor,"decide engagement adjustment","adjustment:"+adjustmentId,nowIso(),"pending",decision),
 ]);
 return u.meta.changes?{ok:true}:fail("That adjustment was already decided or does not exist.",409);
}

// ---------- payouts: records only ----------
export type PayoutRow={id:string;engagement_id:string;amount:number;status:string;reference:string;note:string;requested_by:string;decided_by:string;created_at:string;updated_at:string};
export const payoutsOf=async(id:string)=>(await db().prepare("SELECT * FROM engagement_payouts WHERE engagement_id=? ORDER BY created_at,id").bind(id).all<PayoutRow>()).results;

export type FullStatement={engagement:Engagement;terms:TermsRow|null;statement:Statement;adjustments:AdjustmentRow[];payouts:PayoutRow[]};
/** Everything one engagement owes: eligible paid students, terms version used, earnings, approved adjustments, payable, paid and outstanding. */
export async function engagementStatement(id:string):Promise<FullStatement|null>{
 const engagement=await getEngagement(id);
 if(!engagement)return null;
 const [terms,money,adjustments,payouts]=await Promise.all([effectiveTerms(id),eligiblePaid(engagement.slug,engagement.batch||undefined),adjustmentsOf(id),payoutsOf(id)]);
 const t:Terms|null=terms&&(terms.method==="fixed_per_student"||terms.method==="percent_per_student")?{method:terms.method,amount:terms.amount}:null;
 return {engagement,terms:terms??null,statement:buildStatement(t,{eligiblePaid:money.count,grossPaise:money.grossPaise},adjustments.filter(x=>x.status==="approved"),payouts),adjustments,payouts};
}

export async function requestPayout(a:Auth,id:string,amount:number,note:string):Promise<Ok<{id:string}>|Fail>{
 if(!can(a,"owner","finance"))return fail("Only the owner or finance can record a payout.",403);
 if(!Number.isSafeInteger(amount)||amount<=0)return fail("Enter a payout amount in paise greater than zero.");
 const s=await engagementStatement(id);
 if(!s)return fail("Engagement not found.",404);
 if(!s.terms)return fail("Approved terms are needed before a payout can be recorded.",409);
 if(s.engagement.status!=="active"&&s.engagement.status!=="completed")return fail("The engagement must be active or completed.",409);
 const pid="pay_"+crypto.randomUUID(),d=db(),n=clean(note,300);
 // Atomic cap: pending, approved and paid payouts together can never exceed what is payable.
 const [r]=await d.batch([
  d.prepare("INSERT INTO engagement_payouts(id,engagement_id,amount,status,reference,note,requested_by,decided_by,created_at,updated_at) SELECT ?,?,?,'pending','',?,?,'',?,? WHERE (SELECT COALESCE(SUM(amount),0) FROM engagement_payouts WHERE engagement_id=? AND status IN ('pending','approved','paid'))+?<=?")
   .bind(pid,id,amount,n,a.actor,nowIso(),nowIso(),id,amount,s.statement.payablePaise),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(a.actor,"record engagement payout request","engagement:"+id,nowIso(),null,pid+" "+amount),
 ]);
 return r.meta.changes?{ok:true,id:pid}:fail("That is more than what is payable. Payable is "+s.statement.payablePaise+" paise and "+s.statement.committedPaise+" paise is already recorded.",409);
}
export async function decidePayout(a:Auth,payoutId:string,decision:string):Promise<Ok|Fail>{
 if(!can(a,"owner","finance"))return fail("Only the owner or finance can approve a payout.",403);
 if(!["approved","rejected"].includes(decision)||!/^pay_[0-9a-f-]{36}$/.test(payoutId))return fail("Invalid decision.");
 const d=db();
 const [u]=await d.batch([
  d.prepare("UPDATE engagement_payouts SET status=?,decided_by=?,updated_at=? WHERE id=? AND status='pending'").bind(decision,a.actor,nowIso(),payoutId),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(a.actor,decision+" engagement payout","payout:"+payoutId,nowIso(),"pending",decision),
 ]);
 return u.meta.changes?{ok:true}:fail("That payout was already decided or does not exist.",409);
}
/** Records that the payment was made outside this system, with its reference. Nothing is sent from here. */
export async function markPayoutPaid(a:Auth,payoutId:string,reference:string):Promise<Ok|Fail>{
 if(!can(a,"owner","finance"))return fail("Only the owner or finance can record a payment reference.",403);
 const ref=clean(reference,80);
 if(!/^pay_[0-9a-f-]{36}$/.test(payoutId)||!/^[A-Za-z0-9][A-Za-z0-9 _./:#-]{2,79}$/.test(ref))return fail("Enter the payment reference (3 to 80 letters, numbers or . _ / : # -).");
 const d=db(),p=await d.prepare("SELECT * FROM engagement_payouts WHERE id=?").bind(payoutId).first<PayoutRow>();
 if(!p)return fail("Payout not found.",404);
 if(p.status!=="approved")return fail("Only an approved payout can be marked as paid.",409);
 const s=await engagementStatement(p.engagement_id);
 if(!s||s.statement.paidPaise+p.amount>s.statement.payablePaise)return fail("Payable has dropped below the amount already paid plus this payout. Review adjustments and refunds first.",409);
 const [u]=await d.batch([
  d.prepare("UPDATE engagement_payouts SET status='paid',reference=?,updated_at=? WHERE id=? AND status='approved'").bind(ref,nowIso(),payoutId),
  d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(a.actor,"record engagement payout paid","payout:"+payoutId,nowIso(),"approved","paid "+p.amount+" ref "+ref),
 ]);
 return u.meta.changes?{ok:true}:fail("That payout changed. Reload and try again.",409);
}

// ---------- lists ----------
export type EngagementListRow=Engagement&{faculty_name:string;course_title:string};
export async function listEngagements(){
 return (await db().prepare("SELECT e.*,COALESCE(f.name,e.faculty_id) AS faculty_name,e.slug AS course_title FROM course_engagements e LEFT JOIN faculty_profiles f ON f.id=e.faculty_id ORDER BY e.created_at DESC LIMIT 300").all<EngagementListRow>()).results;
}
/** Read-only earnings of one expert, for the faculty portal. Only approved terms produce numbers; nothing of other experts is returned. */
export async function expertEarnings(facultyId:string){
 const rows=(await db().prepare("SELECT id FROM course_engagements WHERE faculty_id=? AND status<>'cancelled' ORDER BY created_at DESC").bind(facultyId).all<{id:string}>()).results;
 const out=[];
 for(const r of rows){
  const s=await engagementStatement(r.id);
  if(!s)continue;
  out.push({engagementId:r.id,programme:s.engagement.programme,slug:s.engagement.slug,batch:s.engagement.batch,status:s.engagement.status,termsApproved:!!s.terms,termsVersion:s.terms?.version??null,
   eligiblePaid:s.statement.eligiblePaid,earningsPaise:s.statement.earningsPaise,adjustmentsPaise:s.statement.adjustmentsPaise,payablePaise:s.statement.payablePaise,paidPaise:s.statement.paidPaise,outstandingPaise:s.statement.outstandingPaise,
   payments:s.payouts.filter(p=>p.status==="paid").map(p=>({amountPaise:p.amount,reference:p.reference,at:p.updated_at}))});
 }
 return out;
}
