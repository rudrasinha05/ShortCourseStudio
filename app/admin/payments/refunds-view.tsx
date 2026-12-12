import "@/app/swarm4-ops.css";
import {priceText} from "@/lib/admin-controls";
import {adminTarget,adminUrl} from "@/lib/admin-navigation";
import {db} from "@/lib/enrollment";

type RefundRow={
 id:string;
 application_id:string;
 payment_id:string|null;
 gateway_refund_id:string|null;
 amount:number;
 kind:string;
 status:string;
 reason:string;
 created_at:string;
 updated_at:string;
 student_name:string|null;
 paid_amount:number|null;
 slug:string|null;
 batch:string|null;
};

const stateChip:Record<string,{label:string;cls:string}>={
 requested:{label:"Needs approval",cls:"s4-chip s4-chip-warn"},
 pending:{label:"Approved · pending bank",cls:"s4-chip s4-chip-warn"},
 approved:{label:"Approved",cls:"s4-chip"},
 processed:{label:"Refunded",cls:"s4-chip"},
 failed:{label:"Failed at bank",cls:"s4-chip s4-chip-danger"},
 rejected:{label:"Rejected",cls:"s4-chip s4-chip-muted"},
};

const kindLabel:Record<string,string>={
 standard:"Course refund",
 partial:"Partial refund",
 duplicate:"Paid twice (duplicate)",
 late_payment:"Paid after seat was released",
};

export async function AdminRefundsView({returnTo="/admin/payments/refunds",financeMessage}:{returnTo?:string;financeMessage?:string}){
 const d=db();
 const monthPrefix=new Date().toISOString().slice(0,7);
 const [rowsRes,disputesRow,monthRow]=await Promise.all([
  d.prepare(`SELECT r.id,r.application_id,r.payment_id,r.gateway_refund_id,r.amount,r.kind,r.status,r.reason,r.created_at,r.updated_at,
   a.name AS student_name,a.amount AS paid_amount,a.slug,a.batch
   FROM payment_refunds r
   LEFT JOIN applications a ON a.id=r.application_id
   ORDER BY CASE r.status WHEN 'requested' THEN 0 WHEN 'failed' THEN 1 WHEN 'pending' THEN 2 ELSE 3 END, r.created_at DESC
   LIMIT 100`).all<RefundRow>(),
  d.prepare("SELECT COUNT(*) AS n FROM payment_disputes WHERE status IN ('open','evidence_submitted')").first<{n:number}>(),
  d.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM payment_refunds WHERE status='processed' AND updated_at LIKE ?").bind(monthPrefix+"%").first<{total:number}>(),
 ]);
 const rows=rowsRes.results;
 const toApprove=rows.filter(r=>r.status==="requested").length;
 const failed=rows.filter(r=>r.status==="failed").length;
 const openDisputes=disputesRow?.n??0;
 const refundedMonth=monthRow?.total??0;
 const alert=financeMessage==="case-saved"?"Refund case updated.":financeMessage==="case-invalid"?"Could not update that refund case. Check the current status and amount.":"";

 return <section className="s4-wrap" aria-labelledby="admin-refunds-h">
  <header className="s4-head">
   <div>
    <h1 id="admin-refunds-h">Refunds</h1>
    <p className="s4-sub">Only an admin can approve. Staff can request.</p>
   </div>
   <div className="s4-inline-actions">
    <a className="btn secondary" href={adminUrl("finance",{view:"finance-ledger"},"finance-workspace")}>Ledger</a>
    <a className="btn secondary" href={adminUrl("finance",{view:"finance-overview"},"finance-workspace")}>Reconciliation</a>
    <a className="btn secondary" href="/admin/payments/chargebacks">Chargebacks</a>
   </div>
  </header>

  {alert&&<p role="status" className={financeMessage==="case-saved"?"success":"error"}>{alert}</p>}

  <section className="s4-kpis" aria-label="Refund summary">
   <div className="s4-kpi"><span className="s4-kpi-label">To approve</span><strong className="s4-kpi-val">{toApprove}</strong></div>
   <div className="s4-kpi"><span className="s4-kpi-label">Failed at bank</span><strong className="s4-kpi-val">{failed}</strong><span className="s4-kpi-note">{failed>0?"Needs retry or offline settlement":"None stuck"}</span></div>
   <div className="s4-kpi"><span className="s4-kpi-label">Chargebacks open</span><strong className="s4-kpi-val">{openDisputes}</strong></div>
   <div className="s4-kpi"><span className="s4-kpi-label">Refunded this month</span><strong className="s4-kpi-val">{priceText(refundedMonth)}</strong></div>
  </section>

  <section className="panel formpanel" aria-label="Refund cases">
   {rows.length?<div className="student-table-wrap" role="region" aria-label="Refund table" tabIndex={0}>
    <table className="student-table">
     <thead><tr><th scope="col">Student</th><th scope="col">Reason</th><th scope="col">Paid</th><th scope="col">Refund</th><th scope="col">State</th><th scope="col">Action</th></tr></thead>
     <tbody>{rows.map(r=>{
      const chip=stateChip[r.status]??{label:r.status,cls:"s4-chip s4-chip-muted"};
      return <tr key={r.id}>
       <td>
        <strong>{r.student_name??r.application_id}</strong><br/>
        <a className="textlink am-mono" href={adminTarget("applications",{application:r.application_id})}>{r.application_id}</a>
        {r.payment_id&&<><br/><small className="am-mono">{r.payment_id}</small></>}
       </td>
       <td>{r.reason||kindLabel[r.kind]||r.kind}{r.slug&&<><br/><small>{r.slug} · {r.batch}</small></>}</td>
       <td>{r.paid_amount!==null?priceText(r.paid_amount):"—"}</td>
       <td><strong>{priceText(r.amount)}</strong></td>
       <td><span className={chip.cls}>{chip.label}</span></td>
       <td>
        {r.status==="requested"&&<div className="s4-inline-actions">
         <form method="post" action="/admin/payments/lifecycle?op=refund-approve"><input type="hidden" name="refund" value={r.id}/><input type="hidden" name="returnTo" value={returnTo}/><button className="btn primary" type="submit">Approve</button></form>
         <form method="post" action="/admin/payments/lifecycle?op=refund-reject"><input type="hidden" name="refund" value={r.id}/><input type="hidden" name="returnTo" value={returnTo}/><button className="btn secondary" type="submit">Reject</button></form>
        </div>}
        {r.status==="pending"&&<div className="s4-inline-actions">
         <form method="post" action="/admin/payments/lifecycle?op=refund-processed"><input type="hidden" name="refund" value={r.id}/><input type="hidden" name="returnTo" value={returnTo}/><button className="btn secondary" type="submit">Mark refunded</button></form>
         <form method="post" action="/admin/payments/lifecycle?op=refund-failed"><input type="hidden" name="refund" value={r.id}/><input type="hidden" name="returnTo" value={returnTo}/><button className="btn secondary" type="submit">Mark failed</button></form>
        </div>}
        {r.status!=="requested"&&r.status!=="pending"&&<a className="btn secondary" href={adminTarget("applications",{application:r.application_id})}>Open</a>}
       </td>
      </tr>;
     })}</tbody>
    </table>
   </div>:<p className="mutedbox">No refund requests recorded yet.</p>}
  </section>

  <div className="panel">
   <p className="s4-sub" style={{margin:0}}>A refund can never be more than what was paid. A full refund also withdraws the certificate. A duplicate refund does not.</p>
  </div>
 </section>;
}
