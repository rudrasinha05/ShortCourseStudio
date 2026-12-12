import "@/app/s3-faculty-staff.css";
import {PortalNotice} from "@/app/portal-ui";
import {bankStorageReady,payoutBankSummary} from "@/lib/faculty-payout-bank";

const notices:Record<string,string>={
 saved:"Payout bank details saved.",
 removed:"Payout bank details removed.",
 invalid:"Check the account holder name, bank name, IFSC and account number.",
 mismatch:"The account numbers do not match. Re-enter both numbers.",
 unavailable:"Bank details could not be saved right now. Try again or contact the organiser.",
};

export async function FacultyPayoutBank({id,status}:{id:string;status?:string}){
 const ready=bankStorageReady();
 let summary:Awaited<ReturnType<typeof payoutBankSummary>>=null,unreadable=false;
 if(ready){
  try{summary=await payoutBankSummary(id);}catch{unreadable=true;}
 }
 const message=status&&Object.hasOwn(notices,status)?notices[status]:undefined;
 const success=status==="saved"||status==="removed";
 return <section className="panel formpanel payout-bank-panel k-fs-bank-panel" id="payout-bank" aria-labelledby="payout-bank-title">
  <div className="k-fs-bank-head">
   <h3 id="payout-bank-title">Payout bank details</h3>
   <span className={"k-fs-chip "+(summary?"":unreadable?"warn":"neutral")}>{!ready?"Unavailable":unreadable?"Needs replacement":summary?"Encrypted on file":"Not added"}</span>
  </div>
  <p>Use a bank account in your name for manual faculty payouts. Details are encrypted and only the Admin Owner can open the full record. Saving details does not move money.</p>
  <PortalNotice message={message} ok={success}/>
  <div className="k-fs-bank-layout">
   <div className="k-fs-bank-main">
    {!ready?<p className="mutedbox">Bank details are temporarily unavailable. Contact the course organiser if a payout is due.</p>:<>
     {unreadable?<p className="mutedbox">Saved details could not be displayed. You can replace them with your current bank details.</p>:
      summary?<p className="payout-bank-summary"><strong>Account ending in {summary.lastFour}</strong> · Updated <time dateTime={summary.updatedAt}>{summary.updatedAt.slice(0,10)}</time></p>:
      <p className="mutedbox">No payout bank details saved yet.</p>}
     <details className="portal-details" open={message&&!success?true:undefined}>
      <summary>{summary||unreadable?"Update bank details":"Add bank details"}</summary>
      <form className="formpanel" method="post" action="/faculty/payout-bank" target="_top" autoComplete="off">
       <input type="hidden" name="intent" value="save"/>
       <div className="portal-fields">
        <label>Account holder name<input name="holder" required minLength={2} maxLength={100}/></label>
        <label>Bank name<input name="bank" required minLength={2} maxLength={100}/></label>
        <label>Account number<input name="account" inputMode="numeric" pattern="[0-9]{6,24}" maxLength={24} required spellCheck={false}/></label>
        <label>Confirm account number<input name="confirm" inputMode="numeric" pattern="[0-9]{6,24}" maxLength={24} required spellCheck={false}/></label>
        <label>IFSC code<input name="ifsc" autoCapitalize="characters" pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}" maxLength={11} required spellCheck={false}/></label>
       </div>
       <button className="btn primary">{summary||unreadable?"Replace bank details":"Save bank details"}</button>
      </form>
     </details>
     {(summary||unreadable)&&<details className="portal-details">
      <summary>Remove bank details</summary>
      <form className="formpanel" method="post" action="/faculty/payout-bank" target="_top">
       <p>Removes the saved bank account from your payout profile. Income records are unchanged.</p>
       <button className="btn secondary" name="intent" value="remove">Remove saved details</button>
      </form>
     </details>}
    </>}
   </div>
   <aside className="k-fs-bank-aside" aria-label="Bank privacy and security">
    <div className="k-fs-mint-callout">
     <strong>Encrypted at rest</strong>
     Only the last 4 digits of your account number are shown in this portal. Full bank details are restricted to the Admin Owner with an audited access log.
    </div>
    <div className="k-fs-bank-note-card">
     Income totals and recorded batch payouts stay separate from your saved bank account; updating or removing details never alters past payout records.
    </div>
   </aside>
  </div>
 </section>;
}
