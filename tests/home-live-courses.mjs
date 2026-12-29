import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
const root="dist/server";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid"}});
const admin={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const req=(path,data,headers={})=>scopedFetch(mf,"https://site.test"+path,{method:data?"POST":"GET",headers:{...headers,...(data?{"Content-Type":"application/x-www-form-urlencoded",Origin:"https://site.test"}:{})},body:data?new URLSearchParams(data).toString():undefined,redirect:"manual"});
const slug="python-for-data-analytics";
try{
 const db=await mf.getD1Database("DB");
 for(const file of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+file,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 const set=(slug,status)=>db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,?,'','') ON CONFLICT(slug) DO UPDATE SET status=excluded.status").bind(slug,"batch-1",status).run();
 for(const slug of ["deep-learning-for-data-analytics","data-warehousing","network-troubleshooting","pipelining-io","c-data-structures-and-algorithms"])await set(slug,"closed");
 await set("python-for-data-analytics","open");await set("toc-computability","closed");
 const home=await (await req("/",null,admin)).text();
 const popular=home.slice(home.indexOf('id="popular"'),home.indexOf('id="popular"')+60000).split("</section>")[0];
 assert.match(popular,/python-for-data-analytics/);
 assert.doesNotMatch(popular,/\/courses\/toc-computability/,"closed courses are not shown on the home page");
 await set("toc-computability","soon");
 const again=await (await req("/",null,admin)).text();
 assert.match(again.slice(again.indexOf(`id="popular"`)).split("</section>")[0],/\/courses\/toc-computability/,"upcoming courses are shown");
 const all=await (await req("/courses",null,admin)).text();assert.match(all,/Announcement soon/);
 console.log("PASS: home page shows only current and upcoming courses");
}finally{await mf.dispose();}
