import {Building2,CodeXml,Video} from "lucide-react";
import {BrandMark} from "./home-sections";
import {PartnerSpinCard} from "./partner-spin-card";

// Shown until an admin saves their own partner list in Admin > Website.
const DEFAULT_PARTNERS=[
 {name:"CodeChef",role:"Final assessment platform",logo:"",url:"https://www.codechef.com"},
 {name:"Cisco Webex",role:"Live online classes",logo:"",url:"https://www.webex.com"},
];
type Partner={name:string;role:string;logo?:string;url?:string};
export function PartnersSection({partners}:{partners?:Partner[]}){
 const list=partners?.length?partners:DEFAULT_PARTNERS;
 return <section className="home-partners" data-reveal aria-label="Partners"><div className="wrap">
  <div className="section-head"><div><span className="eyebrow">CONNECTED PLATFORMS</span><h2>Where you learn and get assessed</h2></div></div>
  <ul className="partner-row">{list.map(p=>{const brand=p.logo?"":/code ?chef/i.test(p.name)?"codechef":/webex/i.test(p.name)?"webex":"";const body=<><span className={"partner-logo"+(p.logo||brand?" has-logo":"")}>{p.logo?<img src={p.logo} alt="" aria-hidden="true" width={44} height={44} loading="lazy"/>:brand?<BrandMark brand={brand}/>:/code/i.test(p.name)?<CodeXml size={30} aria-hidden="true"/>:/webex|cisco|meet|zoom/i.test(p.name)?<Video size={30} aria-hidden="true"/>:<Building2 size={30} aria-hidden="true"/>}</span><strong className="partner-mark">{p.name}</strong><small>{p.role}</small></>;
   return <li key={p.name}><PartnerSpinCard href={p.url}>{body}</PartnerSpinCard></li>;})}</ul>
 </div></section>;
}
