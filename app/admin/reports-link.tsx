import {db} from "@/lib/enrollment";
import {flagEnabled,readFlags} from "@/lib/feature-flags";
import {attentionTotal} from "@/lib/admin-notifications";

// Links to the G5 pages. All return null while their flags are OFF, so the screens stay unchanged.
export async function ReportsLink(){
 if(!await flagEnabled(db(),"reports_insights"))return null;
 return <p><a className="btn" href="/admin/reports">Reports and insights</a></p>;
}
export async function BatchOpsLink(){
 const flags=await readFlags(db());
 if(!flags.batch_postpone_cancel&&!flags.bulk_messages&&!flags.waitlist_notify)return null;
 return <p><a className="btn secondary" href="/admin/batch-ops">Batch operations (postpone, cancel, outreach)</a></p>;
}
export async function PayoutStatementLink(){
 if(!await flagEnabled(db(),"payout_tds_statements"))return null;
 return <p><a className="btn" href="/faculty/payout-statement">View payout statements</a></p>;
}
export async function DuplicatesLink(){
 if(!await flagEnabled(db(),"duplicate_review"))return null;
 return <p><a className="btn" href="/admin/students/duplicates">Review duplicate students</a></p>;
}
export async function ConductReportsLink(){
 if(!await flagEnabled(db(),"conduct_reports"))return null;
 return <p><a className="btn secondary" href="/admin/conduct-reports">Conduct reports from instructors</a></p>;
}
// Admin tools that were reachable only by typing the address. Feature flags is always shown; the others follow their flags.
export async function AdminToolLinks(){
 const [flags,waiting]=await Promise.all([readFlags(db()),attentionTotal()]);
 return <div className="k-fs-tool-bar" aria-label="Admin tools">
  <a className="btn primary" href="/admin/notifications">Notifications{waiting>0?" ("+waiting+")":""}</a>
  <a className="btn secondary" href="/admin/batches">Batches</a>
  <a className="btn secondary" href="/admin/programmes">Programmes</a>
  <a className="btn secondary" href="/admin/host-enquiries">Institution enquiries</a>
  <a className="btn secondary" href="/admin/programme-reports">Programme reports</a>
  <a className="btn secondary" href="/admin/certificate-templates">Certificate templates</a>
  <a className="btn secondary" href="/admin/content-ownership">Content ownership</a>
  <a className="btn secondary" href="/admin/payments/flags">Feature flags</a>
  <a className="btn secondary" href="/admin/message-previews">Message previews</a>
  {flags.mail_center&&<a className="btn secondary" href="/admin/mail">Mail students</a>}
  {flags.support_threads&&<a className="btn secondary" href="/admin/support-threads">Support threads</a>}
  {flags.student_data_requests&&<a className="btn secondary" href="/admin/data-requests">Student data requests</a>}
 </div>;
}
// A thin in-site alert on every admin section while something is waiting.
export async function AttentionBar(){
 const waiting=await attentionTotal();
 if(!waiting)return null;
 return <p role="status" className="s3a-callout"><strong>{waiting}</strong> item{waiting===1?"":"s"} need your attention. <a className="textlink" href="/admin/notifications">Open notifications</a></p>;
}
