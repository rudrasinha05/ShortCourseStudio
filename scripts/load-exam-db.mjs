#!/usr/bin/env node
// Database-level exam load model: replays the exact SQL a student causes (start, autosaves, submit) for N students.
// Local SQLite is an upper bound: real Cloudflare D1 adds network latency, so use the statement counts to size it.
import { Miniflare } from "miniflare";
import { readFile, readdir } from "node:fs/promises";
const N = Number(process.argv[2] || 10000), CONC = Number(process.argv[3] || 200), SAVES = Number(process.argv[4] || 6);
const mf = new Miniflare({ modules: true, script: "export default{fetch(){return new Response('ok')}}", d1Databases: { DB: "load" } });
const db = await mf.getD1Database("DB");
for (const f of (await readdir("drizzle")).filter(f => f.endsWith(".sql")).sort())
  for (const s of (await readFile("drizzle/" + f, "utf8")).split("--> statement-breakpoint")) if (s.trim()) await db.prepare(s.trim()).run();
let writes = 0, errors = 0;
const w = async (sql, ...b) => { try { await db.prepare(sql).bind(...b).run(); writes++; } catch { errors++; } };
const answers = JSON.stringify([0, 1, 2, 3, 0, 1, 2, 3, 0, 1]);
async function student(i) {
  const id = "SCS-LOAD" + i, now = Date.now();
  await w("INSERT OR IGNORE INTO assessment_sessions(application_id,day,started_at,deadline,answers,violations,log) VALUES(?,?,?,?,'[]',0,'[]')", id, 1, now, now + 9e5);
  for (let k = 0; k < SAVES; k++) await w("UPDATE assessment_sessions SET answers=?,violations=?,log=? WHERE application_id=? AND day=?", answers, 0, "[]", id, 1);
  await w("UPDATE assessment_sessions SET answers=? WHERE application_id=? AND day=?", answers, id, 1);
  await w("INSERT OR IGNORE INTO assessment_attempts(application_id,slug,batch,day,answers,correct,total,score_percent,submitted_at,status,violations) VALUES(?,?,?,?,?,?,?,?,?,?,?)", id, "dbms", "b1", 1, answers, 8, 10, 80, Date.now(), "submitted", 0);
  await w("DELETE FROM assessment_sessions WHERE application_id=? AND day=?", id, 1);
  await w("INSERT INTO student_notifications(id,student_id,kind,title,body,href,created_at) VALUES(?,?,?,?,?,?,?)", crypto.randomUUID(), id, "assessment", "Day 1 test submitted", "You scored 8/10", "/student", Date.now());
}
const t0 = performance.now(); let next = 0;
await Promise.all(Array.from({ length: CONC }, async () => { while (next < N) await student(next++); }));
const s = (performance.now() - t0) / 1000;
console.log(JSON.stringify({ students: N, concurrency: CONC, writesPerStudent: SAVES + 5, totalWrites: writes, errors, seconds: +s.toFixed(1), writesPerSecLocal: Math.round(writes / s) }));
await mf.dispose();
