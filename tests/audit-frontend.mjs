// Area F audit regression: frontend, routes, accessibility and SEO fixes.
import {seedFixtureCourses} from "./helpers/seed-courses.mjs";
import {scopedFetch} from "./helpers/scoped-fetch.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readdir,readFile} from "node:fs/promises";
import {Miniflare} from "miniflare";

const O="https://site.test";
const owner={"oai-authenticated-user-id":"admin","oai-authenticated-user-email":"admin@example.invalid"};
const faculty={"oai-authenticated-user-id":"faculty-1","oai-authenticated-user-email":"faculty@example.invalid"};

test("static fixes stay in place", () => {
  const read=f=>readFileSync(f,"utf8");
  // definition lists: icon and kicker sit inside <dt>, so every <div> child of <dl> holds only dt/dd
  for(const f of ["app/how-it-works.tsx","app/programme-glance.tsx","app/programs/step/page.tsx"]){
    const s=read(f);
    assert.doesNotMatch(s,/<div className="glance-card"[^>]*><span/,`${f} has a span directly inside the dl group`);
    assert.match(s,/<div className="glance-card"[^>]*><dt><span className="glance-icon"/,`${f} icon belongs inside dt`);
  }
  // the two landmarks on the student notifications page need different names
  assert.doesNotMatch(read("app/student/notifications/page.tsx"),/aria-label="Profile reminder"/);
  // scrollable tables of the multi-programme admin pages can be reached with the keyboard
  assert.match(read("app/admin/programme-reports/programme-reports-view.tsx"),/className="tablewrap" tabIndex=\{0\}/);
  assert.match(read("app/admin/programmes/page.tsx"),/className="tablewrap" tabIndex=\{0\}/);
  // SVG <title> text must be ONE string: React renders a multi-part <title> as empty on the server (hydration error #418)
  const charts=read("app/admin/overview-charts.tsx");
  for(const m of charts.matchAll(/<title>([^<]*)<\/title>/g)) assert.match(m[1],/^\{`[^`]*`\}$/,`chart title is not a single string: ${m[1]}`);
  // no link to an undefined day plan
  assert.match(read("app/courses/[slug]/page.tsx"),/C_DAY_SLUGS\[i\]&&<a className="textlink"/);
});

test("rendered pages: no dead links from flag-gated pages, valid chart titles, hidden programme not indexed", async () => {
  const root="dist/server";
  const modules=["index.js",...(await readdir(root,{recursive:true})).filter(p=>/\.m?js$/.test(p)&&p!=="index.js")].map(p=>({type:"ESModule",path:root+"/"+p}));
  const mf=new Miniflare({modulesRoot:root,modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{SITE_ADMIN_EMAIL:"admin@example.invalid",SITE_URL:O}});
  try{
    const db=await mf.getD1Database("DB");
    for(const f of (await readdir("drizzle")).filter(x=>x.endsWith(".sql")).sort())for(const s of (await readFile("drizzle/"+f,"utf8")).split("--> statement-breakpoint"))if(s.trim())await db.prepare(s.trim()).run();
    await seedFixtureCourses(db);
    const now=new Date().toISOString();
    await db.prepare("INSERT INTO faculty_profiles (id,name,email,department,designation,bio,active,created_at) VALUES (?,?,?,?,?,?,?,?)").bind("fac-1","Dr Faculty","faculty@example.invalid","CSE","Professor","Teaches.",1,now).run();
    await db.prepare("INSERT INTO programs(slug,name,tagline,description,audience,stage_order,colour,glb,visible,created_at) VALUES('hidden-prog','Hidden','h','hidden programme','x',70,'#0f766e',0,0,?)").bind(now).run();
    await db.prepare("INSERT INTO programs(slug,name,tagline,description,audience,stage_order,colour,glb,visible,created_at) VALUES('shown-prog','Shown','h','shown programme','x',71,'#0f766e',0,1,?)").bind(now).run();
    const get=(path,h={})=>scopedFetch(mf,O+path,{headers:h,redirect:"manual"});
    const setFlags=async v=>db.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES('swarm2_feature_flags',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(v),now).run();

    // 1. Overview chart titles are real text in the server HTML (they used to be empty and broke hydration).
    let r=await get("/admin",owner);assert.equal(r.status,200);
    let html=await r.text();
    assert.match(html,/<title>[^<]+: \d+<\/title>/,"chart bars carry a tooltip text");
    assert.doesNotMatch(html,/<rect[^>]*class="ovc-bar"[^>]*><title><\/title>/,"no empty chart title");

    // 2. Course page: no link to /courses/undefined.
    for(const slug of ["c-by-horesh-sir","python-for-data-analytics"]){
      html=await (await get("/courses/"+slug)).text();
      assert.doesNotMatch(html,/\/courses\/undefined/,`${slug} links to an undefined day plan`);
    }

    // 3. Faculty tool tabs only show pages that open (flags default OFF).
    await setFlags({});
    html=await (await get("/faculty/live",faculty)).text();
    assert.match(html,/Faculty tools/);
    assert.match(html,/href="\/faculty\/live"/);
    for(const p of ["invite","agreement","flags","disputes","feedback"]){
      assert.doesNotMatch(html,new RegExp(`href="/faculty/${p}"`),`/faculty/${p} is linked while its flag is off`);
      assert.equal((await get("/faculty/"+p,faculty)).status,404,`/faculty/${p} is 404 while off`);
    }
    await setFlags({faculty_invites:true,faculty_agreement:true,proctoring_review:true,marks_dispute:true,student_feedback:true});
    html=await (await get("/faculty/live",faculty)).text();
    for(const p of ["invite","agreement","flags","disputes","feedback"])assert.match(html,new RegExp(`href="/faculty/${p}"`),`/faculty/${p} is linked once its flag is on`);

    // 4. Admin batches page: batch-ops link only when that page can open.
    await setFlags({});
    const slug="python-for-data-analytics";
    await db.prepare("INSERT INTO course_settings (slug,batch,status,schedule,mode) VALUES (?,?,'open','','online') ON CONFLICT(slug) DO UPDATE SET batch=excluded.batch,status='open'").bind(slug,"batch-1").run();
    html=await (await get("/admin/batches?course="+slug,owner)).text();
    assert.match(html,/Seat limit, fee, deadline and instructor/,"batch summary rendered");
    assert.doesNotMatch(html,/href="\/admin\/batch-ops"/);
    assert.equal((await get("/admin/batch-ops",owner)).status,404);
    await setFlags({batch_postpone_cancel:true});
    html=await (await get("/admin/batches?course="+slug,owner)).text();
    assert.match(html,/href="\/admin\/batch-ops"/);
    assert.equal((await get("/admin/batch-ops",owner)).status,200);

    // 5. SEO: hidden programme is not in the sitemap and its page is 404 + noindex; visible one is listed; expert registration stays out.
    html=await (await get("/sitemap.xml")).text();
    assert.match(html,/<loc>[^<]*\/programs\/shown-prog<\/loc>/);
    assert.doesNotMatch(html,/hidden-prog/);
    assert.doesNotMatch(html,/scs-independent/);
    assert.doesNotMatch(html,/experts/);
    r=await get("/programs/hidden-prog");assert.equal(r.status,404);assert.match(await r.text(),/<meta name="robots" content="noindex/);
    html=await (await get("/robots.txt")).text();
    assert.match(html,/Disallow: \/experts/);assert.match(html,/Disallow: \/admin/);assert.match(html,/Sitemap: /);
    html=await (await get("/experts/register")).text();
    assert.match(html,/<meta name="robots" content="noindex, nofollow"/);
    assert.match(html,/<h1>Register as an expert<\/h1>/);

    // 6. Glance lists are valid definition lists in the rendered HTML.
    for(const p of ["/","/programs/step"]){
      html=await (await get(p)).text();
      for(const dl of html.matchAll(/<dl class="glance-facts">([\s\S]*?)<\/dl>/g)){
        assert.doesNotMatch(dl[1],/<div class="glance-card"><span/,`${p} dl group has a stray span`);
        assert.match(dl[1],/<div class="glance-card"><dt>/);
      }
    }
  }finally{await mf.dispose();}
});
