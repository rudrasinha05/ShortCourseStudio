import {actorFor,audit} from "@/lib/admin-controls";
import {authorizedAdmin,db,isAdminIdentity,isPortalAdmin} from "@/lib/enrollment";
import {approvedFormOrigin} from "@/lib/same-origin-form";
import {backupJson,countRows,CONFIRM_PHRASE,previewRows,wipeData,deleteRows,ROWS_PHRASE,ROW_LIMIT,RowsLinkedError} from "@/lib/data-reset";

export const dynamic="force-dynamic";
const H={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
const CSS=`:root{color-scheme:light dark;--bg:#f6f7f9;--card:#fff;--ink:#14181f;--mut:#5b6472;--line:#dfe3ea;--acc:#0b5ed7;--danger:#b42318;--dangerbg:#fdecea;--warnbg:#fff7e0;--zebra:#f8f9fb}
@media(prefers-color-scheme:dark){:root{--bg:#0f1319;--card:#171d26;--ink:#e8ecf2;--mut:#9aa5b5;--line:#2a3340;--acc:#6ea8fe;--danger:#ff8a80;--dangerbg:#3a1a18;--warnbg:#3a3015;--zebra:#1b2230}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
.wrap{max-width:1180px;margin:0 auto;padding:24px 16px 120px}
h1{font-size:24px;margin:0 0 4px}h2{font-size:16px;margin:0 0 8px}
.lead{color:var(--mut);margin:0 0 18px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin:0 0 14px}
.warn{background:var(--warnbg);border-color:#e6c75a}
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin:0 0 16px}
.step b{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--acc);color:#fff;font-size:13px;margin-right:8px}
.btn{display:inline-block;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:8px;padding:8px 12px;font:inherit;cursor:pointer;text-decoration:none}
.btn:hover{border-color:var(--acc)}.btn.primary{background:var(--acc);border-color:var(--acc);color:#fff}.btn.danger{background:var(--danger);border-color:var(--danger);color:#fff}
.tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px}
.tools input[type=search]{flex:1;min-width:200px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font:inherit}
details.t{border:1px solid var(--line);border-radius:10px;background:var(--card);margin:0 0 8px;overflow:hidden}
details.t>summary{display:flex;align-items:center;gap:10px;padding:10px 12px;cursor:pointer;list-style:none}
details.t>summary::-webkit-details-marker{display:none}
details.t>summary::before{content:"\\25B8";color:var(--mut);transition:transform .15s}details.t[open]>summary::before{transform:rotate(90deg)}
.name{font-weight:650;font-family:ui-monospace,Consolas,monospace;font-size:14px}.pill{margin-left:auto;background:var(--zebra);border:1px solid var(--line);border-radius:999px;padding:1px 10px;font-size:12px;color:var(--mut)}
.body{padding:0 12px 12px;border-top:1px solid var(--line)}
.scroll{overflow:auto;max-height:340px;border:1px solid var(--line);border-radius:8px;margin:10px 0}
table{border-collapse:collapse;width:100%;font-size:13px}th,td{padding:6px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;max-width:280px;overflow-wrap:anywhere}
th{position:sticky;top:0;background:var(--zebra);z-index:1;white-space:nowrap}tbody tr:nth-child(even){background:var(--zebra)}tbody tr:hover{outline:1px solid var(--acc);outline-offset:-1px}
td:first-child,th:first-child{width:34px;text-align:center}
.rowbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.rowbar input[name=rconfirm]{padding:7px 9px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font:inherit;min-width:190px}
.note{color:var(--mut);font-size:12.5px;margin:4px 0}
.sticky{position:fixed;left:0;right:0;bottom:0;background:var(--card);border-top:1px solid var(--line);padding:10px 16px;box-shadow:0 -4px 16px rgba(0,0,0,.12)}
.sticky .in{max-width:1180px;margin:0 auto;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.sticky input[name=confirm]{flex:1;min-width:220px;padding:9px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font:inherit}
@media(max-width:640px){.wrap{padding:16px 10px 150px}th,td{padding:5px 6px}}`;
const html=(body:string,status=200)=>new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Data reset</title><style>${CSS}</style><body><div class="wrap">${body}</div>`,{status,headers:{...H,"content-type":"text/html; charset=utf-8"}});
// Owner only: a signed-in delegated administrator is refused. The deployment admin secret still works.
const ownerOnly=async(req:Request)=>isPortalAdmin(req.headers)?isAdminIdentity(req.headers):authorizedAdmin(req);
const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c] as string));

// Administrator only. Step 1: download the backup. Step 2: pick rows or whole tables and delete.
export async function GET(req:Request){
 if(!await ownerOnly(req))return html("<p>Only the site owner can use this page.</p>",403);
 if(new URL(req.url).searchParams.get("download")==="1"){
  const stamp=new Date().toISOString().slice(0,19).replace(/[:T]/g,"-");
  return new Response(await backupJson(db()),{headers:{...H,"content-type":"application/json","content-disposition":`attachment; filename="scs-backup-${stamp}.json"`}});
 }
 const counts=await countRows(db());
 const live=Object.entries(counts).filter(([,n])=>n>0);
 const total=live.reduce((a,[,n])=>a+n,0);
 const rowForms:string[]=[];
 const tbl=async(t:string,n:number,idx:number)=>{
  const rs=await previewRows(db(),t);if(!rs.length)return "";
  const cols=Object.keys(rs[0].cells),fid="rf"+idx;
  rowForms.push(`<form id="${fid}" method="post"><input type="hidden" name="action" value="delete_rows"><input type="hidden" name="table" value="${esc(t)}"></form>`);
  return `<div class="body"><p class="note">Tick single rows of <b>${esc(t)}</b> and delete only those. The table tick in the title line is not used here.</p>
<div class="scroll"><table><thead><tr><th><input type="checkbox" aria-label="Select all rows" onclick="document.querySelectorAll('input[form=${fid}][name=r]').forEach(c=>c.checked=this.checked)"></th>${cols.map(c=>`<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rs.map(r=>`<tr><td><input type="checkbox" form="${fid}" name="r" value="${r.rid}" aria-label="Select row ${r.rid}"></td>${cols.map(c=>`<td>${esc(r.cells[c])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
${n>ROW_LIMIT?`<p class="note">Showing the first ${ROW_LIMIT} of ${n} rows. Delete these, then reload to see the next rows.</p>`:""}
<div class="rowbar"><input form="${fid}" name="rconfirm" autocomplete="off" placeholder="Type ${ROWS_PHRASE}"><button class="btn danger" form="${fid}">Delete selected rows</button></div></div>`;
 };
 const cards=(await Promise.all(live.map(async([t,n],idx)=>`<details class="t" data-name="${esc(t)}"><summary><input type="checkbox" name="t" value="${esc(t)}" checked aria-label="Delete the whole table ${esc(t)}" onclick="event.stopPropagation()"><span class="name">${esc(t)}</span><span class="pill">${n} rows</span></summary>${await tbl(t,n,idx)}</details>`))).join("");
 return html(`<h1>Clear student, instructor and course data</h1>
<p class="lead">Kept: admin sign-in, admin and staff lists, site settings, feature flags, the audit log and the expert engagement and payout ledger. Everything else listed below can be deleted for good. Courses exist only when admin approves an instructor proposal or adds one in the Add Course form.</p>
<div class="steps"><div class="card step"><h2><b>1</b>Download the backup</h2><p class="note">Do this first. It cannot be undone.</p><a class="btn primary" href="?download=1">Download backup file</a></div>
<div class="card step"><h2><b>2</b>Pick what to delete</h2><p class="note">Either tick whole tables (bottom bar) or open a table and tick single rows.</p></div>
<div class="card step"><h2><b>3</b>Confirm</h2><p class="note">Rows: type ${ROWS_PHRASE} next to the table. Whole tables: type ${CONFIRM_PHRASE} in the bottom bar.</p></div></div>
<form method="post" id="main"><div class="tools"><input type="search" placeholder="Find a table" oninput="var q=this.value.toLowerCase();document.querySelectorAll('details.t').forEach(d=>d.style.display=d.dataset.name.includes(q)?'':'none')"><button type="button" class="btn" onclick="document.querySelectorAll('input[name=t]').forEach(c=>c.checked=true)">Tick all tables</button><button type="button" class="btn" onclick="document.querySelectorAll('input[name=t]').forEach(c=>c.checked=false)">Tick none</button><button type="button" class="btn" onclick="document.querySelectorAll('details.t').forEach(d=>d.open=false)">Collapse all</button><span class="note">${live.length} tables, ${total} rows</span></div>
${cards||'<div class="card">Nothing to delete.</div>'}
<div class="sticky"><div class="in"><input name="confirm" autocomplete="off" placeholder="Type ${CONFIRM_PHRASE} to delete the ticked tables"><button class="btn danger">Delete ticked tables permanently</button></div></div></form>${rowForms.join("")}`);
}
export async function POST(req:Request){
 if(!approvedFormOrigin(req)||!await ownerOnly(req))return html("<p>Only the site owner can use this page.</p>",403);
 const f=new URLSearchParams(await req.text());
 const act=f.get("action");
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
 return html(`<h1>Done</h1><p>Kept instructors: ${esc(r.keptFaculty.join(", ")||"none")}</p><ul>${gone}</ul><p><a href="/admin">Back to admin</a></p>`);
}
