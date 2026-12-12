"use client";
import {useCallback,useEffect,useRef,useState} from "react";

type Q={q:string;options:string[]};
type Started={state:"started";deadline:number;now:number;violations:number;maxViolations:number;answers:number[];questions:Q[]};
const labels:Record<string,string>={"fullscreen-exit":"You left full-screen mode","tab-hidden":"You switched to another tab or window","window-blur":"The test window lost focus","camera-off":"The camera was turned off","no-face":"Your face was not visible to the camera","multiple-faces":"More than one face was visible","second-tab":"The test was opened in another tab"};
const post=async<T,>(path:string,body:object):Promise<T>=>{const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});return await r.json() as T;};

export function ProctoredTest({course,day,title,count,minutes,pass}:{course:string;day:number;title:string;count:number;minutes:number;pass:number}){
 const [phase,setPhase]=useState<"intro"|"loading"|"running"|"closing">("intro");
 const [error,setError]=useState(""),[agree,setAgree]=useState(false);
 const [data,setData]=useState<Started|null>(null),[answers,setAnswers]=useState<number[]>([]);
 const [left,setLeft]=useState(0),[violations,setViolations]=useState(0),[warning,setWarning]=useState(""),[needFull,setNeedFull]=useState(false),[notice,setNotice]=useState("");
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),offset=useRef(0),answersRef=useRef<number[]>([]),lastViolation=useRef(0),saving=useRef<ReturnType<typeof setTimeout>|null>(null),finishing=useRef(false),faceMisses=useRef(0);
 const base={course,day};
 useEffect(()=>{answersRef.current=answers;},[answers]);

 const stop=useCallback(()=>{stream.current?.getTracks().forEach(t=>t.stop());if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});},[]);
 const finish=useCallback(async()=>{
  if(finishing.current)return;finishing.current=true;setPhase("closing");
  if(saving.current){clearTimeout(saving.current);saving.current=null;}
  try{await post("/student/assessment/submit",{...base,answers:answersRef.current});}catch{/* the server grades the last autosave */}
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
   answersRef.current=initial;setAnswers(initial);setPhase("running");
  }catch(e){stop();setPhase("intro");setError(e instanceof Error?e.message:"Could not start the test.");}
 }

 // Camera preview.
 useEffect(()=>{if(phase==="running"&&video.current&&stream.current){video.current.srcObject=stream.current;void video.current.play().catch(()=>{});}},[phase]);
 // Timer.
 useEffect(()=>{
  if(phase!=="running"||!data)return;
  const tick=()=>{const ms=data.deadline-(Date.now()+offset.current);setLeft(Math.max(0,Math.ceil(ms/1000)));if(ms<=0)void finish();};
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
  const autosave=setInterval(()=>{void post("/student/assessment/event",{...base,kind:"save",answers:answersRef.current}).catch(()=>{});},20000);
  return()=>{
   for(const ev of ["copy","cut","paste","contextmenu","selectstart","dragstart"])document.removeEventListener(ev,block);
   document.removeEventListener("keydown",key);document.removeEventListener("fullscreenchange",full);document.removeEventListener("visibilitychange",hidden);
   window.removeEventListener("blur",blur);window.onbeforeunload=null;track?.removeEventListener("ended",ended);channel?.close();clearInterval(faces);clearInterval(autosave);
  };
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[phase,violation,course,day]);

 function choose(i:number,k:number){
  setAnswers(a=>{const n=[...a];n[i]=k;return n;});
  if(saving.current)clearTimeout(saving.current);
  saving.current=setTimeout(()=>{void post("/student/assessment/event",{...base,kind:"save",answers:answersRef.current}).catch(()=>{});},700);
 }
 const mmss=`${Math.floor(left/60)}:${String(left%60).padStart(2,"0")}`;

 if(phase!=="running"&&phase!=="closing")return <section className="panel formpanel proctor-intro" aria-label="Test instructions">
  <h2>Before you start</h2>
  <ul>
   <li>{count} questions · {minutes} minutes · pass mark {pass}%. You can take this test <strong>once</strong>.</li>
   <li>The test opens in <strong>full screen</strong> and your <strong>camera must stay on</strong>. Nothing is recorded or uploaded; the camera is only used to check that you are present.</li>
   <li>Do not switch tabs or windows, leave full screen, or open another tab with this test. Copy, paste and right-click are disabled.</li>
   <li>Each violation is recorded for your faculty. After <strong>3 violations</strong> the test ends and is graded on the answers saved so far.</li>
   <li>Your answers autosave. If your connection drops, reopen this page to resume with the time that is left.</li>
  </ul>
  {error&&<p role="alert" className="error">{error}</p>}
  <label className="check"><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/> I understand and agree to these rules.</label>
  <button type="button" className="btn primary" disabled={!agree||phase==="loading"} onClick={begin}>{phase==="loading"?"Starting…":"Start test"}</button>
 </section>;

 return <section className="proctor-run" aria-label="Proctored test">
  <div className="proctor-bar" role="status"><strong>{title}</strong><span aria-live="off">Time left: {mmss}</span><span>Violations: {violations}/{data?.maxViolations??3}</span><video ref={video} muted playsInline aria-label="Your camera" className="proctor-cam"/></div>
  {warning&&<p role="alert" className="error proctor-warning">⚠ {warning}. Violation {violations} of {data?.maxViolations??3} — the test ends at {data?.maxViolations??3}.</p>}
  {notice&&<p className="mutedbox" role="status">{notice}</p>}
  {needFull&&<div className="proctor-overlay" role="alertdialog" aria-label="Return to full screen"><p>Return to full screen to continue the test.</p><button type="button" className="btn primary" onClick={()=>{void document.documentElement.requestFullscreen().then(()=>setNeedFull(false)).catch(()=>{});}}>Return to full screen</button></div>}
  <form onSubmit={e=>{e.preventDefault();void finish();}} className="panel formpanel">
   {data?.questions.map((q,i)=><fieldset key={i}><legend>{i+1}. {q.q}</legend>{q.options.map((o,k)=><label key={k} className="check"><input type="radio" name={"q"+i} checked={answers[i]===k} onChange={()=>choose(i,k)}/> {o}</label>)}</fieldset>)}
   <button className="btn primary" disabled={phase==="closing"}>{phase==="closing"?"Submitting…":"Submit test"}</button>
   <p className="mutedbox">Unanswered questions are marked wrong. You cannot retake this test.</p>
  </form>
 </section>;
}
