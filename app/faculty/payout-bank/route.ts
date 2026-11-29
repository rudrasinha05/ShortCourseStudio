import {facultyIdentity} from "@/lib/faculty-auth";
import {bankStorageReady,readPayoutBankForm,removePayoutBank,savePayoutBank} from "@/lib/faculty-payout-bank";
import {facultyFor} from "@/lib/portals";
import {approvedFormOrigin} from "@/lib/same-origin-form";

export const dynamic="force-dynamic";
const headers={"cache-control":"private, no-store","referrer-policy":"no-referrer"};
const reply=(status:number)=>new Response(null,{status,headers});
const move=(status:string)=>new Response(null,{status:303,headers:{...headers,location:"/faculty?view=income&bankStatus="+status+"#payout-bank"}});

export async function POST(req:Request){
 if(!approvedFormOrigin(req))return reply(403);
 try{
  const identity=await facultyIdentity(req.headers);
  const faculty=identity?await facultyFor(identity):null;
  if(!faculty)return reply(403);
  const form=await readPayoutBankForm(req);
  if(!form)return reply(400);
  const intent=form.get("intent");
  if(intent==="remove"){
   await removePayoutBank(faculty);
   return move("removed");
  }
  if(intent!=="save")return reply(400);
  if(!bankStorageReady())return move("unavailable");
  return move(await savePayoutBank(faculty,form));
 }catch{return move("unavailable");}
}
