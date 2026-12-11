import "@/app/public-restyle.css";
import {Frame} from "@/app/ui";
import {BookOpen,Compass,Home,LifeBuoy} from "lucide-react";

export const metadata={title:"Page not found",robots:{index:false,follow:false}};

export default function NotFound(){
 return <Frame>
  <section className="wrap narrow prose">
   <div className="panel formpanel">
    <span className="mini" aria-hidden="true"><Compass size={21}/></span>
    <span className="eyebrow"><i/> 404 · PAGE NOT FOUND</span>
    <h1>We could not find that page</h1>
    <p>The page or course you requested may have moved, closed, or been typed incorrectly. Use the links below to continue exploring Short Course Studio.</p>
    <div className="actions">
     <a className="btn primary" href="/courses">
      <BookOpen size={16} aria-hidden="true"/> Browse courses
     </a>
     <a className="btn secondary" href="/">
      <Home size={16} aria-hidden="true"/> Back to home
     </a>
     <a className="btn secondary" href="/help">
      <LifeBuoy size={16} aria-hidden="true"/> Help &amp; support
     </a>
    </div>
   </div>
  </section>
 </Frame>;
}
