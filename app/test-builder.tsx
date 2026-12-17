"use client";
import {useRef,useState,type ReactNode} from "react";
import {draftToText,importQuestions,sampleQuestionPaper,type DraftQuestion} from "@/lib/question-import";
import "./test-builder.css";

type Props={slug:string;batch:string;day:number;initial:{title:string;pass:number;minutes:number;questions:DraftQuestion[]};extra?:ReactNode;action?:string};
declare global{interface Window{pdfjsLib?:{getDocument:(o:{data:ArrayBuffer})=>{promise:Promise<{numPages:number;getPage:(n:number)=>Promise<{getTextContent:()=>Promise<{items:{str:string;transform:number[];hasEOL?:boolean}[]}>}>}>};GlobalWorkerOptions:{workerSrc:string}}}}

let pdfLoader:Promise<NonNullable<Window["pdfjsLib"]>>|null=null;
function loadPdfJs(){
 if(window.pdfjsLib)return Promise.resolve(window.pdfjsLib);
 pdfLoader??=new Promise((resolve,reject)=>{
  const s=document.createElement("script");s.src="/vendor/pdfjs/pdf.min.js";
  s.onload=()=>{if(window.pdfjsLib){window.pdfjsLib.GlobalWorkerOptions.workerSrc="/vendor/pdfjs/pdf.worker.min.js";resolve(window.pdfjsLib);}else reject(new Error("pdf"));};
  s.onerror=()=>{pdfLoader=null;reject(new Error("pdf"));};
  document.head.appendChild(s);
 });
 return pdfLoader;
}
async function pdfText(file:File){
 const lib=await loadPdfJs(),pdf=await lib.getDocument({data:await file.arrayBuffer()}).promise;
 const pages:string[]=[];
 for(let n=1;n<=pdf.numPages&&n<=40;n++){
  const items=(await (await pdf.getPage(n)).getTextContent()).items;
  let line="",y:number|null=null;const lines:string[]=[];
  for(const it of items){
   const ny=it.transform?.[5]??0;
   if(y!==null&&Math.abs(ny-y)>3){lines.push(line);line="";}
   line+=it.str;y=ny;
   if(it.hasEOL){lines.push(line);line="";y=null;}
  }
  if(line)lines.push(line);
  pages.push(lines.join("\n"));
 }
 return pages.join("\n");
}

const blank=():DraftQuestion=>({q:"",options:["",""],answer:-1});

export function TestBuilder({slug,batch,day,initial,extra,action="/forms/admin/control/assessment"}:Props){
 const [title,setTitle]=useState(initial.title);
 const [qs,setQs]=useState<DraftQuestion[]>(initial.questions);
 const [notes,setNotes]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const [mode,setMode]=useState<"replace"|"append">("replace");
 const [confirmClear,setConfirmClear]=useState(false);
 const [error,setError]=useState("");
 const [preview,setPreview]=useState(false);
 const form=useRef<HTMLFormElement>(null);
 const file=useRef<HTMLInputElement>(null);
 const missing=qs.filter(q=>q.answer<0||!q.q.trim()||q.options.some(o=>!o.trim())).length;
 const set=(i:number,f:(q:DraftQuestion)=>DraftQuestion)=>setQs(a=>a.map((q,j)=>j===i?f(q):q));

 async function onFile(f:File|undefined){
  if(!f)return;
  setBusy(true);setError("");setNotes([]);
  try{
   if(f.size>8*1024*1024)throw new Error("big");
   const text=/\.pdf$/i.test(f.name)||f.type==="application/pdf"?await pdfText(f):await f.text();
   const r=importQuestions(text);
   if(r.questions.length){setQs(a=>mode==="append"?[...a,...r.questions].slice(0,30):r.questions);if(!title.trim())setTitle(f.name.replace(/\.[^.]+$/,"").slice(0,120));}
   setNotes(r.notes.length?r.notes:["Imported "+r.questions.length+" question"+(r.questions.length===1?"":"s")+". Check them below, then save."]);
  }catch(e){
   setError(e instanceof Error&&e.message==="big"?"That file is larger than 8 MB.":"The file could not be read. Use a text-based PDF (not a scanned photo) or a .txt file.");
  }
  setBusy(false);if(file.current)file.current.value="";
 }
 function submit(e:React.FormEvent<HTMLFormElement>){
  if(!qs.length&&!title.trim())return; // removing the test
  if(!title.trim()){e.preventDefault();setError("Give the test a title.");return;}
  if(!qs.length){e.preventDefault();setError("Add at least one question.");return;}
  if(missing){e.preventDefault();setError(missing+" question"+(missing===1?" is":"s are")+" incomplete. Every question needs text, filled options and a correct answer.");return;}
  setError("");
 }
 const download=()=>{
  const a=document.createElement("a");a.href="data:text/plain;charset=utf-8,"+encodeURIComponent(sampleQuestionPaper);a.download="question-paper-format.txt";a.click();
 };
 function removeTest(){setQs([]);setTitle("");setConfirmClear(false);setTimeout(()=>form.current?.requestSubmit(),0);}

 return <form ref={form} action={action} method="post" className="tb" onSubmit={submit}>
  <input type="hidden" name="slug" value={slug}/><input type="hidden" name="batch" value={batch}/><input type="hidden" name="day" value={day}/>
  <input type="hidden" name="questions" value={draftToText(qs.map(q=>({...q,q:q.q.trim(),options:q.options.map(o=>o.trim())})))}/>
  <div className="tb-grid">
   <label className="tb-wide">Test title<input name="title" value={title} maxLength={120} onChange={e=>setTitle(e.target.value)} placeholder={"Day "+day+" quiz"}/></label>
   <label>Pass mark (%)<input name="pass" type="number" min={0} max={100} defaultValue={initial.pass}/></label>
   <label>Time limit (minutes)<input name="minutes" type="number" min={1} max={180} defaultValue={initial.minutes}/></label>
   {extra&&<div className="tb-wide">{extra}</div>}
  </div>

  <section className="tb-import" aria-label="Import questions">
   <div><strong>Import from a question paper</strong><p>Upload a PDF or .txt in the format <code>Q: …</code> <code>A) …</code> <code>B) …</code> <code>Answer: B</code>. Questions appear below for you to check.</p></div>
   <div className="tb-import-actions">
    <label className="tb-seg"><input type="radio" checked={mode==="replace"} onChange={()=>setMode("replace")}/> Replace</label>
    <label className="tb-seg"><input type="radio" checked={mode==="append"} onChange={()=>setMode("append")}/> Add to existing</label>
    <input ref={file} aria-label="Upload question paper" type="file" accept="application/pdf,.pdf,.txt,.md,text/plain" hidden onChange={e=>onFile(e.target.files?.[0])}/>
    <button type="button" className="btn secondary" disabled={busy} onClick={()=>file.current?.click()}>{busy?"Reading file…":"Upload PDF / text"}</button>
    <button type="button" className="textlink" onClick={download}>Download format sample</button>
   </div>
  </section>
  {error&&<p className="tb-msg tb-error" role="alert">{error}</p>}
  {notes.length>0&&<ul className="tb-msg tb-notes" role="status">{notes.map((n,i)=><li key={i}>{n}</li>)}</ul>}

  <div className="tb-bar">
   <strong>{qs.length} question{qs.length===1?"":"s"}</strong>
   {missing>0?<span className="tb-chip tb-warn">{missing} incomplete</span>:qs.length>0&&<span className="tb-chip tb-ok">Ready</span>}
   <span className="tb-spacer"/>
   <button type="button" className="textlink" onClick={()=>setPreview(p=>!p)} aria-pressed={preview}>{preview?"Edit questions":"Preview as student"}</button>
  </div>

  {preview?<ol className="tb-preview">{qs.map((q,i)=><li key={i}><p>{q.q||"(empty question)"}</p><ul>{q.options.map((o,k)=><li key={k}><span className="tb-radio" aria-hidden="true"/>{o||"(empty option)"}</li>)}</ul></li>)}</ol>
  :<ol className="tb-list">
   {qs.map((q,i)=><li key={i} className={"tb-q"+(q.answer<0?" tb-q-open":"")}>
    <div className="tb-q-head"><span className="tb-num">{i+1}</span>
     <textarea aria-label={"Question "+(i+1)} rows={2} maxLength={400} value={q.q} placeholder="Type the question" onChange={e=>set(i,x=>({...x,q:e.target.value}))}/>
     <div className="tb-q-tools">
      <button type="button" aria-label="Move up" disabled={i===0} onClick={()=>setQs(a=>{const b=[...a];[b[i-1],b[i]]=[b[i],b[i-1]];return b;})}>↑</button>
      <button type="button" aria-label="Move down" disabled={i===qs.length-1} onClick={()=>setQs(a=>{const b=[...a];[b[i+1],b[i]]=[b[i],b[i+1]];return b;})}>↓</button>
      <button type="button" aria-label="Delete question" onClick={()=>setQs(a=>a.filter((_,j)=>j!==i))}>✕</button>
     </div></div>
    <ul className="tb-opts">{q.options.map((o,k)=><li key={k}>
     <label className="tb-correct" title="Mark as the correct answer"><input type="radio" name={"correct-"+day+"-"+i} checked={q.answer===k} onChange={()=>set(i,x=>({...x,answer:k}))}/><span>{String.fromCharCode(65+k)}</span></label>
     <input aria-label={"Option "+String.fromCharCode(65+k)+" for question "+(i+1)} maxLength={200} value={o} placeholder={"Option "+String.fromCharCode(65+k)} onChange={e=>set(i,x=>({...x,options:x.options.map((y,j)=>j===k?e.target.value:y)}))}/>
     {q.options.length>2&&<button type="button" className="tb-x" aria-label={"Remove option "+String.fromCharCode(65+k)} onClick={()=>set(i,x=>({...x,options:x.options.filter((_,j)=>j!==k),answer:x.answer===k?-1:x.answer>k?x.answer-1:x.answer}))}>✕</button>}
    </li>)}</ul>
    <div className="tb-q-foot">{q.options.length<6&&<button type="button" className="textlink" onClick={()=>set(i,x=>({...x,options:[...x.options,""]}))}>+ Add option</button>}{q.answer<0&&<span className="tb-chip tb-warn">Pick the correct answer (the round button)</span>}</div>
   </li>)}
   {qs.length===0&&<li className="tb-empty">No questions yet. Upload a question paper above or add them one by one.</li>}
  </ol>}

  <div className="tb-actions">
   {qs.length<30&&<button type="button" className="btn secondary" onClick={()=>{setQs(a=>[...a,blank()]);setPreview(false);}}>+ Add question</button>}
   <span className="tb-spacer"/>
   {(initial.questions.length>0||qs.length>0)&&(confirmClear
    ?<><span className="tb-warn-text">Remove this test for all students?</span><button type="button" className="btn secondary" onClick={()=>setConfirmClear(false)}>Keep</button><button type="button" className="btn tb-danger" onClick={removeTest}>Yes, remove</button></>
    :<button type="button" className="textlink tb-danger-link" onClick={()=>setConfirmClear(true)}>Remove test</button>)}
   <button className="btn primary" type="submit">Save Day {day} test</button>
  </div>
  <p className="tb-hint">Up to 30 questions, 2 to 6 options each. Students see questions in this order and the test opens after that day&apos;s class ends.</p>
 </form>;
}
