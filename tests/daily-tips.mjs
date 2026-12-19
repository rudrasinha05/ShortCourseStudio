import test from "node:test";
import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import {pickDailyTips,toSlides,dayNumber,TIPS_PER_DAY} from "../lib/daily-tips.ts";
import {TIPS,TIP_CHAPTERS} from "../lib/tips-data.ts";

test("the handbook data is complete and clean",()=>{
 assert.equal(TIPS.length,3000);
 assert.equal(TIP_CHAPTERS.length,30);
 for(const [c,t] of TIPS){assert.ok(c>=0&&c<30);assert.ok(t.length>=10&&t.length<=200,t);assert.doesNotMatch(t,/^\d{4} /);}
 assert.equal(TIPS[0][1],"A bit has two possible values, 0 and 1.");
});
test("daily tips: same all day, new each day, no repeats inside a day, 3 slides of 4",()=>{
 const a=pickDailyTips(3000,"2026-12-20"),b=pickDailyTips(3000,"2026-12-20"),c=pickDailyTips(3000,"2026-12-21");
 assert.deepEqual(a,b);assert.notDeepEqual(a,c);
 assert.equal(a.length,TIPS_PER_DAY);assert.equal(new Set(a).size,a.length);
 assert.equal(a.filter(i=>c.includes(i)).length,0,"next day shows different tips");
 const seen=new Set();for(let d=0;d<250;d++)for(const i of pickDailyTips(3000,new Date(Date.parse("2027-01-01")+d*86400000).toISOString().slice(0,10)))seen.add(i);
 assert.equal(seen.size,3000,"250 days walk the whole handbook once");
 assert.deepEqual(toSlides(a).map(s=>s.length),[4,4,4]);
 assert.equal(dayNumber("nonsense"),0);
 assert.deepEqual(pickDailyTips(0,"2026-12-20"),[]);
 assert.equal(pickDailyTips(5,"2026-12-20").length,5);
});
test("homepage shows Tips for the day under the notices, three slides, only the first visible",async()=>{
 const root="dist/server",O="https://site.test";
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
 try{
  const db=await mf.getD1Database("DB");
  for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
  const html=(await(await scopedFetch(mf,O+"/",{redirect:"manual"})).text()).replaceAll("<!-- -->","");
  assert.match(html,/Tips for the day/);
  assert.ok(html.indexOf("Latest updates")<html.indexOf("Tips for the day"),"tips sit below the notices");
  assert.equal((html.match(/class="tips-no"/g)||[]).length,12);
  assert.equal((html.match(/class="tips-slide[^"]*" hidden=""/g)||[]).length,2,"two slides hidden until their turn");
  assert.match(html,/aria-label="Pause slideshow"|aria-label="Next tips"/);
 }finally{await mf.dispose();}
});

test("every course card shares one shape: picture, 3-line overview, same height",async()=>{
 const root="dist/server",O="https://site.test";
 const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
 const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
 try{
  const db=await mf.getD1Database("DB");
  for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
  for(const path of ["/","/courses"]){
   const html=(await(await scopedFetch(mf,O+path,{redirect:"manual"})).text()).replaceAll("<!-- -->","");
   const cards=html.match(/data-scs-course-card="true"/g)||[];
   assert.ok(cards.length>0,path+" has course cards");
   assert.equal((html.match(/class="scs-course-artwork( plain)?"/g)||[]).length,cards.length,path+": every card has a picture");
   assert.equal((html.match(/class="scs-card-body/g)||[]).length,cards.length);
   assert.ok((html.match(/class="clamp /g)||[]).length>=cards.length,path+": every overview is clamped");
  }
 }finally{await mf.dispose();}
});
