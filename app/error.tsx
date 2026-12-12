"use client";

import "@/app/public-restyle.css";
import "@/app/s3-public-apply.css";
import {AlertTriangle,Home,LifeBuoy,RefreshCw} from "lucide-react";
import {MenuToggle} from "./menu-toggle";
import {ThemeToggle} from "./theme-toggle";
import {SITE_NAME} from "@/lib/programme";

export default function GlobalError({
 reset,
}:{
 error:Error & {digest?:string};
 reset:()=>void;
}){
 return <>
  <a href="#main" className="skip">Skip to content</a>
  <header className="top">
   <div className="nav-sticky">
    <div className="wrap nav">
     <a className="brand" href="/">
      <span className="logo" aria-hidden="true">SCS</span>
      <span><strong>{SITE_NAME}</strong><small>From classroom to career-ready skills</small></span>
     </a>
     <MenuToggle/>
     <nav aria-label="Main">
      <a href="/">Home</a>
      <a href="/courses">Courses</a>
      <a href="/help">Help</a>
      <ThemeToggle/>
     </nav>
    </div>
   </div>
  </header>
  <main id="main">
   <section className="wrap s3-status-wrap prose">
    <div className="panel formpanel s3-status-card" role="alert">
     <span className="mini s3-status-icon warn" aria-hidden="true"><AlertTriangle size={24}/></span>
     <span className="k-pill warn">Temporary interruption</span>
     <h1>Something went wrong</h1>
     <p>We could not load this page right now. Your account, applications, and payment records remain safe. Try again, or return to the main portal.</p>
     <div className="actions">
      <button type="button" className="btn primary" onClick={()=>reset()}>
       <RefreshCw size={16} aria-hidden="true"/> Try again
      </button>
      <a className="btn secondary" href="/">
       <Home size={16} aria-hidden="true"/> Back to home
      </a>
      <a className="btn secondary" href="/help">
       <LifeBuoy size={16} aria-hidden="true"/> Help &amp; support
      </a>
     </div>
    </div>
   </section>
  </main>
 </>;
}
