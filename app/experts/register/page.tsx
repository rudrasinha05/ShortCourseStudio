import "@/app/public-restyle.css";
import "@/app/host/host-page.css";
import {Frame} from "@/app/ui";
import {facultyCategories,getPolicy,INDEPENDENT_PROGRAM} from "@/lib/programme-core";

export const dynamic="force-dynamic";
// Reachable by link only: not in navigation, not indexed.
export const metadata={title:"Expert registration",robots:{index:false,follow:false}};
const categoryLabel=(c:string)=>c.replaceAll("_"," ").replace(/^./,m=>m.toUpperCase());
const messages:Record<string,[string,boolean]>={
 sent:["Thank you. Your registration is submitted for review. After you sign in to the Instructor Portal with this same email address you can see the status and the reviewer's comments. No payment details are needed at this stage.",true],
 invalid:["Please check the form and try again.",false],
 name:["Enter your full name.",false],phone:["Enter a valid phone number (7 to 15 digits).",false],email:["Enter a valid email address.",false],
 organisation:["Enter your organisation.",false],designation:["Enter your designation.",false],qualification:["Enter your qualification.",false],
 experience:["Describe your experience.",false],expertise:["Describe your area of expertise.",false],category:["Choose a category.",false],availability:["Tell us when you are available.",false],
 portfolio:["The portfolio link must start with https://.",false],declaration:["Please accept the declaration to continue.",false],
 duplicate:["This email is already registered. Sign in to the Instructor Portal to see its status.",false],
 exists:["This email already belongs to an instructor account. Please contact the organiser instead.",false],
 limit:["Too many attempts. Please try again later.",false],
 closed:["Expert registration is not open right now.",false],
};
export default async function ExpertRegister({searchParams}:{searchParams:Promise<{status?:string}>}){
 const {status}=await searchParams;
 const msg=status&&Object.hasOwn(messages,status)?messages[status]:undefined;
 const policy=await getPolicy(INDEPENDENT_PROGRAM);
 const categories=policy.facultyCategories.length?policy.facultyCategories:[...facultyCategories];
 return <Frame hideInstitution>
  <section className="wrap host-hero"><span className="eyebrow">FOR EXTERNAL EXPERTS</span><h1>Register as an expert</h1>
   <p className="host-lead">Industry professionals, researchers and trainers can apply to teach short courses with Short Course Studio. Our team reviews every registration. Payment details are asked only after approval.</p>
  </section>
  <section className="wrap host-section host-enquiry" id="register"><div className="host-enquiry-side"><h2>Your details</h2><p>Use the email address you will use to sign in to the Instructor Portal. Your name and details are used only for review and teaching coordination.</p></div>
   <div>{msg&&<p className={msg[1]?"success":"mutedbox"} role={msg[1]?"status":"alert"}>{msg[0]}</p>}
   {policy.externalExperts?<form action="/experts/register/submit" method="post" className="panel formpanel">
    <div className="portal-fields">
     <label>Full name<input name="name" required minLength={2} maxLength={100} autoComplete="name"/></label>
     <label>Phone<input name="phone" type="tel" required maxLength={28} autoComplete="tel"/></label>
     <label>Professional email<input name="email" type="email" required maxLength={254} autoComplete="email"/></label>
     <label>Organisation<input name="organisation" required minLength={2} maxLength={120}/></label>
     <label>Designation<input name="designation" required minLength={2} maxLength={100}/></label>
     <label>Qualification<input name="qualification" required minLength={2} maxLength={150}/></label>
     <label>Category<select name="category" defaultValue={categories[0]}>{categories.map(c=><option key={c} value={c}>{categoryLabel(c)}</option>)}</select></label>
     <label>Availability<input name="availability" required maxLength={300} placeholder="For example, weekends or weekday evenings"/></label>
     <label>Portfolio or profile link (optional)<input name="portfolio" type="url" maxLength={500} placeholder="https://"/></label>
    </div>
    <label>Experience<textarea name="experience" required minLength={5} maxLength={600} rows={3}/></label>
    <label>Areas of expertise<textarea name="expertise" required minLength={5} maxLength={600} rows={3}/></label>
    <label className="check"><input type="checkbox" name="declaration" value="yes" required/> I declare that the details above are true and that I agree to be reviewed before I am assigned to any course.</label>
    <div aria-hidden="true" style={{position:"absolute",left:"-9999px",height:0,overflow:"hidden"}}><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
    <div className="host-form-end"><p className="admin-field-hint">Registration does not guarantee a course assignment.</p><button className="btn primary">Submit registration</button></div>
   </form>:null}</div>
  </section>
 </Frame>;
}
