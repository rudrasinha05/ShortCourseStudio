// Pure rules for course engagement terms and expert earnings. No database, so every rule is unit tested.
// These are EXPERT ENGAGEMENT terms for one course. They are not LLP partner profit sharing and share no names or tables with it.
// Money is always integer paise. Percent terms are stored as BASIS POINTS (1 bp = 0.01 %, so 40 % = 4000).

export const termsMethods=["fixed_per_student","percent_per_student"] as const;
export type TermsMethod=typeof termsMethods[number];
export const termsMethodLabels:Record<TermsMethod,string>={fixed_per_student:"Fixed amount per eligible paid student",percent_per_student:"Percent of fee per eligible paid student"};
export const TERMS_BASIS="eligible_paid";
export const MAX_FIXED_PAISE=100_000_000_00; // 10 crore rupees per student is far beyond any real fee
export const MAX_BPS=10000;

export type TermsInput={method:string;amount:number;refundTreatment:string;payoutTerms:string;validFrom:string};
export type Terms={method:TermsMethod;amount:number};

export const isMethod=(m:string):m is TermsMethod=>(termsMethods as readonly string[]).includes(m);
const dateOk=(s:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(s)&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
const ctrl=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

/** Returns an error message, or null when the terms are well formed. Refund treatment is free text chosen by the admin; no wording is ever supplied here. */
export function termsError(t:TermsInput):string|null{
 if(!isMethod(t.method))return "Choose a method: fixed per student or percent per student.";
 if(!Number.isSafeInteger(t.amount)||t.amount<=0)return "Enter the amount as a whole number greater than zero.";
 if(t.method==="percent_per_student"&&t.amount>MAX_BPS)return "A percent cannot be more than 100 % (10000 basis points).";
 if(t.method==="fixed_per_student"&&t.amount>MAX_FIXED_PAISE)return "That fixed amount is too large.";
 const refund=t.refundTreatment.trim(),payout=t.payoutTerms.trim();
 if(refund.length<3||refund.length>600||ctrl.test(refund))return "Write how refunds are treated for this engagement (3 to 600 characters).";
 if(payout.length>600||ctrl.test(payout))return "Payout terms can be at most 600 characters.";
 if(t.validFrom&&!dateOk(t.validFrom))return "Use a valid start date (YYYY-MM-DD) or leave it empty.";
 return null;
}

export type Money={eligiblePaid:number;grossPaise:number};
/** Expert earnings before adjustments. Percent uses one half-up rounding on the whole gross (not per student). */
export function calcEarnings(terms:Terms,m:Money):number{
 if(!Number.isSafeInteger(m.eligiblePaid)||m.eligiblePaid<0||!Number.isSafeInteger(m.grossPaise)||m.grossPaise<0)return 0;
 if(terms.method==="fixed_per_student"){
  const v=BigInt(m.eligiblePaid)*BigInt(terms.amount);
  return v>BigInt(Number.MAX_SAFE_INTEGER)?Number.MAX_SAFE_INTEGER:Number(v);
 }
 return Number((BigInt(m.grossPaise)*BigInt(terms.amount)+BigInt(5000))/BigInt(10000));
}

export const adjustmentKinds=["bonus","reimbursement","deduction","recovery"] as const;
export type AdjustmentKind=typeof adjustmentKinds[number];
export const adjustmentSign=(k:string):1|-1|0=>k==="bonus"||k==="reimbursement"?1:k==="deduction"||k==="recovery"?-1:0;
/** Net of approved adjustments only. Callers pass only adjustments that were approved. */
export const adjustmentTotal=(rows:{kind:string;amount:number}[])=>rows.reduce((s,r)=>s+adjustmentSign(r.kind)*(Number.isSafeInteger(r.amount)&&r.amount>0?r.amount:0),0);

export type Statement={eligiblePaid:number;grossPaise:number;earningsPaise:number;adjustmentsPaise:number;payablePaise:number;paidPaise:number;committedPaise:number;outstandingPaise:number};
/** payable = earnings + approved adjustments (never below zero). outstanding = payable - paid (never below zero).
 * committed = payouts requested, approved or paid, so a new payout can never push the total above payable. */
export function statement(terms:Terms|null,m:Money,adjustments:{kind:string;amount:number}[],payouts:{status:string;amount:number}[]):Statement{
 const earningsPaise=terms?calcEarnings(terms,m):0;
 const adjustmentsPaise=terms?adjustmentTotal(adjustments):0;
 const payablePaise=Math.max(0,earningsPaise+adjustmentsPaise);
 const paidPaise=payouts.filter(p=>p.status==="paid").reduce((s,p)=>s+p.amount,0);
 const committedPaise=payouts.filter(p=>p.status==="pending"||p.status==="approved"||p.status==="paid").reduce((s,p)=>s+p.amount,0);
 return {eligiblePaid:m.eligiblePaid,grossPaise:m.grossPaise,earningsPaise,adjustmentsPaise,payablePaise,paidPaise,committedPaise,outstandingPaise:Math.max(0,payablePaise-paidPaise)};
}
