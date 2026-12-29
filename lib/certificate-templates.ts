import {env} from "cloudflare:workers";
import {INDEPENDENT_PROGRAM,getProfile} from "./programme-core";
import {DEFAULT_PROGRAM} from "./programs";
import {courseDayCount} from "./course-days";
import {certificatePattern} from "./ids";

const db=()=>{const d=(env as Cloudflare.Env).DB;if(!d)throw new Error("Missing data binding");return d;};

export type CertificateTemplate={programme:string;authority:string;signatory:string;showLogo:boolean;showQr:boolean};
/** Used when a programme has no saved row. The independent programme certifies under Short Course Studio only. */
export const defaultTemplate=(programme:string):CertificateTemplate=>({programme,authority:"Short Course Studio",signatory:"",showLogo:true,showQr:true});

export async function getCertificateTemplate(programme:string):Promise<CertificateTemplate>{
 try{
  const r=await db().prepare("SELECT authority,signatory,show_logo,show_qr FROM certificate_templates WHERE programme=?").bind(programme).first<{authority:string;signatory:string;show_logo:number;show_qr:number}>();
  if(!r)return defaultTemplate(programme);
  return {programme,authority:r.authority||"Short Course Studio",signatory:r.signatory,showLogo:!!r.show_logo,showQr:!!r.show_qr};
 }catch{return defaultTemplate(programme);}
}
/** Saves editable template fields. STEP is never editable here: its certificates render from the fixed layout. */
export async function saveCertificateTemplate(actor:string,input:{programme:string;authority:string;signatory:string;showLogo:boolean;showQr:boolean}){
 const authority=input.authority.trim()||"Short Course Studio",signatory=input.signatory.trim();
 if(input.programme===DEFAULT_PROGRAM||!/^[a-z][a-z0-9-]{1,39}$/.test(input.programme)||authority.length>120||signatory.length>120)return false;
 if(!await db().prepare("SELECT 1 x FROM programs WHERE slug=?").bind(input.programme).first())return false;
 const now=new Date().toISOString();
 await db().batch([
  db().prepare("INSERT INTO certificate_templates(programme,authority,signatory,show_logo,show_qr,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(programme) DO UPDATE SET authority=excluded.authority,signatory=excluded.signatory,show_logo=excluded.show_logo,show_qr=excluded.show_qr,updated_at=excluded.updated_at")
   .bind(input.programme,authority,signatory,input.showLogo?1:0,input.showQr?1:0,now),
  db().prepare("INSERT INTO admin_audit(actor,action,target,created_at,next) VALUES(?,?,?,?,?)").bind(actor,"save certificate template",input.programme,now,authority+"|"+signatory+"|logo="+(input.showLogo?1:0)+"|qr="+(input.showQr?1:0)),
 ]);
 return true;
}
export async function listTemplates(){
 const programmes=(await db().prepare("SELECT p.slug,p.name,COALESCE(pp.kind,'other') AS kind FROM programs p LEFT JOIN programme_profiles pp ON pp.slug=p.slug WHERE p.slug<>? ORDER BY p.stage_order,p.name").bind(DEFAULT_PROGRAM).all<{slug:string;name:string;kind:string}>().catch(()=>({results:[]}))).results;
 return Promise.all(programmes.map(async p=>({...p,template:await getCertificateTemplate(p.slug)})));
}

/** Decides how a verified certificate is drawn. Only independent programmes get the SCS-only layout; STEP and every other programme keep the existing sheet. */
export async function independentCertificate(id:string):Promise<{template:CertificateTemplate;duration:string}|null>{
 if(!certificatePattern.test(id))return null;
 try{
  const row=await db().prepare("SELECT a.slug AS slug,COALESCE(cp.program,'step') AS programme FROM learning_records l JOIN applications a ON a.id=l.application_id LEFT JOIN course_programs cp ON cp.slug=a.slug WHERE l.certificate_id=?").bind(id).first<{slug:string;programme:string}>();
  if(!row||row.programme===DEFAULT_PROGRAM)return null;
  const profile=await getProfile(row.programme);
  if(profile?.kind!=="independent"&&row.programme!==INDEPENDENT_PROGRAM)return null;
  const days=await courseDayCount(row.slug);
  return {template:await getCertificateTemplate(row.programme),duration:days+" day"+(days===1?"":"s")};
 }catch{return null;}
}
