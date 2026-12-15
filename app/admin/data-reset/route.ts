import {actorFor} from "@/lib/admin-controls";
import {authorizedAdmin,db,isAdminIdentity,isPortalAdmin} from "@/lib/enrollment";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {backupJson,countRows,CONFIRM_PHRASE,wipeData} from "@/lib/data-reset";

export const dynamic="force-dynamic";
const H={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
const html=(body:string,status=200)=>new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Data reset</title><body style="font:16px system-ui;max-width:640px;margin:2rem auto;padding:0 16px;line-height:1.5">${body}`,{status,headers:{...H,"content-type":"text/html; charset=utf-8"}});
// Owner only: a signed-in delegated administrator is refused. The deployment admin secret still works.
const ownerOnly=async(req:Request)=>isPortalAdmin(req.headers)?isAdminIdentity(req.headers):authorizedAdmin(req);
const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c] as string));

// Administrator only. Step 1: download the backup. Step 2: type the phrase and wipe.
export async function GET(req:Request){
 if(!await ownerOnly(req))return html("<p>Only the site owner can use this page.</p>",403);
 if(new URL(req.url).searchParams.get("download")==="1"){
  const stamp=new Date().toISOString().slice(0,19).replace(/[:T]/g,"-");
  return new Response(await backupJson(db()),{headers:{...H,"content-type":"application/json","content-disposition":`attachment; filename="scs-backup-${stamp}.json"`}});
 }
 const counts=await countRows(db());
 const rows=Object.entries(counts).filter(([,n])=>n>0).map(([t,n])=>`<li>${esc(t)}: ${n}</li>`).join("");
 return html(`<h1>Clear student, faculty and course data</h1>
<p>Kept: admin sign-in, admin and staff lists, site settings, feature flags, audit log. Everything below is deleted for good.</p>
<ol><li><a href="?download=1">Download the backup file first</a></li><li>Then use the form.</li></ol>
<details><summary>Rows that will be deleted</summary><ul>${rows||"<li>Nothing to delete</li>"}</ul></details>
<form method="post"><label>Faculty emails to keep (optional, comma separated)<br><input name="keep_faculty" style="width:100%;padding:8px"></label><br><br>
<label>Type <b>${CONFIRM_PHRASE}</b> to confirm<br><input name="confirm" autocomplete="off" style="width:100%;padding:8px"></label><br><br>
<button style="padding:10px 16px">Delete data permanently</button></form>`);
}
export async function POST(req:Request){
 if(!approvedFormOrigin(req)||!await ownerOnly(req))return html("<p>Only the site owner can use this page.</p>",403);
 const f=new URLSearchParams(await req.text());
 if((f.get("confirm")??"").trim()!==CONFIRM_PHRASE)return html(`<p>Confirmation phrase did not match. Nothing was deleted.</p><p><a href="">Back</a></p>`,400);
 const r=await wipeData(db(),actorFor(req),f.get("keep_faculty")??"");
 const gone=Object.entries(r.before).filter(([,n])=>n>0).map(([t,n])=>`<li>${esc(t)}: ${n} → ${r.after[t]??0}</li>`).join("");
 return html(`<h1>Done</h1><p>Kept faculty: ${esc(r.keptFaculty.join(", ")||"none")}</p><ul>${gone}</ul><p><a href="/admin">Back to admin</a></p>`);
}
