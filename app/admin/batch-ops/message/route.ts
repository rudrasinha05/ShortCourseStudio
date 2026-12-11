import {sendBulk} from "@/lib/batch-operations";
import {back,basePath,guardForm} from "@/lib/batch-ops-route";

export const dynamic="force-dynamic";

// Administrators and admissions or academic staff only.
export async function POST(req:Request){
  const g=await guardForm(req,"bulk_messages",["admissions","academic"]);
  if(g instanceof Response)return g;
  const f=g.form;
  const r=await sendBulk(g.actor,f.get("key")??"",{slug:f.get("slug")??"",batch:f.get("batch")??"",audience:f.get("audience")??"",subject:f.get("subject")??"",body:f.get("body")??""});
  if(!r.ok)return back(basePath(req)+"?status="+(r.duplicate?"duplicate":"invalid"));
  return back(basePath(req)+"?status=sent&report="+r.id);
}
