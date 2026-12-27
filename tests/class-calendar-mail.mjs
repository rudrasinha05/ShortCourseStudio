import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const f=p=>readFile(p,"utf8");
const [pay,mail,cal,sessions,tx]=await Promise.all(["lib/enrollment.ts","lib/class-calendar-mail.ts","lib/course-calendar.ts","lib/class-sessions.ts","lib/transactional-email.ts"].map(f));
// The payment receipt email never carries a calendar file.
assert.doesNotMatch(pay,/courseCalendarFile/);
assert.match(pay,/sendTransactional\(row\.email,m\.subject,m\.text\);/);
assert.doesNotMatch(tx.slice(tx.indexOf("paymentReceiptEmail"),tx.indexOf("applicationReceivedEmail")),/calendar/i);
// A calendar is mailed only from saved dates: every class day needs a start and end, and the batch start text is never used.
assert.match(cal,/sessions\.length===0\|\|sessions\.some\(s=>!s\.starts_at\|\|!s\.ends_at\)/);
assert.match(cal,/confirmedOnly\?"":course\.schedule/);
assert.match(mail,/confirmedOnly:true/);
// Sent once to the whole batch when the admin saves the schedule, and not again for the same saved schedule.
assert.match(sessions,/mailClassCalendarToBatch\(slug,batch\)/);
assert.match(mail,/if\(sent===digest\)return 0;/);
console.log("class-calendar-mail ok");
