// A launch course that has already started stays on the homepage slideshow while it takes applications,
// reads "Started ..." instead of a stale "Starts ...", and /courses lands on the catalogue instead of a 404.
import {Miniflare} from "miniflare";
import {readFile,readdir} from "node:fs/promises";
import assert from "node:assert/strict";

const O="https://site.test",root="dist/server",C="c-by-horesh-sir",PY="python-for-data-analytics";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const page=async(path)=>(await (await mf.dispatchFetch(O+path)).text()).replace(/<!--.*?-->/g,"").replace(/<script[\s\S]*?<\/script>/g,"");
const count=(html,text)=>html.split(text).length-1;
try{
 const db=await mf.getD1Database("DB");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())
  for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 const setting=(slug,status,schedule)=>db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET status=excluded.status,schedule=excluded.schedule,mode=excluded.mode").bind(slug,"batch-1",status,schedule,"Online").run();

 // /courses is not a page of its own: it goes to the catalogue section of the homepage.
 const redirect=await mf.dispatchFetch(O+"/courses",{redirect:"manual"});
 assert.ok([301,302,303,307,308].includes(redirect.status),"status "+redirect.status);
 assert.match(redirect.headers.get("location")||"",/^(https:\/\/site\.test)?\/#courses$/);

 // Both courses are open, and both batches started long ago.
 const past="Starts 1 January 2020 at 10:00 AM IST";
 await setting(C,"open",past);
 await setting(PY,"open",past);
 const home=await page("/");
 assert.equal(count(home,"Applications are still open"),1,"only the launch course stays in the slideshow");
 assert.match(home,/Started <time[^>]*>1 Jan 2020, 10:00 am IST<\/time>|Started\s*<time/i);
 assert.match(home,/class="poster-title"/);
 assert.doesNotMatch(home,/batch-countdown|Starts in/i);

 // Detail pages: a started batch is labelled as started, never as starting.
 const cPage=await page("/courses/"+C);
 assert.match(cPage,/Started 1 January 2020 at 10:00 AM IST/);
 assert.doesNotMatch(cPage,/Starts 1 January 2020/);
 assert.match(await page("/courses/"+PY),/Started 1 January 2020 at 10:00 AM IST/);

 // A future batch is still announced as starting.
 await setting(PY,"open","Starts 1 January 2099 at 10:00 AM IST");
 assert.match(await page("/courses/"+PY),/Starts 1 January 2099 at 10:00 AM IST/);

 // Once applications close, the started launch course leaves the slideshow.
 await setting(C,"closed",past);
 assert.equal(count(await page("/"),"Applications are still open"),0);
 console.log("started batch slideshow and /courses redirect: ok");
}finally{await mf.dispose();}
