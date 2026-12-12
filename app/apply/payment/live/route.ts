import {cookies,headers} from "next/headers";
import {checkoutApplication} from "@/lib/billing";
import {accessCookie,refPattern} from "@/lib/form-workflows";
import {requestIdentity} from "@/lib/portals";
import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {liveState} from "@/lib/student-missing";
export const dynamic="force-dynamic";
const noStore={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...noStore,"Content-Type":"application/json"}});

export async function GET(req:Request){
 if(!await flagEnabled(db(),"payment_live_status"))return json({error:"Not found."},404);
 const ref=new URL(req.url).searchParams.get("ref")??"";
 if(!refPattern.test(ref))return json({error:"Not found."},404);
 const [cookie,h]=await Promise.all([cookies(),headers()]);
 const {row}=await checkoutApplication(ref,cookie.get(accessCookie)?.value,requestIdentity(h)?.id);
 if(!row)return json({error:"Not found."},404);
 return json(await liveState(row));
}
