// Swarm 2 feature flags. Stored as JSON in admin_settings (key `swarm2_feature_flags`).
// Every flag defaults to OFF: with no saved row, or an unreadable row, the site behaves exactly as before.
// This module takes the D1 binding as an argument so it never creates an import cycle with lib/enrollment.

export const FEATURE_FLAGS_KEY="swarm2_feature_flags";
export const FLAG_NAMES=[
 "seat_hold","late_payment","refund_flow","chargeback_dispute",
 "waitlist_notify","batch_postpone_cancel","bulk_messages",
 "marks_dispute","question_void_rescore","makeup_extension","proctoring_review","student_feedback","certificate_lifecycle","device_check",
 "support_threads","student_data_requests",
 "student_withdraw","offline_payment","payment_live_status",
 "reports_insights","payout_tds_statements",
 "forgot_password","transactional_emails","mail_center",
  "faculty_invites","faculty_agreement",
 "staff_handover",
 // Swarm 4 D1 platform additions (all default OFF).
 "cookie_notice","help_search","calendar_ics","duplicate_review",
 // Scenario work: student tests (all default OFF).
 "test_next_steps","negative_marking",
 // Scenario scope B (faculty and staff), all default OFF.
 "conduct_reports","backup_class_link","test_preview","office_hours","final_result_link","support_templates","staff_today",
 // Scenarios C (admin/owner) additions, default OFF.
 "admin_oversight","conduct_cases",
] as const;
export type FlagName=typeof FLAG_NAMES[number];
export type FeatureFlags=Record<FlagName,boolean>&{seat_hold_minutes:number};

export const FLAG_LABELS:Record<FlagName,string>={
 seat_hold:"Seat hold at payment",late_payment:"Late payment queue",refund_flow:"Refund approval flow",chargeback_dispute:"Chargeback cases",
 waitlist_notify:"Waitlist notify",batch_postpone_cancel:"Batch postpone or cancel",bulk_messages:"Bulk messages",
 marks_dispute:"Marks disputes",question_void_rescore:"Question void and re-score",makeup_extension:"Make-up and extensions",proctoring_review:"Proctoring flag review",
 student_feedback:"Student feedback",certificate_lifecycle:"Certificate lifecycle",device_check:"Device check",
 support_threads:"Support threads",student_data_requests:"Student data requests",
 student_withdraw:"Student withdraw and refund request",offline_payment:"Offline payment slip upload",payment_live_status:"Live payment status refresh",
 reports_insights:"Reports and insights",payout_tds_statements:"Payout TDS statements",
 forgot_password:"Forgot password",transactional_emails:"Status emails (receipt, application, certificate)",mail_center:"Staff mail centre (templates, send to students)",
 faculty_invites:"Instructor batch invites",faculty_agreement:"Instructor agreement e-sign",
 staff_handover:"Staff shift handover",
 // Swarm 4 D1 platform additions.
 cookie_notice:"Essential cookie notice",help_search:"Help centre search",calendar_ics:"Calendar (.ics) download links",duplicate_review:"Duplicate student review (request merge)",
 test_next_steps:"Test attempt rules and next steps",negative_marking:"Negative marking in day tests",
 conduct_reports:"Instructor conflict and conduct reports",backup_class_link:"Backup class link",test_preview:"Instructor test preview and dry run",office_hours:"Instructor office hours",final_result_link:"External final assessment result entry",support_templates:"Support reply templates",staff_today:"Staff today dashboard",
 admin_oversight:"Admin oversight checks (read-only)",conduct_cases:"Confidential conduct cases",
};

export const DEFAULT_SEAT_HOLD_MINUTES=12;
export const MIN_SEAT_HOLD_MINUTES=1;
export const MAX_SEAT_HOLD_MINUTES=120;

export const isFlagName=(value:unknown):value is FlagName=>typeof value==="string"&&(FLAG_NAMES as readonly string[]).includes(value);

export function defaultFlags():FeatureFlags{
 const flags=Object.fromEntries(FLAG_NAMES.map(name=>[name,false])) as Record<FlagName,boolean>;
 return {...flags,seat_hold_minutes:DEFAULT_SEAT_HOLD_MINUTES};
}

const clampMinutes=(value:unknown)=>{
 const n=typeof value==="number"?value:typeof value==="string"&&value.trim()?Number(value):NaN;
 return Number.isInteger(n)&&n>=MIN_SEAT_HOLD_MINUTES&&n<=MAX_SEAT_HOLD_MINUTES?n:DEFAULT_SEAT_HOLD_MINUTES;
};

// Only an explicit boolean `true` turns a flag on. Anything else (missing, string, number) stays OFF.
export function parseFlags(raw:string|null|undefined):FeatureFlags{
 const flags=defaultFlags();
 if(!raw)return flags;
 let data:unknown;
 try{data=JSON.parse(raw);}catch{return flags;}
 if(!data||typeof data!=="object"||Array.isArray(data))return flags;
 const source=data as Record<string,unknown>;
 for(const name of FLAG_NAMES)flags[name]=source[name]===true;
 flags.seat_hold_minutes=clampMinutes(source.seat_hold_minutes);
 return flags;
}

type Db=D1Database|null|undefined;

export async function readFlags(d:Db):Promise<FeatureFlags>{
 if(!d)return defaultFlags();
 try{
  const value=await d.prepare("SELECT value FROM admin_settings WHERE key=?").bind(FEATURE_FLAGS_KEY).first<string>("value");
  return parseFlags(value);
 }catch{return defaultFlags();}
}

export async function flagEnabled(d:Db,name:FlagName):Promise<boolean>{
 return (await readFlags(d))[name]===true;
}

export async function seatHoldMinutes(d:Db):Promise<number>{
 return (await readFlags(d)).seat_hold_minutes;
}

export type FlagUpdate=Partial<Record<FlagName,boolean>>&{seat_hold_minutes?:number};

// Saves the flags and writes one admin_audit row per changed value, in a single batch.
// Callers must check administrator access first; this function does not authorize.
export async function saveFlags(d:D1Database,actor:string,update:FlagUpdate):Promise<{flags:FeatureFlags;changed:string[]}>{
 const previous=await readFlags(d);
 const next:FeatureFlags={...previous};
 for(const name of FLAG_NAMES)if(typeof update[name]==="boolean")next[name]=update[name] as boolean;
 if(update.seat_hold_minutes!==undefined)next.seat_hold_minutes=clampMinutes(update.seat_hold_minutes);
 const changed=[...FLAG_NAMES.filter(name=>previous[name]!==next[name]),...(previous.seat_hold_minutes!==next.seat_hold_minutes?["seat_hold_minutes"]:[])];
 if(!changed.length)return {flags:next,changed};
 const now=new Date().toISOString(),value=JSON.stringify(next);
 const statements=[
  d.prepare("INSERT INTO admin_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(FEATURE_FLAGS_KEY,value,now),
  ...changed.map(name=>{
   const before=name==="seat_hold_minutes"?String(previous.seat_hold_minutes):previous[name as FlagName]?"on":"off";
   const after=name==="seat_hold_minutes"?String(next.seat_hold_minutes):next[name as FlagName]?"on":"off";
   return d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)").bind(actor,"feature flag "+name+" "+after,"feature-flags",now,before,after);
  }),
 ];
 await d.batch(statements);
 return {flags:next,changed};
}

// Reads a submitted admin form: every listed flag is a checkbox ("on" when checked).
export function flagUpdateFromForm(form:URLSearchParams):FlagUpdate{
 const update:FlagUpdate={};
 for(const name of FLAG_NAMES)update[name]=form.get(name)==="on"||form.get(name)==="true"||form.get(name)==="1";
 const minutes=form.get("seat_hold_minutes");
 if(minutes!==null&&minutes.trim())update.seat_hold_minutes=Number(minutes);
 return update;
}
