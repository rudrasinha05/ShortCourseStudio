"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {AlertTriangle,Camera,CheckCircle2,Clock,Maximize2,Save,ShieldAlert} from "lucide-react";

type Q={q:string;options:string[]};
type Started={state:"started";deadline:number;now:number;violations:number;maxViolations:number;answers:number[];questions:Q[]};
const labels:Record<string,string>={"fullscreen-exit":"You left full-screen mode","tab-hidden":"You switched to another tab or window","window-blur":"The test window lost focus","camera-off":"The camera was turned off","no-face":"Your face was not visible to the camera","multiple-faces":"More than one face was visible","second-tab":"The test was opened in another tab"};
const post=async<T,>(path:string,body:object):Promise<T>=>{const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});return await r.json() as T;};

export function ProctoredTest({course,day,title,count,minutes,pass,meta,penalty=0}:{course:string;day:number;title:string;count:number;minutes:number;pass:number;meta?:string;penalty?:number}){
 const [phase,setPhase]=useState<"intro"|"loading"|"running"|"closing">("intro");
 const [error,setError]=useState(""),[agree,setAgree]=useState(false);
 const [data,setData]=useState<Started|null>(null),[answers,setAnswers]=useState<number[]>([]);
 const [left,setLeft]=useState(0),[violations,setViolations]=useState(0),[warning,setWarning]=useState(""),[needFull,setNeedFull]=useState(false),[notice,setNotice]=useState("");
 const [saveState,setSaveState]=useState<"ready"|"saving"|"saved">("ready");
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),offset=useRef(0),answersRef=useRef<number[]>([]),lastViolation=useRef(0),saving=useRef<ReturnType<typeof setTimeout>|null>(null),finishing=useRef(false),faceMisses=useRef(0);
 const base={course,day};
 useEffect(()=>{answersRef.current=answers;},[answers]);

 const stop=useCallback(()=>{stream.current?.getTracks().forEach(t=>t.stop());if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});},[]);
 const finish=useCallback(async(auto=false)=>{
  if(finishing.current)return;finishing.current=true;setPhase("closing");const snapshot=answersRef.current;
  if(saving.current){clearTimeout(saving.current);saving.current=null;}
  if(auto)await new Promise(r=>setTimeout(r,Math.random()*15000)); // time is up: answers are frozen, spread the submit spike inside the 45s server grace
  for(let i=0;i<5;i++){try{await post("/student/assessment/submit",{...base,answers:snapshot});break;}catch{/* busy server: retry with backoff + jitter; otherwise the server grades the last autosave */await new Promise(r=>setTimeout(r,(1000*2**i)+Math.random()*1500));}}
  stop();window.onbeforeunload=null;location.reload();
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[stop,course,day]);
 const violation=useCallback(async(kind:string)=>{
  const now=Date.now();if(finishing.current||now-lastViolation.current<1500)return;lastViolation.current=now;
  setWarning(labels[kind]??"A proctoring rule was broken");
  try{
   const r=await post<{violations:number;ended:boolean}>("/student/assessment/event",{...base,kind,answers:answersRef.current});
   setViolations(r.violations);
   if(r.ended){finishing.current=true;stop();window.onbeforeunload=null;location.reload();}
  }catch{/* offline: the server also enforces the deadline */}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[stop,course,day]);

 async function begin(){
  setError("");setPhase("loading");
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw new Error("This browser cannot access a camera. Use a recent Chrome, Edge or Firefox on a laptop or desktop.");
   stream.current=await navigator.mediaDevices.getUserMedia({video:true}).catch(()=>{throw new Error("Camera access is required for this proctored test. Allow the camera and try again.");});
   await document.documentElement.requestFullscreen().catch(()=>{throw new Error("Full-screen mode is required. Allow full screen and try again.");});
   const r=await post<Started|{state:string}>("/student/assessment/start",base);
   if(r.state==="already"){stop();location.reload();return;}
   if(r.state!=="started"){throw new Error("This test is not available right now.");}
   const s=r as Started;offset.current=s.now-Date.now();setData(s);setViolations(s.violations);
   const initial=Array.from({length:s.questions.length},(_,i)=>s.answers[i]??-1);
   answersRef.current=initial;setAnswers(initial);setSaveState("saved");setPhase("running");
  }catch(e){stop();setPhase("intro");setError(e instanceof Error?e.message:"Could not start the test.");}
 }

 // Camera preview.
 useEffect(()=>{if(phase==="running"&&video.current&&stream.current){video.current.srcObject=stream.current;void video.current.play().catch(()=>{});}},[phase]);
 // Timer.
 useEffect(()=>{
  if(phase!=="running"||!data)return;
  const tick=()=>{const ms=data.deadline-(Date.now()+offset.current);setLeft(Math.max(0,Math.ceil(ms/1000)));if(ms<=0)void finish(true);};
  tick();const t=setInterval(tick,1000);return()=>clearInterval(t);
 },[phase,data,finish]);
 // Proctoring listeners.
 useEffect(()=>{
  if(phase!=="running")return;
  const block=(e:Event)=>{e.preventDefault();setNotice("Copy, paste and right-click are disabled during the test.");};
  const key=(e:KeyboardEvent)=>{
   const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
   if(e.key==="F12"||e.key==="PrintScreen"||(mod&&e.shiftKey&&["i","j","c","s"].includes(k))||(mod&&["u","p","s","c","v","x","a","f"].includes(k))){e.preventDefault();setNotice("That shortcut is disabled during the test.");}
  };
  const full=()=>{if(!document.fullscreenElement){setNeedFull(true);void violation("fullscreen-exit");}else setNeedFull(false);};
  const hidden=()=>{if(document.hidden)void violation("tab-hidden");};
  const blur=()=>void violation("window-blur");
  const unload=(e:BeforeUnloadEvent)=>{e.preventDefault();};
  const track=stream.current?.getVideoTracks()[0];const ended=()=>void violation("camera-off");
  for(const ev of ["copy","cut","paste","contextmenu","selectstart","dragstart"])document.addEventListener(ev,block);
  document.addEventListener("keydown",key);document.addEventListener("fullscreenchange",full);document.addEventListener("visibilitychange",hidden);
  window.addEventListener("blur",blur);window.onbeforeunload=unload;track?.addEventListener("ended",ended);
  // A second tab on the same test counts against the one already running.
  let channel:BroadcastChannel|null=null;try{channel=new BroadcastChannel("scs-test-"+course+"-"+day);channel.onmessage=m=>{if(m.data==="hello")void violation("second-tab");};channel.postMessage("hello");}catch{/* unsupported */}
  // Face checks where the browser supports them (Chrome/Edge); other browsers rely on the camera staying on.
  const FD=(window as unknown as {FaceDetector?:new(o?:object)=>{detect:(v:HTMLVideoElement)=>Promise<unknown[]>}}).FaceDetector;
  const detector=FD?new FD({maxDetectedFaces:3,fastMode:true}):null;
  const faces=setInterval(async()=>{
   if(!detector||!video.current||video.current.readyState<2)return;
   try{const f=await detector.detect(video.current);
    if(f.length===0){faceMisses.current++;if(faceMisses.current>=3){faceMisses.current=0;void violation("no-face");}}else{faceMisses.current=0;if(f.length>1)void violation("multiple-faces");}
   }catch{/* detector unavailable */}
  },4000);
  // Autosave only when answers changed, and spread start times so thousands of students do not write in the same second.
  let lastSaved=JSON.stringify(answersRef.current);let autosave:ReturnType<typeof setInterval>|undefined;
  const autosaveStart=setTimeout(()=>{autosave=setInterval(()=>{
   const cur=JSON.stringify(answersRef.current);if(cur===lastSaved)return;
   setSaveState("saving");
   void post("/student/assessment/event",{...base,kind:"save",answers:answersRef.current}).then(()=>{lastSaved=cur;setSaveState("saved");}).catch(()=>{});
  },20000);},Math.random()*20000);
  return()=>{
   for(const ev of ["copy","cut","paste","contextmenu","selectstart","dragstart"])document.removeEventListener(ev,block);
   document.removeEventListener("keydown",key);document.removeEventListener("fullscreenchange",full);document.removeEventListener("visibilitychange",hidden);
   window.removeEventListener("blur",blur);window.onbeforeunload=null;track?.removeEventListener("ended",ended);channel?.close();clearInterval(faces);clearTimeout(autosaveStart);if(autosave)clearInterval(autosave);
  };
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[phase,violation,course,day]);

 function choose(i:number,k:number){
  setAnswers(a=>{const n=[...a];n[i]=k;return n;});
  setSaveState("saving");
  if(saving.current)clearTimeout(saving.current);
  saving.current=setTimeout(()=>{
   void post("/student/assessment/event",{...base,kind:"save",answers:answersRef.current}).then(()=>setSaveState("saved")).catch(()=>{});
  },700);
 }
 const mmss=`${Math.floor(left/60)}:${String(left%60).padStart(2,"0")}`;
 const totalQ=data?.questions.length??count;
 const answeredCount=answers.filter(v=>v>=0).length;
 const progressPct=totalQ?Math.round((answeredCount/totalQ)*100):0;
 const maxV=data?.maxViolations??3;

 if(phase!=="running"&&phase!=="closing")return <div className="s3-two-col">
  <section className="panel formpanel proctor-intro s3-card" aria-label="Test instructions">
   <h2>Before you start</h2>
   <ul className="s3-rules-list">
    <li><Clock size={18} className="s3-rule-icon" aria-hidden="true"/><span>{count} questions · {minutes} minutes · pass mark {pass}%. You can take this test <strong>once</strong>.</span></li>
    <li><Camera size={18} className="s3-rule-icon" aria-hidden="true"/><span>The test opens in <strong>full screen</strong> and your <strong>camera must stay on</strong>. Nothing is recorded or uploaded; the camera is only used to check that you are present.</span></li>
    <li><Maximize2 size={18} className="s3-rule-icon" aria-hidden="true"/><span>Do not switch tabs or windows, leave full screen, or open another tab with this test. Copy, paste and right-click are disabled.</span></li>
    <li><ShieldAlert size={18} className="s3-rule-icon" aria-hidden="true"/><span>Each violation is recorded for your instructor. After <strong>3 violations</strong> the test ends and is graded on the answers saved so far.</span></li>
    <li><Save size={18} className="s3-rule-icon" aria-hidden="true"/><span>Your answers autosave. If your connection drops, reopen this page to resume with the time that is left.</span></li>
   </ul>
   {error&&<p role="alert" className="error">{error}</p>}
   <label className="check s3-agree-box"><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/> I understand and agree to these rules.</label>
   <button type="button" className="btn primary" disabled={!agree||phase==="loading"} onClick={begin}>{phase==="loading"?"Starting…":"Start test"}</button>
  </section>
  <aside className="s3-aside-col">
   <div className="s3-card s3-card-compact">
    <h3>Test summary</h3>
    <dl className="s3-spec-dl">
     <dt>Questions</dt><dd>{count}</dd>
     <dt>Duration</dt><dd>{minutes} minutes</dd>
     <dt>Pass mark</dt><dd>{pass}%</dd>
     <dt>Attempts</dt><dd>1 attempt</dd>
     {penalty>0&&<><dt>Negative marking</dt><dd>{penalty} mark off per wrong answer</dd></>}
     <dt>Autosave</dt><dd>Every few seconds</dd>
    </dl>
   </div>
   <div className="s3-card s3-card-compact s3-card-tinted">
    <h3>Stay calm if your net drops</h3>
    <p>Every choice is saved automatically. If you disconnect, reopen this page and continue with the time remaining.</p>
   </div>
  </aside>
 </div>;

 return <section className="proctor-run s3-test-run" aria-label="Proctored test">
  <div className="proctor-bar" role="status">
   <div className="s3-test-bar-title">
    <strong>{title}</strong>
    <span className="s3-mono s3-muted">{meta??`${count} questions · ${minutes} minutes`}</span>
   </div>
   <div className="s3-test-bar-status">
    <span className="k-pill"><span className="k-pill-dot" aria-hidden="true"/>Camera on</span>
    <span className="k-pill muted">{saveState==="saving"?"Saving…":"Autosaved"}</span>
    <span className={violations>0?"k-pill warn":"k-pill muted"}>Violations: {violations}/{maxV}</span>
    <div className="s3-test-timer" data-urgent={left<=120?"true":"false"}>
     <small>Time left</small>
     <span aria-live="off">{mmss}</span>
    </div>
    <video ref={video} muted playsInline aria-label="Your camera" className="proctor-cam"/>
   </div>
  </div>
  <div className="s3-progress-wrap">
   <div className="s3-progress-head">
    <span>Answered <strong>{answeredCount}</strong> of <strong>{totalQ}</strong> questions</span>
    <span className="s3-mono">{progressPct}%</span>
   </div>
   <div className="s3-progress-track" aria-hidden="true"><div className="s3-progress-fill" style={{width:`${progressPct}%`}}/></div>
  </div>
  {warning&&<p role="alert" className="error proctor-warning">⚠ {warning}. Violation {violations} of {maxV} — the test ends at {maxV}.</p>}
  {notice&&<p className="mutedbox" role="status">{notice}</p>}
  {needFull&&<div className="proctor-overlay" role="alertdialog" aria-label="Return to full screen"><p>Return to full screen to continue the test.</p><button type="button" className="btn primary" onClick={()=>{void document.documentElement.requestFullscreen().then(()=>setNeedFull(false)).catch(()=>{});}}>Return to full screen</button></div>}
  <div className="s3-test-layout">
   <form onSubmit={e=>{e.preventDefault();void finish();}} className="panel formpanel s3-test-form">
    {data?.questions.map((q,i)=>{
     const picked=answers[i]>=0;
     return <fieldset key={i} id={"q-card-"+i} className="s3-q-card">
      <div className="s3-q-meta">
       <span>Question {i+1} of {totalQ}</span>
       <span className={picked?"k-pill":"k-pill muted"}>{picked?<><CheckCircle2 size={13} aria-hidden="true"/> Answered</>:"Unanswered"}</span>
      </div>
      <legend>{i+1}. {q.q}</legend>
      <div className="s3-q-options">
       {q.options.map((o,k)=><label key={k} className="check"><input type="radio" name={"q"+i} checked={answers[i]===k} onChange={()=>choose(i,k)}/> <span>{o}</span></label>)}
      </div>
     </fieldset>;
    })}
    <div className="s3-card s3-submit-card">
     <p className="mutedbox">{penalty>0?"Unanswered questions score zero (no penalty). Wrong answers lose "+penalty+" mark each. You cannot retake this test.":"Unanswered questions are marked wrong. You cannot retake this test."}</p>
     <button className="btn primary" disabled={phase==="closing"}>{phase==="closing"?"Submitting…":"Submit test"}</button>
    </div>
   </form>
   <aside className="s3-test-aside" aria-label="Question list">
    <div className="s3-card s3-card-compact">
     <h3>Your answers</h3>
     <div className="s3-q-palette">
      {data?.questions.map((_,i)=><a key={i} href={"#q-card-"+i} className="s3-q-jump" data-answered={answers[i]>=0?"true":"false"} aria-label={`Question ${i+1}, ${answers[i]>=0?"answered":"unanswered"}`}>{i+1}</a>)}
     </div>
     <div className="s3-palette-legend"><span>Filled: answered</span><span>Outlined: unanswered</span></div>
    </div>
    <div className="s3-card s3-card-compact">
     <h3>Proctoring status</h3>
     <p>Keep your camera on and stay in full screen on this tab. Your answers save automatically.</p>
     {violations>0&&<p className="k-pill warn" style={{marginTop:10}}><AlertTriangle size={14} aria-hidden="true"/> {violations} of {maxV} warnings logged</p>}
    </div>
   </aside>
  </div>
 </section>;
}
