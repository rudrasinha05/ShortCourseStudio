import {actorFor,audit} from "@/lib/admin-controls";
import {authorizedAdmin,db,isAdminIdentity,isPortalAdmin} from "@/lib/enrollment";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {backupJson,countRows,CONFIRM_PHRASE,previewRows,wipeData,builtinState,setBuiltin,deleteRows,ROWS_PHRASE,ROW_LIMIT,RowsLinkedError} from "@/lib/data-reset";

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
 const bi=await builtinState(db());
 const live=Object.entries(counts).filter(([,n])=>n>0);
 const rowForms:string[]=[];
 const tbl=async(t:string,n:number,idx:number)=>{const rs=await previewRows(db(),t);if(!rs.length)return "";const cols=Object.keys(rs[0].cells),fid="rf"+idx;rowForms.push(`<form id="${fid}" method="post"><input type="hidden" name="action" value="delete_rows"><input type="hidden" name="table" value="${esc(t)}"></form>`);return `<div style="margin:6px 0 10px 24px;font-size:13px"><p style="margin:0 0 6px">Pick single rows of <b>${esc(t)}</b> and delete only those. The table tick above is not used for this.</p><div style="overflow:auto;max-height:260px;font-size:12px"><table border="1" cellspacing="0" cellpadding="3" style="border-collapse:collapse"><tr><th></th>${cols.map(c=>`<th>${esc(c)}</th>`).join("")}</tr>${rs.map(r=>`<tr><td><input type="checkbox" form="${fid}" name="r" value="${r.rid}" aria-label="Select row ${r.rid}"></td>${cols.map(c=>`<td>${esc(r.cells[c])}</td>`).join("")}</tr>`).join("")}</table></div>${n>ROW_LIMIT?`<p style="margin:4px 0;font-size:12px">Showing first ${ROW_LIMIT} of ${n}. Delete these, then reload to see the next rows.</p>`:""}<p style="margin:6px 0"><button type="button" onclick="document.querySelectorAll('input[form=${fid}][name=r]').forEach(c=>c.checked=true)">Select all rows</button> <button type="button" onclick="document.querySelectorAll('input[form=${fid}][name=r]').forEach(c=>c.checked=false)">Select none</button></p><p style="margin:6px 0"><input form="${fid}" name="rconfirm" autocomplete="off" placeholder="Type ${ROWS_PHRASE}" style="padding:6px"> <button form="${fid}" style="padding:6px 10px">Delete selected rows</button></p></div>`;};
 const rows=(await Promise.all(live.map(async([t,n],idx)=>`<li><details><summary><input type="checkbox" name="t" value="${esc(t)}" checked onclick="event.stopPropagation()"> <b>${esc(t)}</b>: ${n} rows (click to view)</summary>${await tbl(t,n,idx)}</details></li>`))).join("");
 return html(`<h1>Clear student, faculty and course data</h1>
<p>Kept: admin sign-in, admin and staff lists, site settings, feature flags, audit log. Everything below is deleted for good.</p>
<form method="post" style="border:1px solid #ccc;padding:10px;border-radius:8px;margin:0 0 14px"><b>Built-in sample courses (DA, DB, CN, CA, TC, C, exclusive): ${bi?"SHOWING":"HIDDEN"}</b><p style="margin:6px 0">Hidden means only courses you approve in the admin portal appear on the website, grouped by their subject. Wipe turns this on automatically.</p><input type="hidden" name="action" value="${bi?"builtin_off":"builtin_on"}"><button style="padding:8px 14px">${bi?"Hide built-in courses":"Show built-in courses again"}</button></form>
<ol><li><a href="?download=1">Download the backup file first</a></li><li>Then use the form.</li></ol>
<form method="post"><details open><summary>Choose what to delete (ticked = deleted)</summary><p><button type="button" onclick="document.querySelectorAll('input[name=t]').forEach(c=>c.checked=true)">Select all</button> <button type="button" onclick="document.querySelectorAll('input[name=t]').forEach(c=>c.checked=false)">Select none</button></p><ul style="list-style:none;padding-left:4px">${rows||"<li>Nothing to delete</li>"}</ul></details><label>Faculty emails to keep (optional, comma separated)<br><input name="keep_faculty" style="width:100%;padding:8px"></label><br><br>
<label>Type <b>${CONFIRM_PHRASE}</b> to confirm<br><input name="confirm" autocomplete="off" style="width:100%;padding:8px"></label><br><br>
<button style="padding:10px 16px">Delete data permanently</button></form>${rowForms.join("")}`);
}
export async function POST(req:Request){
 if(!approvedFormOrigin(req)||!await ownerOnly(req))return html("<p>Only the site owner can use this page.</p>",403);
 const f=new URLSearchParams(await req.text());
 const act=f.get("action");
 if(act==="builtin_off"||act==="builtin_on"){await setBuiltin(db(),act==="builtin_on");await audit(actorFor(req),act==="builtin_on"?"show built-in courses":"hide built-in courses","site");return html(`<p>Done: built-in courses are now ${act==="builtin_on"?"shown":"hidden"}.</p><p><a href="">Back</a></p>`);}
 if(act==="delete_rows"){
  if((f.get("rconfirm")??"").trim()!==ROWS_PHRASE)return html(`<p>Confirmation phrase did not match. Nothing was deleted.</p><p><a href="">Back</a></p>`,400);
  const ids=f.getAll("r").map(Number).filter(n=>Number.isSafeInteger(n));
  if(!ids.length)return html(`<p>No row was ticked. Nothing was deleted.</p><p><a href="">Back</a></p>`,400);
  try{const r=await deleteRows(db(),actorFor(req),f.get("table")??"",ids);return html(`<h1>Done</h1><p>${r.deleted} row(s) deleted from ${esc(f.get("table")??"")}.</p><p><a href="">Back to the list</a></p>`);}
  catch(e){return html(e instanceof RowsLinkedError?`<p>Nothing was deleted: other tables still hold rows linked to the rows you picked (${esc(e.tables.join(", "))}). Delete those linked rows first, so nothing is removed that you did not tick.</p><p><a href="">Back</a></p>`:`<p>Nothing was deleted: the table is unknown, protected, or the database refused the delete.</p><p><a href="">Back</a></p>`,409);}
 }
 if((f.get("confirm")??"").trim()!==CONFIRM_PHRASE)return html(`<p>Confirmation phrase did not match. Nothing was deleted.</p><p><a href="">Back</a></p>`,400);
 const only=f.getAll("t");
 if(!only.length)return html(`<p>No table was ticked. Nothing was deleted.</p><p><a href="">Back</a></p>`,400);
 let r;
 try{r=await wipeData(db(),actorFor(req),f.get("keep_faculty")??"",only);}catch{return html(`<p>Nothing was deleted: some ticked tables are linked to unticked ones. Tick the related tables too (for example students with their applications and payments), or use Select all.</p><p><a href="">Back</a></p>`,409);}
 const gone=Object.entries(r.before).filter(([,n])=>n>0).map(([t,n])=>`<li>${esc(t)}: ${n} → ${r.after[t]??0}</li>`).join("");
 return html(`<h1>Done</h1><p>Kept faculty: ${esc(r.keptFaculty.join(", ")||"none")}</p><ul>${gone}</ul><p><a href="/admin">Back to admin</a></p>`);
}
