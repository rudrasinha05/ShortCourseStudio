import {applyLifecycle,type LifecycleAction} from "@/lib/batch-operations";
import {back,guardForm,text} from "@/lib/batch-ops-route";

export const dynamic="force-dynamic";

// Administrator only. Confirms a postpone or cancel after the preview page.
export async function POST(req:Request){
  const g=await guardForm(req,"batch_postpone_cancel",[]);
  if(g instanceof Response)return g;
  const f=g.form,action=f.get("action")==="cancel"?"cancel":f.get("action")==="postpone"?"postpone":"";
  if(!action)return text("Invalid action.",400);
  const r=await applyLifecycle(g.actor,f.get("key")??"",{slug:f.get("slug")??"",batch:f.get("batch")??"",action:action as LifecycleAction,reason:f.get("reason")??"",newStart:f.get("newStart")??"",message:f.get("message")??""});
  if(!r.ok)return back("/admin/batch-ops?status="+(r.duplicate?"duplicate":"invalid"));
  return back("/admin/batch-ops?status=applied&notified="+r.notified+"&paid="+r.paid);
}
