import "@/app/public-restyle.css";
import {Frame} from "@/app/ui";
import {getSiteContent} from "@/lib/admin-controls";
import {cfg,db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";
import {ALL_HELP_ARTICLES} from "@/lib/help-articles";
import {publicPageMetadata} from "@/lib/seo";
import {HelpSearch} from "./help-search";

export const dynamic="force-dynamic";
export const metadata=publicPageMetadata({
 title:"Help and support",
 description:"Find your course application, resolve portal sign-in issues or contact the Short Course Studio organiser.",
 path:"/help",
});
export default async function Help(){
 const [{contact},searchEnabled]=await Promise.all([
  getSiteContent(),
  cfg.DB?flagEnabled(db(),"help_search").catch(()=>false):Promise.resolve(false),
 ]);
 return <Frame><section className="wrap narrow prose info-page"><span className="eyebrow">STUDENT SUPPORT</span><h1>Help &amp; support</h1><p>Find your application, resolve sign-in problems or contact the organiser.</p>
 {searchEnabled&&<HelpSearch articles={ALL_HELP_ARTICLES}/>}
 <section className="panel formpanel"><h2>Questions about an application</h2><p>In the Student Portal, pick your application and request a correction, ask about payment or send another question. Replies appear in the portal.</p><a className="btn primary" href="/student?view=support">Open Student Support</a><a className="textlink" href="/application-status">Recover an unlinked application</a></section>
 <section className="panel formpanel" id="sign-in"><h2>Sign-in help</h2><p>Students should use the email they applied with. Faculty and staff should use the email registered by the administrator. If the wrong account is shown, sign out inside the portal and sign in again.</p><div className="actions"><a className="textlink" href="/student">Student Portal</a><a className="textlink" href="/faculty">Faculty Portal</a><a className="textlink" href="/staff">Staff Portal</a></div></section>
 <section className="panel formpanel"><h2>Contact the organiser</h2>{contact?<p><a className="textlink" href={"mailto:"+contact}>{contact}</a></p>:<p>For a batch-specific issue, visit <a className="textlink" href="/contact">Contact us</a> or send a request through Student Support.</p>}<p>Share your application reference when needed. Do not send your tracking code, bank credentials or UPI PIN.</p></section>
 <div className="portal-links"><a className="btn secondary" href="/faq">Read the FAQ</a><a className="btn secondary" href="/contact">Contact us</a><a className="btn secondary" href="/privacy">Privacy notice</a></div>
 </section></Frame>;
}
