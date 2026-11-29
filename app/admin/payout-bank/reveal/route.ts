import {actorFor,audit} from "@/lib/admin-controls";
import {isAdminIdentity,isPortalAdmin} from "@/lib/enrollment";
import {bankStorageReady,readFullPayoutBank,readPayoutBankForm} from "@/lib/faculty-payout-bank";
import {approvedFormOrigin} from "@/lib/same-origin-form";

export const dynamic="force-dynamic";
const headers={"cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","cross-origin-resource-policy":"same-origin"};
const reply=(status:number)=>new Response(null,{status,headers});

export async function POST(req:Request){
 if(!approvedFormOrigin(req)||!isPortalAdmin(req.headers)||!isAdminIdentity(req.headers))return reply(403);
 try{
  const id=(await readPayoutBankForm(req))?.get("faculty")??"";
  if(!/^[a-z0-9_-]{1,100}$/i.test(id))return reply(400);
  if(!bankStorageReady())return reply(503);
  const record=await readFullPayoutBank(id);
  if(!record)return reply(404);
  await audit(actorFor(req),"view faculty payout bank details",id);
  return Response.json(record,{headers});
 }catch{return reply(503);}
}
