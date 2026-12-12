import {db} from "@/lib/enrollment";
import {flagEnabled,readFlags} from "@/lib/feature-flags";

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
 return <p><a className="btn secondary" href="/admin/conduct-reports">Conduct reports from faculty</a></p>;
}
