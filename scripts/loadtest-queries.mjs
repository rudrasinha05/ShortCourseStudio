// The hot queries that `node scripts/loadtest-run.mjs --explain` checks with EXPLAIN QUERY PLAN.
// Each entry copies the SQL a page runs (with representative bind values), so a plan line that says
// `SCAN <table>` (no index) is a real full-table scan on the production code path.
// When a hot query in the app changes, update its copy here.
const paid="'paid'";
const enrolled="review_state='accepted' AND class_access=1 AND (slug<>'c-by-horesh-sir' OR payment_state IN ('paid','waived')) AND payment_state<>'test_paid'";
const protectedExpr="(payment_state<>'unpaid' OR payment_id IS NOT NULL OR order_id IS NOT NULL OR class_access<>0 OR review_state='accepted' OR EXISTS(SELECT 1 FROM learning_records l WHERE l.application_id=p.id))";
const email="student4242@example.invalid";
const since=new Date(Date.now()-30*86400000).toISOString();
const appId="SCS-"+"00000000000000000A5C";
export const hotQueries=[
 // ---- student side
 {name:"login by username",sql:"SELECT id,password FROM student_accounts WHERE username=?",binds:["student4242"]},
 {name:"login by email (lower(email))",sql:"SELECT id,password FROM student_accounts WHERE lower(email)=? LIMIT 2",binds:[email]},
 {name:"student dashboard: my applications",sql:"SELECT id,slug,batch,review_state,payment_state,class_access FROM applications WHERE student_user_id=? ORDER BY created_at DESC",binds:["student:00000000-0000-4000-8000-000000001092"]},
 {name:"student dashboard: notifications",sql:"SELECT id,kind,title,body,href,created_at,read_at FROM student_notifications WHERE student_id=? ORDER BY created_at DESC LIMIT 60",binds:["00000000-0000-4000-8000-000000001092"]},
 {name:"student dashboard: unread count",sql:"SELECT COUNT(*) AS n FROM student_notifications WHERE student_id=? AND read_at IS NULL",binds:["00000000-0000-4000-8000-000000001092"]},
 {name:"student data export: applications by owner",sql:"SELECT id,slug,batch,name,email,college,created_at,amount,review_state,payment_state,class_access FROM applications WHERE student_user_id=? OR (submitted_by_user_id=? AND student_user_id IS NULL)",binds:["student:x","student:x"]},
 {name:"apply: duplicate check",sql:"SELECT id FROM applications WHERE slug=? AND batch=? AND email=?",binds:["dbms","batch-1",email]},
 {name:"payment webhook: order lookup",sql:"SELECT * FROM applications WHERE order_id = ?",binds:["order_42"]},
 {name:"payment webhook: payment lookup",sql:"SELECT * FROM applications WHERE payment_id = ?",binds:["pay_42"]},
 {name:"certificate verify",sql:"SELECT issued_at,issued_name,issued_course FROM learning_records WHERE certificate_id=?",binds:["SCS-C00-2026-B01-000010"]},
 {name:"certificate verify: programme",sql:"SELECT cp.program AS program FROM learning_records l JOIN applications a ON a.id=l.application_id LEFT JOIN course_programs cp ON cp.slug=a.slug WHERE l.certificate_id=?",binds:["SCS-C00-2026-B01-000010"]},
 // ---- public catalogue
 {name:"course catalogue: batch seat counts (getCourses)",sql:"SELECT r.slug,r.batch,r.application_limit,r.closes_at,r.fee_paise,(SELECT COUNT(*) FROM applications a WHERE a.slug=r.slug AND a.batch=r.batch AND a.review_state<>'declined') AS applications FROM batch_rules r"},
 {name:"course catalogue: course settings",sql:"SELECT * FROM course_settings"},
 // ---- admin lists
 {name:"admin applications list (no filter)",sql:"SELECT id,slug,batch,name,email,college,created_at,review_state,payment_state,payment_id,class_access,amount,form_answers,order_id FROM applications WHERE (?='' OR slug=?) AND (?='' OR review_state=?) ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?",binds:["","","","",0]},
 {name:"admin applications list (deep page)",sql:"SELECT id,slug,batch,name,email,college,created_at,review_state,payment_state,payment_id,class_access,amount,form_answers,order_id FROM applications WHERE (?='' OR slug=?) AND (?='' OR review_state=?) ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?",binds:["","","","",49950]},
 {name:"admin applications list (course filter)",sql:"SELECT id,slug,batch,name,email,college,created_at,review_state,payment_state,payment_id,class_access,amount,form_answers,order_id FROM applications WHERE (?='' OR slug=?) ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?",binds:["dbms","dbms",0]},
 {name:"admin student directory: registered accounts page",sql:"SELECT id,full_name,email,created_at,(SELECT COUNT(*) FROM applications p WHERE lower(trim(p.email))=lower(trim(a.email))) AS applications,(SELECT COUNT(*) FROM applications p WHERE lower(trim(p.email))=lower(trim(a.email)) AND "+protectedExpr+") AS protectedCount FROM student_accounts a ORDER BY created_at DESC,id DESC LIMIT 15 OFFSET 0"},
 {name:"admin student history by email",sql:"SELECT id FROM applications WHERE lower(trim(email))=(SELECT lower(trim(email)) FROM applications WHERE id=?) ORDER BY created_at DESC,id DESC",binds:[appId]},
 {name:"student deletion: applications by email",sql:"SELECT COUNT(*) AS n FROM applications WHERE lower(trim(email))=?",binds:[email]},
 {name:"admin exceptions: awaiting payment",sql:"SELECT id FROM applications WHERE (payment_state='unpaid' AND review_state<>'declined' AND order_id IS NOT NULL AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%')) ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET 0"},
 {name:"admin exceptions: refund due",sql:"SELECT id FROM applications WHERE (review_state='declined' AND payment_state IN ('paid','test_paid')) ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET 0"},
 {name:"admin exceptions: open support",sql:"SELECT id FROM applications WHERE EXISTS(SELECT 1 FROM applicant_support s WHERE s.application_id=applications.id AND s.status='open') ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET 0"},
 {name:"admin support requests (open first)",sql:"SELECT id,application_id,type,message,status,created_at FROM applicant_support ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END,created_at DESC LIMIT 50"},
 // ---- overview / reports
 {name:"overview: applications in last 30 days (rows)",sql:"SELECT created_at FROM applications WHERE created_at>=?",binds:[since]},
 {name:"overview: new accounts (all rows)",sql:"SELECT created_at FROM student_accounts"},
 {name:"overview: paid in last 30 days (rows)",sql:"SELECT created_at,amount FROM applications WHERE created_at>=? AND payment_state IN ("+paid+")",binds:[since]},
 {name:"overview: demand by course",sql:"SELECT slug,COUNT(*) AS applied,SUM(CASE WHEN "+enrolled+" THEN 1 ELSE 0 END) AS enrolled FROM applications GROUP BY slug ORDER BY applied DESC LIMIT 8"},
 {name:"oversight: revenue by batch",sql:"SELECT slug,batch,COUNT(*) AS paid_count,COALESCE(SUM(amount),0) AS paid_paise FROM applications WHERE payment_state IN ("+paid+") GROUP BY slug,batch ORDER BY slug,batch"},
 {name:"oversight: paid rows for monthly totals",sql:"SELECT created_at,amount FROM applications WHERE payment_state IN ("+paid+")"},
 {name:"oversight: wrong payment mode rows",sql:"SELECT id FROM applications WHERE payment_state='test_paid' OR (payment_state='unpaid' AND order_id IS NOT NULL AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%') AND COALESCE(payment_order_mode,'')<>?) ORDER BY created_at DESC LIMIT 25",binds:["live"]},
 {name:"reports: reconciliation online captures (one day)",sql:"SELECT id,payment_id,payment_state,amount,created_at FROM applications WHERE payment_state='paid' AND (payment_id IS NULL OR payment_id NOT LIKE 'offline:%') AND created_at>=? AND created_at<? ORDER BY created_at LIMIT 2000",binds:[since,new Date().toISOString()]},
 {name:"reports: funnel per batch",sql:"SELECT a.slug,a.batch,COUNT(*) AS submitted,SUM(CASE WHEN a.review_state='accepted' THEN 1 ELSE 0 END) AS accepted,SUM(CASE WHEN l.result='passed' THEN 1 ELSE 0 END) AS passed FROM applications a LEFT JOIN learning_records l ON l.application_id=a.id GROUP BY a.slug,a.batch ORDER BY a.slug,a.batch LIMIT 300"},
 {name:"reports: batches with applications",sql:"SELECT slug,batch,COUNT(*) AS n FROM applications GROUP BY slug,batch ORDER BY slug,batch LIMIT 300"},
 {name:"programme report: per-course totals",sql:"SELECT a.slug,COUNT(DISTINCT a.id) AS applications,COUNT(DISTINCT CASE WHEN a.payment_state IN ('paid','test_paid') THEN a.id END) AS paid_n,COALESCE(SUM(CASE WHEN a.payment_state IN ('paid','test_paid') THEN a.amount END),0) AS gross FROM applications a LEFT JOIN course_programs cp ON cp.slug=a.slug LEFT JOIN course_settings cs ON cs.slug=a.slug LEFT JOIN faculty_assignments fa ON fa.slug=a.slug AND fa.batch=a.batch GROUP BY a.slug"},
 {name:"programme report: refunds per course",sql:"SELECT a.slug,COALESCE(SUM(r.amount),0) AS refunded FROM payment_refunds r JOIN applications a ON a.id=r.application_id WHERE r.status='processed' GROUP BY a.slug"},
 {name:"programme report: results per course",sql:"SELECT a.slug,COUNT(DISTINCT CASE WHEN l.result='passed' THEN a.id END) AS passed FROM applications a JOIN learning_records l ON l.application_id=a.id GROUP BY a.slug"},
 {name:"audit: change history page",sql:"SELECT * FROM admin_audit ORDER BY id DESC LIMIT 100"},
 {name:"audit: history for one application",sql:"SELECT id,actor,action,target,created_at FROM admin_audit WHERE target=? ORDER BY id DESC LIMIT 20",binds:[appId]},
 {name:"audit: recent batch activity",sql:"SELECT actor,action,target,created_at FROM admin_audit WHERE (action LIKE 'batch%' OR action LIKE 'waitlist%') ORDER BY created_at DESC LIMIT 8"},
 {name:"refunds: processed this month",sql:"SELECT COALESCE(SUM(amount),0) AS total FROM payment_refunds WHERE status='processed' AND updated_at LIKE ?",binds:["2026-12%"]},
 {name:"refunds: queue",sql:"SELECT id FROM payment_refunds WHERE status IN ('requested','pending') ORDER BY created_at LIMIT 100"},
 {name:"late payments: waiting",sql:"SELECT id FROM late_payments WHERE status='pending_admin' ORDER BY created_at LIMIT 100"},
 // ---- batch / class rooms
 {name:"batch room: roster",sql:"SELECT id,name,email,college,payment_state,review_state FROM applications WHERE slug=? AND batch=? AND review_state<>'declined' ORDER BY name",binds:["dbms","lt03-b03"]},
 {name:"batch room: certificates waiting/issued",sql:"SELECT SUM(CASE WHEN l.certificate_id IS NULL THEN 1 ELSE 0 END) AS waiting FROM applications a JOIN learning_records l ON l.application_id=a.id WHERE a.slug=? AND a.batch=?",binds:["dbms","lt03-b03"]},
 {name:"batch overview: counts per batch",sql:"SELECT COUNT(*) AS applications,SUM(CASE WHEN "+enrolled+" THEN 1 ELSE 0 END) AS enrolled FROM applications WHERE slug=? AND batch=?",binds:["dbms","lt03-b03"]},
 {name:"batch overview: late payments of a batch",sql:"SELECT COUNT(*) AS n FROM late_payments l JOIN applications a ON a.id=l.application_id WHERE a.slug=? AND a.batch=? AND l.status='pending_admin'",binds:["dbms","lt03-b03"]},
 {name:"batch overview: refunds of a batch",sql:"SELECT COUNT(*) AS n FROM payment_refunds r JOIN applications a ON a.id=r.application_id WHERE a.slug=? AND a.batch=? AND r.status IN ('requested','pending','processed')",binds:["dbms","lt03-b03"]},
 {name:"batch create: unassigned applicants of a course",sql:"SELECT id,name,email,college,batch,review_state,payment_state,created_at FROM applications WHERE slug=? AND review_state<>'declined' AND payment_state IN ('paid') ORDER BY created_at",binds:["dbms"]},
 {name:"batch students: tests per student",sql:"SELECT a.id,COUNT(t.day) AS taken FROM applications a LEFT JOIN assessment_attempts t ON t.application_id=a.id WHERE a.slug=? AND a.batch=? AND a.review_state='accepted' AND a.class_access=1 GROUP BY a.id",binds:["dbms","lt03-b03"]},
 {name:"batch tests: per-day summary",sql:"SELECT day,COUNT(*) AS n,ROUND(AVG(score_percent)) AS avg FROM assessment_attempts WHERE slug=? AND batch=? GROUP BY day",binds:["dbms","lt03-b03"]},
 {name:"proctoring flags: violations list",sql:"SELECT t.application_id,t.slug,t.batch,t.day,t.violations,t.status FROM assessment_attempts t WHERE (t.violations>0 OR t.status IN ('terminated','expired')) ORDER BY t.submitted_at DESC LIMIT 50"},
 {name:"mass notice: students of one batch",sql:"SELECT DISTINCT student_user_id FROM applications WHERE slug=? AND batch=? AND review_state='accepted' AND class_access=1 AND student_user_id LIKE 'student:%'",binds:["dbms","lt03-b03"]},
 // ---- faculty / payouts
 {name:"faculty: my batches",sql:"SELECT slug,batch,faculty_id,earned,paid FROM faculty_assignments WHERE faculty_id=?",binds:["00000000-0000-4000-9000-000000000001"]},
 {name:"faculty: payout statements",sql:"SELECT id,slug,batch,gross_paise FROM faculty_payout_statements WHERE faculty_id=? AND status='approved' ORDER BY issued_at DESC LIMIT 200",binds:["00000000-0000-4000-9000-000000000001"]},
 {name:"payouts: all assignments",sql:"SELECT slug,batch,faculty_id,earned,paid FROM faculty_assignments ORDER BY slug,batch"},
 {name:"faculty by email",sql:"SELECT id FROM faculty_profiles WHERE email=? AND active=1",binds:["faculty1@example.invalid"]},
 // ---- mail / messaging
 {name:"mail centre: audience of a batch",sql:"SELECT lower(email) AS email,name,slug,batch FROM applications WHERE slug=? AND batch=? AND review_state='accepted'",binds:["dbms","lt03-b03"]},
 {name:"mail centre: recent sends",sql:"SELECT id,subject,created_at FROM mail_log ORDER BY created_at DESC LIMIT 50"},
 {name:"bulk message deliveries by status",sql:"SELECT status,COUNT(*) FROM bulk_message_deliveries WHERE message_id=? GROUP BY status",binds:["bm1"]},
];
