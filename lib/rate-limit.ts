import {db,digest} from "./enrollment";

type HeaderReader=Pick<Headers,"get">;

export type RateLimitOptions={
 action:string;
 subject?:string;
 limit?:number;
 ipLimit?:number;
 unknownIpLimit?:number;
 windowMs?:number;
 now?:number;
};

/**
 * Fixed-window D1 rate limiter keyed by client IP and optional subject.
 * Uses the `rate:` namespace inside `faculty_auth_rate`.
 */
export async function checkRateLimit(
 h:HeaderReader|null,
 {
  action,
  subject="",
  limit=8,
  ipLimit=30,
  unknownIpLimit=120,
  windowMs=900_000,
  now=Date.now(),
 }:RateLimitOptions,
):Promise<boolean>{
 const d=db();
 const window=Math.floor(now/windowMs);
 const ip=h?.get("cf-connecting-ip")?.slice(0,64)??"unknown";
 const hit=async(scope:string)=>{
  const key=await digest("rate:"+action+":"+scope);
  const row=await d.prepare("INSERT INTO faculty_auth_rate (key,window,hits) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN window=excluded.window THEN hits+1 ELSE 1 END,window=excluded.window RETURNING hits")
   .bind(key,window)
   .first<{hits:number}>();
  return row?.hits??Number.MAX_SAFE_INTEGER;
 };
 if(crypto.getRandomValues(new Uint8Array(1))[0]===0){
  await d.prepare("DELETE FROM faculty_auth_rate WHERE window<?").bind(window-4).run();
 }
 if(h&&(await hit("ip:"+ip))>(ip==="unknown"?unknownIpLimit:ipLimit))return false;
 return !subject||(await hit("subject:"+subject))<=limit;
}
