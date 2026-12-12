import {db} from "@/lib/enrollment";
import {flagEnabled} from "@/lib/feature-flags";

// Links to the G5 pages. Both return null while their flag is OFF, so the screens stay unchanged.
export async function ReportsLink(){
 if(!await flagEnabled(db(),"reports_insights"))return null;
 return <p><a className="btn" href="/admin/reports">Reports and insights</a></p>;
}
export async function PayoutStatementLink(){
 if(!await flagEnabled(db(),"payout_tds_statements"))return null;
 return <p><a className="btn" href="/faculty/payout-statement">View payout statements</a></p>;
}
export async function DuplicatesLink(){
 if(!await flagEnabled(db(),"duplicate_review"))return null;
 return <p><a className="btn" href="/admin/students/duplicates">Review duplicate students</a></p>;
}
