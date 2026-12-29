import {ArrowRight,Quote,FileText,Glasses,Bot,Lightbulb,FlaskConical,Library,Monitor,Mic,BedDouble,Dumbbell,Bus,Stethoscope,Languages,HeartHandshake,Rocket,BookOpenCheck,Building2,ExternalLink,MapPin,Phone,Trophy} from "lucide-react";
import {TRACK_DETAILS} from "@/lib/courses";
import {GLB_ADDRESS,GLB_BTECH,GLB_CENTRES,GLB_FACILITIES,GLB_HELPLINE,GLB_PG,GLB_PLACEMENT,GLB_RECOGNITION,GLB_RECRUITERS,GLB_SITE} from "@/lib/gl-bajaj";
import {INSTITUTE} from "@/lib/programme";
import {CourseRail} from "./course-rail";
import {BRAND_ICONS} from "@/lib/brand-icons";
import type {GlbItem} from "@/lib/gl-bajaj";

type Listed={track:string;exclusive?:boolean};
const anchorFor=(track:string)=>track==="C Programming"?"regular-c-programming":(TRACK_DETAILS as Record<string,{id:string}>)[track]?.id??"";


const isDark=(hex:string)=>{const n=parseInt(hex,16),l=0.2126*(n>>16&255)+0.7152*(n>>8&255)+0.0722*(n&255);return l<90;};
const FACILITY_ICONS={lab:FlaskConical,library:Library,computer:Monitor,mic:Mic,bed:BedDouble,gym:Dumbbell,bus:Bus,medical:Stethoscope,language:Languages,care:HeartHandshake,rocket:Rocket,course:BookOpenCheck} as Record<string,typeof Library>;
const GLYPHS={vr:Glasses,robot:Bot,idea:Lightbulb};
/** A brand mark in its own colour, for the partner cards. Returns null for brands without a mark. */
export function BrandMark({brand,size=44}:{brand:string;size?:number}){
 const m=BRAND_ICONS[brand];
 if(!m)return null;
 const [x,y,w,hh]=m.box;
 return <svg viewBox={`${x} ${y} ${w} ${hh}`} width={size} height={size*hh/w} focusable="false" aria-hidden="true" fill={"#"+m.hex}><path d={m.path}/></svg>;
}
/** A chip with a tiny logo before the name. Brands without a mark get a lettered tile. */
function LogoChip({item}:{item:GlbItem}){
 const marks=(item.icons??[]).map(k=>BRAND_ICONS[k]).filter(Boolean);
 const Glyph=item.glyph?GLYPHS[item.glyph]:null;
 return <li className="glb-chip">
  {marks.length>0&&<span className="glb-logos" aria-hidden="true">{marks.map((m,i)=>{const [x,y,w,h]=m.box,wide=Math.min(40,16*w/h);return <svg key={i} viewBox={`${x} ${y} ${w} ${h}`} width={wide} height={wide*h/w} focusable="false" style={{["--brand" as string]:"#"+m.hex}} className={"glb-brand"+(isDark(m.hex)?" glb-dark":"")}><path d={m.path}/></svg>;})}</span>}
  {!marks.length&&Glyph&&<span className="glb-logos" aria-hidden="true"><Glyph size={16}/></span>}
  {!marks.length&&!Glyph&&<span className="glb-logos glb-letter" aria-hidden="true">{item.name[0]}</span>}
  {item.name}
 </li>;
}

/** One rail of subject cards (3 visible on desktop, 1 on phones), placed above Popular courses. */
export function SubjectTracks({courses}:{courses:Listed[]}){
 const tracks=Object.entries(TRACK_DETAILS).map(([track,d])=>({track,d,count:courses.filter(c=>c.track===track&&!c.exclusive).length})).filter(t=>t.count>0);
 if(!tracks.length)return null;
 return <section className="wrap home-section home-tracks" data-reveal id="subjects" aria-labelledby="subjects-title">
  <div className="section-head"><div><span className="eyebrow">SUBJECTS</span><h2 id="subjects-title">Pick a subject, then a course</h2></div><a className="textlink" href="/courses">See every course <ArrowRight size={15}/></a></div>
  <CourseRail label="Subjects" noun="subjects">{tracks.map(({track,d,count})=><a className="home-track rail-item" key={track} href={"/courses#"+anchorFor(track)}>
   <span className="course-code">{d.tag}</span><h3>{d.label}</h3><p>{d.description}</p><span className="home-track-foot"><strong>{count}</strong> course{count===1?"":"s"} <ArrowRight size={15} aria-hidden="true"/></span>
  </a>)}</CourseRail>
 </section>;
}

/** About GL Bajaj, built only from facts the institute publishes on its own website. */
export function GlBajajAtAGlance({program}:{program?:string}={}){
 return <section className="home-glb" data-reveal id="gl-bajaj" aria-labelledby="glb-title"><div className="wrap">
  <div className="section-head"><div><span className="eyebrow">{program?program+" · YOUR INSTITUTE":"YOUR INSTITUTE"}</span><h2 id="glb-title">{program?program+" at GL Bajaj":"About GL Bajaj"}</h2></div><a className="textlink" href={GLB_SITE} target="_blank" rel="noopener noreferrer">Visit glbitm.org <ExternalLink size={14} aria-hidden="true"/></a></div>
  <p className="home-glb-intro">{INSTITUTE} is in Knowledge Park 3, Greater Noida. These short courses are offered with its Department of Computer Science and Engineering (Artificial Intelligence) and the Career Development Cell.</p>
  <ul className="home-glb-badges" aria-label="Recognition">{GLB_RECOGNITION.map(([big,title,note])=><li key={title}><strong>{big}</strong><span>{title}</span><small>{note}</small></li>)}</ul>
  <div className="home-glb-grid">
   <div className="panel home-glb-card"><h3><Building2 size={18} aria-hidden="true"/> Programmes</h3>
    <h4>B.Tech</h4><ul className="home-glb-list">{GLB_BTECH.map(x=><li key={x}>{x}</li>)}</ul>
    <h4>Postgraduate</h4><ul className="home-glb-chips">{GLB_PG.map(x=><li key={x}>{x}</li>)}</ul></div>
   <div className="panel home-glb-card"><h3><Trophy size={18} aria-hidden="true"/> Centres of excellence</h3>
    <ul className="home-glb-chips">{GLB_CENTRES.map(x=><LogoChip key={x.name} item={x}/>)}</ul>
    <h4>Campus &amp; facilities</h4><ul className="home-glb-chips">{GLB_FACILITIES.map(x=>{const Icon=FACILITY_ICONS[x.icon];return <li className="glb-chip" key={x.name}><span className="glb-logos" aria-hidden="true"><Icon size={16}/></span>{x.name}</li>;})}</ul></div>
   <div className="panel home-glb-card"><h3><MapPin size={18} aria-hidden="true"/> Placements &amp; contact</h3>
    <ul className="home-glb-numbers" aria-label="Placement figures published by GL Bajaj">{GLB_PLACEMENT.map(([n,l])=><li key={l}><strong>{n}</strong><span>{l}</span></li>)}</ul>
    <h4>Recruiters include</h4><ul className="home-glb-chips">{GLB_RECRUITERS.map(x=><LogoChip key={x.name} item={x}/>)}</ul>
    <address className="home-glb-address">{GLB_ADDRESS}<br/><Phone size={14} aria-hidden="true"/> <a className="textlink" href={"tel:"+GLB_HELPLINE.tel}>{GLB_HELPLINE.label}</a></address></div>
  </div>
  <p className="home-glb-note">Recognition and placement figures are as published by GL Bajaj on glbitm.org. Short courses do not promise placement.</p>
 </div></section>;
}

/** The real sample certificate (same file as /sample-certificate.pdf), clearly marked as not issued. */
export function CertificatePreview(){
 return <section className="wrap home-section home-cert" data-reveal id="certificate-preview" aria-labelledby="cert-title">
  <div className="home-cert-grid">
   <div><span className="eyebrow">CERTIFICATE</span><h2 id="cert-title">What you take home</h2>
    <p>Finish a course and you receive a Certificate of Completion with the GL Bajaj and CodeChef marks and signature lines for the Head of CDC, the Head of CSE (AI), and the Director of GL Bajaj. Every certificate gets its own ID that anyone can verify on this site.</p>
    <ul className="home-cert-points"><li>Issued after the course and the final assessment</li><li>Unique certificate ID you can verify online</li><li>The picture is a design sample; no credential has been issued</li></ul>
    <div className="home-cert-actions"><a className="btn primary" href="/sample-certificate.pdf?v=cdc-cell" target="_blank" rel="noopener"><FileText size={16} aria-hidden="true"/> Open sample (PDF)</a><a className="btn secondary" href="/certificate">Verify a certificate</a></div></div>
   <a className="home-cert-frame" href="/sample-certificate.pdf?v=cdc-cell" target="_blank" rel="noopener" aria-label="Open the sample certificate as a PDF"><img src="/sample-certificate.webp?v=cdc-cell" alt="Sample Certificate of Completion, marked sample and not issued" width={1500} height={1061} loading="lazy"/></a>
  </div>
 </section>;
}

/** Real student reviews added by an admin. Renders nothing until at least one exists. */
export function StudentReviews({reviews}:{reviews:{name:string;course:string;text:string}[]}){
 if(!reviews.length)return null;
 return <section className="wrap home-section home-reviews" data-reveal id="reviews" aria-labelledby="reviews-title">
  <div className="section-head"><div><span className="eyebrow">STUDENT VOICES</span><h2 id="reviews-title">What students say</h2></div></div>
  <ul className="home-review-grid">{reviews.map(r=><li key={r.name+r.text.slice(0,12)}><figure><Quote size={20} aria-hidden="true"/><blockquote>{r.text}</blockquote><figcaption><strong>{r.name}</strong>{r.course&&<span>{r.course}</span>}</figcaption></figure></li>)}</ul>
 </section>;
}
