import {z} from "zod";
import {ownerEmail} from "./admin-login";
import {cfg,db,digest,newToken} from "./enrollment";
import {flagEnabled} from "./feature-flags";
import {passwordHash} from "./passwords";
import {passwordProblem} from "./profile-rules";
import {ownerAdminSessionAccounts} from "./portal-session";
import {checkRateLimit} from "./rate-limit";

export const RESET_TOKEN_TTL_MS=30*60*1000;
export const PASSWORD_MIN_LENGTH=12;
export const ADMIN_PASSWORD_MIN_LENGTH=14;
export const PASSWORD_MAX_LENGTH=128;

export type ResetRole="student"|"faculty"|"admin";
export type ForgotRole=ResetRole|"staff";

export function minPasswordLengthForRole(role:ResetRole):number{
 return role==="admin"?ADMIN_PASSWORD_MIN_LENGTH:PASSWORD_MIN_LENGTH;
}

type HeaderReader=Pick<Headers,"get">;
const tokenPattern=/^[a-f0-9]{64}$/;
const emailSchema=z.string().trim().max(254).email().toLowerCase();
const settings=cfg as unknown as Record<string,string|undefined>;

export function parseForgotRole(value:unknown):ForgotRole{
 return value==="faculty"||value==="staff"||value==="admin"?value:"student";
}

export function storageRoleFor(role:ForgotRole):ResetRole{
 return role==="staff"?"faculty":role;
}

export function loginPathForRole(role:ForgotRole):string{
 if(role==="admin")return "/admin/login";
 if(role==="faculty")return "/faculty/login";
 if(role==="staff")return "/login?return_to=%2Fstaff";
 return "/login?return_to=%2Fstudent";
}

export function roleDisplayName(role:ForgotRole):string{
 if(role==="admin")return "Admin";
 if(role==="faculty")return "Instructor";
 if(role==="staff")return "Staff";
 return "Student";
}

export function resetEmailConfig(){
 const apiKey=settings.RESEND_API_KEY?.trim()??"";
 const from=settings.OTP_EMAIL_FROM?.trim()??"";
 return {apiKey,from,configured:Boolean(apiKey&&from)};
}

export async function forgotPasswordAvailable(d:D1Database|null|undefined=cfg.DB):Promise<boolean>{
 if(!resetEmailConfig().configured)return false;
 return flagEnabled(d,"forgot_password");
}

type AccountLookup=
 | {kind:"password";storageRole:ResetRole;accountId:string;email:string}
 | {kind:"oauth";provider:"google"|"github";email:string}
 | {kind:"none"};

const hasPasswordHash=(value:string|null|undefined)=>typeof value==="string"&&value.startsWith("pbkdf2-sha256:");

async function lookupResetAccount(d:D1Database,role:ForgotRole,email:string):Promise<AccountLookup>{
 if(role==="admin"){
  const owner=ownerEmail();
  if(owner&&email===owner){
   const row=await d.prepare("SELECT password,google_subject FROM owner_admin_credentials WHERE email=?").bind(owner).first<{password:string|null;google_subject:string|null}>();
   if(hasPasswordHash(row?.password))return {kind:"password",storageRole:"admin",accountId:owner,email:owner};
   if(row?.google_subject)return {kind:"oauth",provider:"google",email:owner};
   return {kind:"none"};
  }
  const delegated=await d.prepare("SELECT id FROM delegated_admins WHERE lower(email)=?").bind(email).first<{id:string}>();
  if(delegated)return {kind:"oauth",provider:"google",email};
  return {kind:"none"};
 }
 if(role==="faculty"||role==="staff"){
  const row=await d.prepare("SELECT id,password,provider FROM faculty_accounts WHERE lower(email)=?").bind(email).first<{id:string;password:string|null;provider:string|null}>();
  if(!row)return {kind:"none"};
  if(hasPasswordHash(row.password))return {kind:"password",storageRole:"faculty",accountId:row.id,email};
  if(row.provider==="google"||row.provider==="github")return {kind:"oauth",provider:row.provider,email};
  return {kind:"none"};
 }
 const rows=(await d.prepare("SELECT id,password FROM student_accounts WHERE lower(email)=? LIMIT 10").bind(email).all<{id:string;password:string}>()).results;
 const passwordRows=rows.filter(r=>hasPasswordHash(r.password));
 if(passwordRows.length===1)return {kind:"password",storageRole:"student",accountId:passwordRows[0].id,email};
 if(passwordRows.length===0&&rows.some(r=>r.password==="google-only"))return {kind:"oauth",provider:"google",email};
 return {kind:"none"};
}

async function sendEmail(to:string,subject:string,text:string):Promise<boolean>{
 const {apiKey,from,configured}=resetEmailConfig();
 if(!configured)return false;
 try{
  const response=await fetch("https://api.resend.com/emails",{
   method:"POST",
   redirect:"manual",
   signal:AbortSignal.timeout(8000),
   headers:{authorization:"Bearer "+apiKey,"content-type":"application/json"},
   body:JSON.stringify({from,to:[to],subject,text}),
  });
  return response.ok;
 }catch{
  return false;
 }
}

export type RequestResetResult="sent"|"invalid"|"rate"|"unavailable";

export async function requestPasswordReset(
 headers:HeaderReader,
 origin:string,
 rawRole:unknown,
 rawEmail:string,
 now=Date.now(),
):Promise<RequestResetResult>{
 const d=db();
 if(!await forgotPasswordAvailable(d))return "unavailable";
 const role=parseForgotRole(rawRole);
 const parsed=emailSchema.safeParse(rawEmail);
 const storageRole=storageRoleFor(role);
 if(!await checkRateLimit(headers,{action:"password-reset-request",subject:parsed.success?storageRole+":"+parsed.data:"",limit:5,ipLimit:15,unknownIpLimit:60,windowMs:900_000,now})){
  return "rate";
 }
 if(!parsed.success)return "invalid";
 const email=parsed.data;
 const account=await lookupResetAccount(d,role,email);
 if(account.kind==="none")return "sent";
 if(account.kind==="oauth"){
  const providerName=account.provider==="github"?"GitHub":"Google";
  const signInUrl=new URL(loginPathForRole(role),origin).href;
  await sendEmail(
   account.email,
   "Your Short Course Studio sign-in method",
   `Your Short Course Studio account signs in with ${providerName} and does not have a password to reset. Return to ${signInUrl} and choose Sign in with ${providerName}. If you did not request this message, you can safely ignore it.`,
  );
  return "sent";
 }
 const rawToken=newToken();
 const tokenHash=await digest(rawToken);
 const expiresAt=now+RESET_TOKEN_TTL_MS;
 await d.batch([
  d.prepare("DELETE FROM password_reset_tokens WHERE expires_at<=?").bind(now),
  d.prepare("DELETE FROM password_reset_tokens WHERE role=? AND account_id=? AND used_at IS NULL").bind(account.storageRole,account.accountId),
  d.prepare("INSERT INTO password_reset_tokens(token_hash,role,account_id,email,expires_at,used_at,created_at) VALUES(?,?,?,?,?,NULL,?)")
   .bind(tokenHash,account.storageRole,account.accountId,account.email,expiresAt,now),
 ]);
 const resetUrl=new URL("/reset-password",origin);
 resetUrl.search=new URLSearchParams({token:rawToken}).toString();
 const delivered=await sendEmail(
  account.email,
  "Reset your Short Course Studio password",
  `You requested a password reset for your Short Course Studio account. Open this one-time link within 30 minutes to choose a new password: ${resetUrl.href}\n\nIf you did not request a password reset, you can safely ignore this email.`,
 );
 if(!delivered){
  await d.prepare("DELETE FROM password_reset_tokens WHERE token_hash=?").bind(tokenHash).run();
  return "sent";
 }
 await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)")
  .bind(account.email,"password reset requested",account.storageRole+":"+account.accountId,new Date(now).toISOString(),null,null)
  .run();
 return "sent";
}

export type TokenCheck=
 | {valid:true;role:ResetRole}
 | {valid:false;reason:"invalid"|"expired"|"used"};

export async function inspectResetToken(rawToken:string,now=Date.now()):Promise<TokenCheck>{
 if(!tokenPattern.test(rawToken))return {valid:false,reason:"invalid"};
 const row=await db()
  .prepare("SELECT role,expires_at,used_at FROM password_reset_tokens WHERE token_hash=?")
  .bind(await digest(rawToken))
  .first<{role:string;expires_at:number;used_at:number|null}>();
 if(!row)return {valid:false,reason:"invalid"};
 if(row.used_at!==null)return {valid:false,reason:"used"};
 if(row.expires_at<=now)return {valid:false,reason:"expired"};
 const role:ResetRole=row.role==="admin"||row.role==="faculty"?row.role:"student";
 return {valid:true,role};
}

export type ConfirmResetResult=
 | {ok:true;role:ResetRole}
 | {ok:false;reason:"unavailable"|"rate"|"invalid-token"|"password-short"|"password-weak"|"mismatch"};

export async function confirmPasswordReset(
 headers:HeaderReader,
 rawToken:string,
 password:string,
 confirm:string,
 now=Date.now(),
):Promise<ConfirmResetResult>{
 const d=db();
 if(!await forgotPasswordAvailable(d))return {ok:false,reason:"unavailable"};
 const tokenValidFormat=tokenPattern.test(rawToken);
 const tokenHash=tokenValidFormat?await digest(rawToken):"";
 if(!await checkRateLimit(headers,{action:"password-reset-confirm",subject:tokenHash||"invalid",limit:8,ipLimit:15,unknownIpLimit:60,windowMs:900_000,now})){
  return {ok:false,reason:"rate"};
 }
 if(!tokenValidFormat)return {ok:false,reason:"invalid-token"};
 const live=await d.prepare("SELECT role FROM password_reset_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at>?").bind(tokenHash,now).first<{role:string}>();
 if(!live)return {ok:false,reason:"invalid-token"};
 const liveRole:ResetRole=live.role==="admin"||live.role==="faculty"?live.role:"student";
 const minLength=minPasswordLengthForRole(liveRole);
 if(typeof password!=="string"||password.length<minLength||password.length>PASSWORD_MAX_LENGTH){
  return {ok:false,reason:"password-short"};
 }
 if(liveRole==="student"&&passwordProblem(password))return {ok:false,reason:"password-weak"};
 if(password!==confirm)return {ok:false,reason:"mismatch"};
 const encoded=await passwordHash(password);
 const claimed=await d.prepare("UPDATE password_reset_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL AND expires_at>? RETURNING role,account_id,email")
  .bind(now,tokenHash,now)
  .first<{role:ResetRole;account_id:string;email:string}>();
 if(!claimed)return {ok:false,reason:"invalid-token"};

 const statements:D1PreparedStatement[]=[];
 if(claimed.role==="student"){
  statements.push(
   d.prepare("UPDATE student_accounts SET password=? WHERE id=? AND password LIKE 'pbkdf2-sha256:%'").bind(encoded,claimed.account_id),
   d.prepare("DELETE FROM portal_sessions WHERE role='student' AND account=?").bind("student-account:"+claimed.account_id),
  );
 }else if(claimed.role==="faculty"){
  statements.push(
   d.prepare("UPDATE faculty_accounts SET password=? WHERE id=? AND password IS NOT NULL AND password LIKE 'pbkdf2-sha256:%'").bind(encoded,claimed.account_id),
   d.prepare("DELETE FROM faculty_auth_sessions WHERE account_id=?").bind(claimed.account_id),
   d.prepare("DELETE FROM portal_sessions WHERE role='staff' AND account=?").bind("staff-account:"+claimed.account_id),
  );
 }else{
  const [ownerPwAccount,ownerGoogleAccount]=await ownerAdminSessionAccounts(claimed.account_id);
  statements.push(
   d.prepare("UPDATE owner_admin_credentials SET password=?,updated_at=? WHERE email=? AND password IS NOT NULL AND password LIKE 'pbkdf2-sha256:%'").bind(encoded,now,claimed.account_id),
   d.prepare("DELETE FROM portal_sessions WHERE role='admin' AND account IN (?,?)").bind(ownerPwAccount,ownerGoogleAccount),
  );
 }
 statements.push(
  d.prepare("DELETE FROM password_reset_tokens WHERE role=? AND account_id=? AND used_at IS NULL").bind(claimed.role,claimed.account_id),
 );
 const results=await d.batch(statements);
 if(!results[0]?.meta?.changes)return {ok:false,reason:"invalid-token"};
 await d.prepare("INSERT INTO admin_audit(actor,action,target,created_at,previous,next) VALUES(?,?,?,?,?,?)")
  .bind(claimed.email,"password reset completed",claimed.role+":"+claimed.account_id,new Date(now).toISOString(),null,"sessions_revoked")
  .run();
 return {ok:true,role:claimed.role};
}
