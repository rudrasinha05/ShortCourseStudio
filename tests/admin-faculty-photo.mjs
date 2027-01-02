import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
// Integration on disposable local D1 + R2; never touches production faculty data.
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {Miniflare} from "miniflare";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
const root="dist/server",origin="https://site.test";
const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"owner@example.invalid"}});
const admin={"oai-authenticated-user-id":"owner","oai-authenticated-user-email":"owner@example.invalid"};
const student={"oai-authenticated-user-id":"student","oai-authenticated-user-email":"student@example.invalid"};
const staff={"oai-authenticated-user-id":"admissions","oai-authenticated-user-email":"staff@example.invalid"};
const png1=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFElEQVR4nGOsOBHAAANMDEgANwcAT0wBmNDbFAUAAAAASUVORK5CYII=","base64");
const png2=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFElEQVR4nGM0CrjEAANMDEgANwcAQswBXMtk+isAAAAASUVORK5CYII=","base64");
const active="4d19fc1b-80b1-44fb-8480-61194a1cea22",inactive="6d19fc1b-80b1-44fb-8480-61194a1cea23",missing="7d19fc1b-80b1-44fb-8480-61194a1cea24";
const endpoint=id=>"/admin/faculty-photo/"+id;
const req=(path,who=admin,options={})=>scopedFetch(mf,origin+path,{...options,headers:{...who,...options.headers},redirect:"manual"});
const upload=(id,who=admin,body=png1,extra={})=>req(endpoint(id),who,{method:"POST",body,headers:{"content-type":"image/png",origin,...extra}});
const remove=(id,who=admin,extra={})=>req(endpoint(id),who,{method:"DELETE",headers:{origin,...extra}});
try{
 const db=await mf.getD1Database("DB"),bucket=await mf.getR2Bucket("BUCKET");
 for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
 await seedFixtureCourses(db);
 for(const [id,enabled,email] of [[active,1,"active@example.invalid"],[inactive,0,"inactive@example.invalid"]])await db.prepare("INSERT INTO faculty_profiles(id,email,name,department,designation,qualification,bio,active,created_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(id,email,"Photo Test Faculty","CSE","Assistant Professor","M.Tech","Unchanged biography",enabled,new Date().toISOString()).run();
 await db.prepare("INSERT INTO admin_staff(email,role,active,updated_at) VALUES(?,?,?,?)").bind("staff@example.invalid","admissions",1,new Date().toISOString()).run();
 const directory=await req("/admin?section=faculty&view=directory");assert.equal(directory.status,200);const html=await directory.text();assert.match(html,/Edit instructor profile/);assert.match(html,/Upload instructor photo/);assert.ok(html.includes("faculty-photo-"+active));assert.ok(html.includes("faculty-photo-"+inactive));assert.match(html,/Save instructor profile/);
 assert.equal((await req(endpoint(active),{})).status,403);
 for(const actor of [{},student,staff]){assert.equal((await upload(active,actor)).status,403);assert.equal((await remove(active,actor)).status,403);}
 assert.equal((await upload(active,admin,png1,{origin:"https://evil.test"})).status,403);
 assert.equal((await upload(active,admin,png1,{"sec-fetch-site":"cross-site"})).status,403);
 assert.equal((await upload(missing)).status,404);assert.equal((await upload("not-a-uuid")).status,404);
 assert.equal((await upload(active,admin,Buffer.from("<svg/>"))).status,400);
 assert.equal((await upload(active,admin,png1,{"content-type":"image/svg+xml"})).status,415);
 assert.equal((await upload(active,admin,Buffer.alloc(2*1024*1024+1))).status,413);
 assert.equal(await bucket.head("faculty-profile-photos/"+active+".png"),null);
 assert.equal((await upload(active)).status,204);
 const photo=await req(endpoint(active));assert.equal(photo.status,200);assert.equal(photo.headers.get("cache-control"),"private, no-store");assert.equal(photo.headers.get("content-type"),"image/png");assert.deepEqual(Buffer.from(await photo.arrayBuffer()),png1);
 assert.equal((await req(endpoint(active),student)).status,403);
 const publicPhoto=await req("/faculty/photo/"+active,{});assert.equal(publicPhoto.status,200);assert.deepEqual(Buffer.from(await publicPhoto.arrayBuffer()),png1);
 assert.equal((await upload(active,admin,png2)).status,204);assert.deepEqual(Buffer.from(await (await req(endpoint(active))).arrayBuffer()),png2);
 const after=await (await req("/admin?section=faculty&view=directory")).text();assert.match(after,/Replace instructor photo/);assert.match(after,/Remove uploaded photo/);assert.ok(after.includes(endpoint(active)));
 assert.equal((await upload(inactive)).status,204);assert.equal((await req(endpoint(inactive))).status,200);assert.equal((await req("/faculty/photo/"+inactive,{})).status,404);
 assert.equal((await remove(active,admin,{origin:"https://evil.test"})).status,403);
 assert.equal((await remove(active)).status,204);assert.equal((await req(endpoint(active))).status,404);assert.equal((await req("/faculty/photo/"+active,{})).status,404);
 assert.equal((await req(endpoint(inactive))).status,200);
 const row=await db.prepare("SELECT bio,email,active FROM faculty_profiles WHERE id=?").bind(active).first();assert.deepEqual(row,{bio:"Unchanged biography",email:"active@example.invalid",active:1});
 const events=await db.prepare("SELECT action FROM admin_audit WHERE target=? ORDER BY id").bind(active).all();assert.deepEqual(events.results.map(r=>r.action),["upload faculty photo","upload faculty photo","remove faculty photo"]);
 console.log("PASS: admin faculty photo directory, authorization, origin, file validation, R2 upload/replacement/removal, inactive privacy, audit and unchanged profile fields.");
}finally{await mf.dispose();}
