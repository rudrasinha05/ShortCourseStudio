import {env} from "cloudflare:workers";

const db=()=>{const d=(env as Cloudflare.Env).DB;if(!d)throw new Error("Missing data binding");return d;};
export const INSTITUTION_KINDS=["College / university","School","Coaching or training institute","Company or organisation","Other"] as const;
export const ENQUIRY_STATUSES=["new","contacted","in-discussion","onboarded","closed"] as const;
export type Enquiry={id:string;created_at:string;institution:string;kind:string;person:string;role:string;email:string;phone:string;city:string;audience:string;expected_students:string;message:string;status:string};
const clean=(v:string,max:number)=>v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"").trim().slice(0,max);

/** Saves a public enquiry from an institution. Returns "ok", "invalid" or "limit". */
export async function saveEnquiry(f:{institution:string;kind:string;person:string;role:string;email:string;phone:string;city:string;audience:string;expectedStudents:string;message:string}){
 const institution=clean(f.institution,160),person=clean(f.person,120),email=clean(f.email,254).toLowerCase(),role=clean(f.role,100),phone=clean(f.phone,32),city=clean(f.city,100),
  audience=clean(f.audience,160),expected=clean(f.expectedStudents,40),message=clean(f.message,1500),kind=(INSTITUTION_KINDS as readonly string[]).includes(f.kind)?f.kind:"Other";
 if(institution.length<2||person.length<2||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||message.length<10)return "invalid" as const;
 const d=db(),since=new Date(Date.now()-24*3600*1000).toISOString();
 const recent=await d.prepare("SELECT (SELECT COUNT(*) FROM institution_enquiries WHERE lower(email)=? AND created_at>?) AS mine,(SELECT COUNT(*) FROM institution_enquiries WHERE created_at>?) AS total").bind(email,since,since).first<{mine:number;total:number}>();
 if((recent?.mine??0)>=3||(recent?.total??0)>=60)return "limit" as const;
 await d.prepare("INSERT INTO institution_enquiries(id,created_at,institution,kind,person,role,email,phone,city,audience,expected_students,message,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'new')")
  .bind(crypto.randomUUID(),new Date().toISOString(),institution,kind,person,role,email,phone,city,audience,expected,message).run();
 return "ok" as const;
}
export async function listEnquiries(limit=100){
 try{return (await db().prepare("SELECT * FROM institution_enquiries ORDER BY created_at DESC LIMIT ?").bind(limit).all<Enquiry>()).results;}catch{return [] as Enquiry[];}
}
export async function newEnquiryCount(){
 try{return (await db().prepare("SELECT COUNT(*) AS n FROM institution_enquiries WHERE status='new'").first<{n:number}>())?.n??0;}catch{return 0;}
}
export async function setEnquiryStatus(id:string,status:string){
 if(!(ENQUIRY_STATUSES as readonly string[]).includes(status))return false;
 const r=await db().prepare("UPDATE institution_enquiries SET status=? WHERE id=?").bind(status,id).run();
 return !!r.meta.changes;
}
