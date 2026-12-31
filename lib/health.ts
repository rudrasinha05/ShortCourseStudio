import {db} from "./enrollment";

// Minimal liveness/readiness probe for uptime monitors. It reports only "ok" or "degraded":
// no binding names, error text, versions or counts are ever included.
export async function healthResponse():Promise<Response>{
 let ok=false;
 try{const row=await db().prepare("SELECT 1 AS up").first<{up:number}>();ok=row?.up===1;}catch{ok=false;}
 return Response.json({status:ok?"ok":"degraded"},{status:ok?200:503,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
