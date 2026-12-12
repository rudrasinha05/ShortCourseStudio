import "@/app/swarm4-ops.css";
import {priceText} from "@/lib/admin-controls";
import {adminTarget,adminUrl} from "@/lib/admin-navigation";
import {db} from "@/lib/enrollment";

type DisputeDetail={
 id:string;
 application_id:string;
 payment_id:string|null;
 gateway_dispute_id:string|null;
 status:string;
 access_paused:number;
 linked_refund_id:string|null;
 notes:string;
 opened_at:string;
 updated_at:string;
 student_name:string|null;
 slug:string|null;
 batch:string|null;
 amount:number|null;
 app_created_at:string|null;
 privacy_version:string|null;
 attendance:string|null;
 certificate_id:string|null;
};

const statusChip:Record<string,{label:string;cls:string}>={
 open:{label:"Open · reply needed",cls:"s4-chip s4-chip-warn"},
 evidence_submitted:{label:"Evidence sent to bank",cls:"s4-chip"},
 won:{label:"Won",cls:"s4-chip"},
 lost:{label:"Lost",cls:"s4-chip s4-chip-danger"},
};

const countAttendance=(raw:string|null)=>{
 if(!raw)return 0;
 try{const arr=JSON.parse(raw);return Array.isArray(arr)?arr.length:0;}catch{return 0;}
};

export async function AdminChargebacksView({returnTo="/admin/payments/chargebacks",financeMessage}:{returnTo?:string;financeMessage?:string}){
 const rows=(await db().prepare(`SELECT d.id,d.application_id,d.payment_id,d.gateway_dispute_id,d.status,d.access_paused,d.linked_refund_id,d.notes,d.opened_at,d.updated_at,
  a.name AS student_name,a.slug,a.batch,a.amount,a.created_at AS app_created_at,a.privacy_version,
  l.attendance,l.certificate_id
  FROM payment_disputes d
  LEFT JOIN applications a ON a.id=d.application_id
  LEFT JOIN learning_records l ON l.application_id=d.application_id
  ORDER BY CASE d.status WHEN 'open' THEN 0 WHEN 'evidence_submitted' THEN 1 ELSE 2 END, d.opened_at DESC
  LIMIT 50`).all<DisputeDetail>()).results;
 const alert=financeMessage==="case-saved"?"Chargeback case updated.":financeMessage==="case-invalid"?"Could not update that chargeback case. Add a note and try again.":"";

 return <section className="s4-wrap" aria-labelledby="chargebacks-h">
  <header className="s4-head">
   <div>
    <h1 id="chargebacks-h">Chargeback cases</h1>
    <p className="s4-sub">Evidence pack and bank response status for disputed payments.</p>
   </div>
   <div className="s4-inline-actions">
    <a className="btn secondary" href={adminUrl("finance",{view:"finance-overview"},"finance-workspace")}>Finance overview</a>
    <a className="btn secondary" href="/admin/payments/refunds">Refunds</a>
   </div>
  </header>

  {alert&&<p role="status" className={financeMessage==="case-saved"?"success":"error"}>{alert}</p>}

  {!rows.length?<div className="panel"><p className="mutedbox" style={{margin:0}}>No chargeback cases recorded.</p></div>:
   rows.map(item=>{
    const chip=statusChip[item.status]??{label:item.status,cls:"s4-chip s4-chip-muted"};
    const daysAttended=countAttendance(item.attendance);
    return <article key={item.id} className="s4-split">
     <section className="panel formpanel">
      <div className="s4-head">
       <div>
        <h2>{item.student_name??item.application_id} · {item.gateway_dispute_id??item.id}</h2>
        <p className="s4-sub">{item.slug?`${item.slug} · ${item.batch}`:""}{item.amount!==null?` · ${priceText(item.amount)}`:""}</p>
       </div>
       <span className={chip.cls}>{chip.label}</span>
      </div>

      <h3>Evidence ready</h3>
      <div className="student-table-wrap" role="region" aria-label="Evidence checklist" tabIndex={0}>
       <table className="student-table">
        <thead><tr><th scope="col">Item</th><th scope="col">Status</th></tr></thead>
        <tbody>
         <tr><td>Payment reference {item.payment_id??"Not recorded"}</td><td>{item.payment_id?"Attached":"Missing"}</td></tr>
         <tr><td>Application <a className="textlink am-mono" href={adminTarget("applications",{application:item.application_id})}>{item.application_id}</a></td><td>{item.app_created_at?`Submitted ${item.app_created_at.slice(0,10)}`:"Recorded"}</td></tr>
         <tr><td>Attendance record</td><td>{daysAttended>0?`Present ${daysAttended} ${daysAttended===1?"day":"days"}`:"No attendance recorded"}</td></tr>
         <tr><td>Terms and refund policy consent</td><td>{item.privacy_version?`Accepted (${item.privacy_version})`:"Recorded at application"}</td></tr>
         {item.linked_refund_id&&<tr><td>Linked refund {item.linked_refund_id}</td><td>Attached</td></tr>}
        </tbody>
       </table>
      </div>

      {item.notes&&<p className="s4-sub"><strong>Case notes:</strong> {item.notes}</p>}

      {(item.status==="open"||item.status==="evidence_submitted")&&<form className="formpanel" method="post" action="/admin/payments/lifecycle?op=dispute-note">
       <input type="hidden" name="dispute" value={item.id}/>
       <input type="hidden" name="returnTo" value={returnTo}/>
       <label>Case note for bank / audit log
        <input name="note" maxLength={500} placeholder="Evidence bundle details or bank reference"/>
       </label>
       <label className="check"><input type="checkbox" name="status" value="evidence_submitted" defaultChecked={item.status==="evidence_submitted"}/> Evidence sent to the bank</label>
       <div className="s4-inline-actions">
        <button className="btn primary" type="submit">Submit response / save note</button>
       </div>
      </form>}
     </section>

     <aside className="panel formpanel">
      <h3>Right now</h3>
      <ul className="s4-check-list">
       <li>{item.access_paused?"✓ Access to new classes paused":"• New class access not paused"}</li>
       <li>✓ Past recordings and certificate untouched{item.certificate_id?` (${item.certificate_id})`:""}</li>
       <li>✓ Marked {item.status.replace("_"," ")} in ledger</li>
      </ul>
      <p className="s4-sub">If we win, access returns automatically. If a refund was already made, the bank is told the same.</p>
     </aside>
    </article>;
   })}
 </section>;
}
