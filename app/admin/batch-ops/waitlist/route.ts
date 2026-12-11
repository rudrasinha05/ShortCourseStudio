import {notifyWaitlist} from "@/lib/batch-operations";
import {back,basePath,guardForm,text} from "@/lib/batch-ops-route";

export const dynamic="force-dynamic";

// Administrators and admissions staff only. Marks waiting people as notified.
export async function POST(req:Request){
  const g=await guardForm(req,"waitlist_notify",["admissions"]);
  if(g instanceof Response)return g;
  const slug=g.form.get("slug")??"",batch=g.form.get("batch")??"";
  if(!/^[a-z0-9-]{1,90}$/.test(slug)||!/^[A-Za-z0-9_-]{1,30}$/.test(batch))return text("Invalid batch.",400);
  const n=await notifyWaitlist(g.actor,slug,batch);
  return back(basePath(req)+"?status=waitlist&notified="+n);
}
