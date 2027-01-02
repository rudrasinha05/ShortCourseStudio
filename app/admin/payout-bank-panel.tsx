import {bankStorageReady,listPayoutBankStatus} from "@/lib/faculty-payout-bank";
import {PayoutBankReveal} from "./payout-bank-reveal";

export async function AdminPayoutBankPanel(){
 const ready=bankStorageReady(),rows=await listPayoutBankStatus();
 return <section className="portal-section" aria-labelledby="admin-payout-bank-title">
  <h2 id="admin-payout-bank-title">Payout bank details</h2>
  <p>Admin Owner only. Bank details are hidden until you open a record. Viewing a record is logged and does not send a payment.</p>
  {!ready&&<p className="mutedbox">Bank details are temporarily unavailable.</p>}
  {rows.length?<ul className="panel portal-checklist">{rows.map(f=><li key={f.id}>
   <strong>{f.name}{f.active?"":" · Inactive"}</strong>
   <span>{f.email}</span>
   <span>{f.updated_at?<>Bank details on file · Updated <time dateTime={f.updated_at}>{f.updated_at.slice(0,10)}</time></>:"Bank details not submitted"}</span>
   {f.updated_at&&ready&&<PayoutBankReveal facultyId={f.id}/>}
  </li>)}</ul>:<p className="mutedbox">No instructor profiles to show.</p>}
 </section>;
}
