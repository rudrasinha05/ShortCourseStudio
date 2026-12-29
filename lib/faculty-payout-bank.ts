import {z} from "zod";
import {cfg,db} from "./enrollment";
import type {Faculty} from "./portals";

const label=z.string().trim().min(2).max(100).refine(v=>!/[\u0000-\u001f\u007f]/.test(v));
const accountNumber=z.string().trim().regex(/^\d{6,24}$/);
const bankDetails=z.object({
 holder:label,bank:label,account:accountNumber,ifsc:z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/),
});
export type PayoutBankDetails=z.infer<typeof bankDetails>;
type Stored={encrypted_details:string;updated_at:string};
const read=(id:string)=>db().prepare("SELECT encrypted_details,updated_at FROM faculty_payout_accounts WHERE faculty_id=?").bind(id).first<Stored>();
const utf8=new TextEncoder();
const base64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes));
const bytes=(value:string)=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
const context=(id:string)=>utf8.encode("scs:faculty-payout-bank:v1:"+id);
export const bankStorageReady=()=>/^[a-f0-9]{64}$/i.test(cfg.FACULTY_PAYOUT_ENCRYPTION_KEY?.trim()??"");
async function key(){
 const raw=cfg.FACULTY_PAYOUT_ENCRYPTION_KEY?.trim();
 if(!raw||!bankStorageReady())throw Error("Bank storage is unavailable");
 return crypto.subtle.importKey("raw",Uint8Array.from(raw.match(/../g)!,x=>parseInt(x,16)),{name:"AES-GCM"},false,["encrypt","decrypt"]);
}
async function encrypt(id:string,details:PayoutBankDetails){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:context(id)},await key(),utf8.encode(JSON.stringify(details)));
 return "v1."+base64(iv)+"."+base64(new Uint8Array(ciphertext));
}
async function decrypt(id:string,sealed:string){
 const [version,iv,ciphertext,...extra]=sealed.split(".");
 if(version!=="v1"||!iv||!ciphertext||extra.length)throw Error("Invalid bank record");
 const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(iv),additionalData:context(id)},await key(),bytes(ciphertext));
 return bankDetails.parse(JSON.parse(new TextDecoder().decode(plain)));
}

export async function payoutBankSummary(id:string){
 const row=await read(id);
 if(!row)return null;
 const {account}=await decrypt(id,row.encrypted_details);
 return {lastFour:account.slice(-4),updatedAt:row.updated_at};
}

export async function savePayoutBank(faculty:Pick<Faculty,"id"|"email">,form:URLSearchParams){
 const details=bankDetails.safeParse({holder:form.get("holder"),bank:form.get("bank"),account:form.get("account"),ifsc:form.get("ifsc")});
 if(!details.success)return "invalid";
 if(form.get("confirm")?.trim()!==details.data.account)return "mismatch";
 const sealed=await encrypt(faculty.id,details.data);
 const updated=await db().prepare(`INSERT INTO faculty_payout_accounts (faculty_id,encrypted_details,updated_at)
  SELECT id,?,? FROM faculty_profiles WHERE id=? AND email=? AND active=1 AND NOT EXISTS (SELECT 1 FROM expert_profiles ep WHERE ep.faculty_id=faculty_profiles.id AND ep.review_status<>'approved')
  ON CONFLICT(faculty_id) DO UPDATE SET encrypted_details=excluded.encrypted_details,updated_at=excluded.updated_at`)
  .bind(sealed,new Date().toISOString(),faculty.id,faculty.email).run();
 return updated.meta.changes?"saved":"unavailable";
}

export async function removePayoutBank(faculty:Pick<Faculty,"id"|"email">){
 await db().prepare(`DELETE FROM faculty_payout_accounts WHERE faculty_id=? AND EXISTS
  (SELECT 1 FROM faculty_profiles WHERE id=? AND email=? AND active=1)`).bind(faculty.id,faculty.id,faculty.email).run();
}

export async function listPayoutBankStatus(){
 type Entry={id:string;name:string;email:string;active:number;updated_at:string|null};
 return (await db().prepare(`SELECT f.id,f.name,f.email,f.active,b.updated_at FROM faculty_profiles f
 LEFT JOIN faculty_payout_accounts b ON b.faculty_id=f.id
 WHERE f.active=1 OR b.faculty_id IS NOT NULL ORDER BY b.updated_at IS NULL, f.name, f.id`).all<Entry>()).results;
}

export async function readFullPayoutBank(id:string){
 const row=await read(id);
 return row?{details:await decrypt(id,row.encrypted_details),updatedAt:row.updated_at}:null;
}

export async function readPayoutBankForm(req:Request){
 if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/x-www-form-urlencoded"||!req.body)return null;
 const reader=req.body.getReader(),decoder=new TextDecoder();
 let size=0,body="";
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   size+=value.length;if(size>4096){await reader.cancel();return null;}
   body+=decoder.decode(value,{stream:true});
  }
  return new URLSearchParams(body+decoder.decode());
 }finally{reader.releaseLock();}
}
