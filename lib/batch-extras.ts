// Database access for batch settings that have no column of their own. Stored in admin_settings (no migration).
import {db,digest} from "./enrollment";
import {type BatchExtras,batchExtrasKey,parseExtras,LATE_PASS_HOURS,validPass,passGivesSeat} from "./batch-phase";

export async function getExtras(slug:string,batch:string):Promise<BatchExtras>{
 return parseExtras(await db().prepare("SELECT value FROM admin_settings WHERE key=?").bind(batchExtrasKey(slug,batch)).first<string>("value"));
}
export async function saveExtras(slug:string,batch:string,x:BatchExtras){
 await db().prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at")
  .bind(batchExtrasKey(slug,batch),JSON.stringify(x),new Date().toISOString()).run();
}
export const isLateAdmitted=async(slug:string,batch:string,applicationId:string)=>!!(await getExtras(slug,batch)).lateApps?.includes(applicationId);

// A late pass lets one named student apply after the deadline. The link holds the secret; only its hash is stored.
export async function createLatePass(slug:string,batch:string,email:string,now=Date.now(),seat=false){
 const token=crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
 const x=await getExtras(slug,batch);
 const pass={h:await digest(token),email:email.trim().toLowerCase(),exp:new Date(now+LATE_PASS_HOURS*3600000).toISOString(),...(seat?{seat:true}:{})};
 await saveExtras(slug,batch,{...x,passes:[...(x.passes??[]).filter(p=>Date.parse(p.exp)>now||p.app),pass]});
 return {token,expires:pass.exp};
}
export async function checkLatePass(slug:string,batch:string,token:string,email:string,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(token))return false;
 return validPass(await getExtras(slug,batch),await digest(token),email,now);
}
export async function latePassSeat(slug:string,batch:string,token:string,email:string,now=Date.now()){
 if(!await checkLatePass(slug,batch,token,email,now))return false;
 return passGivesSeat(await getExtras(slug,batch),await digest(token));
}
// Bind the pass to the application it created, so it works exactly once.
export async function consumeLatePass(slug:string,batch:string,token:string,applicationId:string){
 const x=await getExtras(slug,batch),h=await digest(token);
 const passes=(x.passes??[]).map(p=>p.h===h&&!p.app?{...p,app:applicationId}:p);
 await saveExtras(slug,batch,{...x,passes,lateApps:[...(x.lateApps??[]),applicationId]});
}

export const batchLocked=async(slug:string,batch:string)=>!!(await getExtras(slug,batch)).completedAt;
