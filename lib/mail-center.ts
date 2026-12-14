import {env} from "cloudflare:workers";
import {db} from "./enrollment";
import {transactionalFrom,transactionalEmailReady,SITE_FALLBACK} from "./transactional-email";

// Staff mail centre: pick a template, pick students, send. Sent from the verified domain with the
// sender's name and a Reply-To that points at their own (college) inbox. Every send is logged.
const e=env as unknown as Record<string,unknown>;
const key=()=>typeof e.RESEND_API_KEY==="string"?(e.RESEND_API_KEY as string).trim():"";
export const MAX_RECIPIENTS=500;
const one=(s:string,n:number)=>s.replace(/[\r\n]+/g," ").trim().slice(0,n);
const emailRe=/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

export type MailTemplate={id:string;label:string;subject:string;body:string};
export const mailTemplates:MailTemplate[]=[
 {id:"notice",label:"General notice",subject:"Notice from Short Course Studio",
  body:"Hello {name},\n\n{message}\n\nCourse: {course}\n\nIf you have a question, just reply to this email."},
 {id:"class",label:"Class reminder / schedule change",subject:"Class update: {course}",
  body:"Hello {name},\n\nThis is an update about your class for {course} (batch {batch}).\n\n{message}\n\nPlease check your student dashboard for the latest class link and timing:\n"+SITE_FALLBACK+"/student?view=courses\n\nReply to this email if you need help."},
 {id:"fee",label:"Fee / document reminder",subject:"Action needed: {course}",
  body:"Hello {name},\n\nA reminder about your enrolment in {course} (batch {batch}).\n\n{message}\n\nYou can complete this in your student dashboard:\n"+SITE_FALLBACK+"/student\n\nReply to this email if something is unclear."},
];
export const templateById=(id:string)=>mailTemplates.find(t=>t.id===id);
export const fill=(s:string,v:Record<string,string>)=>(v.course?s:s.replace(/Course: \{course\}\n\n/,"")).replace(/\{(name|course|batch|message)\}/g,(_,k)=>v[k]??"");

export type Audience="all"|"accepted"|"paid"|"unpaid";
export type Recipient={email:string;name:string;course:string;batch:string};
export async function findRecipients(slug:string,batch:string,audience:Audience,extra:string[]):Promise<Recipient[]>{
 const out=new Map<string,Recipient>();
 if(slug){
  const w=["slug=?","email<>''"],b:unknown[]=[slug];
  if(batch){w.push("batch=?");b.push(batch);}
  if(audience==="accepted")w.push("review_state='accepted'");
  if(audience==="paid")w.push("payment_state IN ('paid','waived')");
  if(audience==="unpaid")w.push("payment_state='unpaid'");
  const r=await db().prepare("SELECT lower(email) AS email,name,slug,batch FROM applications WHERE "+w.join(" AND ")+" LIMIT "+(MAX_RECIPIENTS+1)).bind(...b).all<{email:string;name:string;slug:string;batch:string}>();
  for(const x of r.results??[])if(emailRe.test(x.email))out.set(x.email,{email:x.email,name:x.name,course:x.slug,batch:x.batch});
 }
 for(const raw of extra){const m=raw.trim().toLowerCase();if(emailRe.test(m)&&!out.has(m))out.set(m,{email:m,name:"",course:slug,batch});}
 return [...out.values()];
}

export type SendInput={sender:string;fromName:string;replyTo:string;template:MailTemplate;subject:string;message:string;slug:string;batch:string;audience:string;recipients:Recipient[]};
export async function sendMail(i:SendInput):Promise<{sent:number;failed:number;error?:string}>{
 if(!transactionalEmailReady()||!key())return {sent:0,failed:0,error:"not-configured"};
 if(!i.recipients.length)return {sent:0,failed:0,error:"no-recipients"};
 if(i.recipients.length>MAX_RECIPIENTS)return {sent:0,failed:0,error:"too-many"};
 const fromAddr=(transactionalFrom().match(/<([^>]+)>/)?.[1]??transactionalFrom()).trim();
 const from=one(i.fromName||"Short Course Studio",60).replace(/[<>"]/g,"")+" <"+fromAddr+">";
 const reply=emailRe.test(i.replyTo)?i.replyTo:"";
 let sent=0,failed=0;
 for(let n=0;n<i.recipients.length;n+=100){
  const chunk=i.recipients.slice(n,n+100);
  const body=chunk.map(r=>{
   const v={name:one(r.name,80)||"student",course:one(r.course,100),batch:one(r.batch,40),message:i.message};
   return {from,to:[r.email],subject:one(fill(i.subject,v),200),text:fill(i.template.body,v)+"\n\n--\nShort Course Studio, GL Bajaj CSE (AI) Career Development Centre",...(reply?{reply_to:reply}:{})};
  });
  try{
   const res=await fetch("https://api.resend.com/emails/batch",{method:"POST",redirect:"manual",signal:AbortSignal.timeout(15000),headers:{authorization:"Bearer "+key(),"content-type":"application/json"},body:JSON.stringify(body)});
   if(res.ok)sent+=chunk.length;else failed+=chunk.length;
  }catch{failed+=chunk.length;}
 }
 try{
  await db().prepare("INSERT INTO mail_log(id,sender,template,subject,course,batch,audience,recipients,sent,failed,reply_to,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(crypto.randomUUID(),i.sender,i.template.id,one(i.subject,200),i.slug,i.batch,i.audience,i.recipients.length,sent,failed,reply,new Date().toISOString()).run();
 }catch{}
 return {sent,failed};
}
export async function recentMail(){
 const r=await db().prepare("SELECT sender,template,subject,course,batch,recipients,sent,failed,created_at FROM mail_log ORDER BY created_at DESC LIMIT 15").all<{sender:string;template:string;subject:string;course:string;batch:string;recipients:number;sent:number;failed:number;created_at:string}>();
 return r.results??[];
}
