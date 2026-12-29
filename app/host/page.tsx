import "@/app/public-restyle.css";
import {Frame} from "@/app/ui";
import {INSTITUTION_KINDS} from "@/lib/institution-enquiries";
import {publicPageMetadata} from "@/lib/seo";
import {Building2,ClipboardList,Award,Users} from "lucide-react";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Host your program",
 description:"Colleges, schools and institutes can host their own short-term courses and programs on Short Course Studio. Send us an enquiry.",
 path:"/host",
});
const messages:Record<string,[string,boolean]>={
 sent:["Thank you. We have received your enquiry and will contact you on the email you gave.",true],
 invalid:["Please fill in the institution, your name, a valid email and a short message (at least 10 characters).",false],
 limit:["Too many enquiries were sent from this email today. Please try again tomorrow.",false],
};
const POINTS=[
 {icon:Building2,title:"Your own program",body:"A program page with your name, audience and course catalogue."},
 {icon:Users,title:"Your faculty teach",body:"Your faculty design and run the short courses; we run the platform."},
 {icon:ClipboardList,title:"We handle the rest",body:"Applications, payments, batches, live-class links, tests and results."},
 {icon:Award,title:"Verifiable certificates",body:"Each certificate has an ID that anyone can check online."},
];
const STEPS=["Send an enquiry with a few details.","We call or email you to understand your program.","We set up your program and add your first courses.","Your students apply and learn."];

export default async function Host({searchParams}:{searchParams:Promise<{status?:string}>}){
 const {status}=await searchParams;
 const msg=status?messages[status]:undefined;
 return <Frame hideInstitution>
  <section className="wrap home-section"><span className="eyebrow">FOR INSTITUTIONS</span><h1>Host your program on Short Course Studio</h1>
   <p>Colleges, schools and institutes can run their own short-term courses on emerging technologies without building a platform.</p>
   <dl className="glance-facts">{POINTS.map(({icon:Icon,title,body})=><div className="glance-card" key={title}><span className="glance-icon" aria-hidden="true"><Icon size={21}/></span><dt>{title}</dt><dd>{body}</dd></div>)}</dl>
  </section>
  <section className="wrap home-section"><h2>How it works</h2><ol className="contact-steps">{STEPS.map((t,i)=><li key={t}><span>{i+1}</span><div><strong>{t}</strong></div></li>)}</ol></section>
  <section className="wrap home-section" id="enquiry"><h2>Send an enquiry</h2>
   {msg&&<p className={msg[1]?"success":"mutedbox"} role={msg[1]?"status":"alert"}>{msg[0]}</p>}
   <form action="/host/submit" method="post" className="panel formpanel">
    <div className="portal-fields">
     <label>Institution name<input name="institution" required minLength={2} maxLength={160}/></label>
     <label>Type of institution<select name="kind" defaultValue={INSTITUTION_KINDS[0]}>{INSTITUTION_KINDS.map(k=><option key={k}>{k}</option>)}</select></label>
     <label>Your name<input name="person" required minLength={2} maxLength={120} autoComplete="name"/></label>
     <label>Your role<input name="role" maxLength={100} placeholder="For example, Head of Department"/></label>
     <label>Email<input name="email" type="email" required maxLength={254} autoComplete="email"/></label>
     <label>Phone<input name="phone" type="tel" maxLength={32} autoComplete="tel"/></label>
     <label>City and state<input name="city" maxLength={100}/></label>
     <label>Who are the learners?<input name="audience" maxLength={160} placeholder="For example, B.Tech 2nd year, Class 9 to 12"/></label>
     <label>Expected number of students<input name="expectedStudents" maxLength={40} placeholder="For example, 200 per batch"/></label>
    </div>
    <label>Tell us about the program you want to run<textarea name="message" required minLength={10} maxLength={1500}/></label>
    <div aria-hidden="true" style={{position:"absolute",left:"-9999px",height:0,overflow:"hidden"}}><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
    <p className="admin-field-hint">We use these details only to reply to your enquiry.</p>
    <button className="btn primary">Send enquiry</button>
   </form>
  </section>
 </Frame>;
}
