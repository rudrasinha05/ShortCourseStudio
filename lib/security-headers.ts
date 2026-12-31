// Browser security headers added to every response by the worker (audit area S).
// Existing headers set by a route are never replaced. Nothing here changes caching or cookies.
// Deliberately NOT set: a script/style Content-Security-Policy and form-action. The site embeds Razorpay
// checkout, Google sign-in and inline theme scripts, and Chrome applies form-action to redirects, which
// would break Google sign-in. A full CSP needs a nonce rollout and is listed as follow-up in docs/audit/security.md.
const isAt=(path:string,root:string)=>path===root||path.startsWith(root+"/");

/** Staff and admin screens must never be framed by another site (clickjacking on admin buttons). */
export const isFrameProtectedPath=(path:string)=>isAt(path,"/admin")||isAt(path,"/staff")||isAt(path,"/forms/admin")||isAt(path,"/api/admin");

export function securityHeaders(path:string,existing:Pick<Headers,"has">):Record<string,string>{
 const out:Record<string,string>={};
 const add=(name:string,value:string)=>{if(!existing.has(name))out[name]=value;};
 add("X-Content-Type-Options","nosniff");
 add("Strict-Transport-Security","max-age=31536000");
 add("Referrer-Policy","strict-origin-when-cross-origin");
 add("Permissions-Policy","geolocation=(), usb=(), serial=(), bluetooth=()");
 const frame=isFrameProtectedPath(path);
 if(frame)add("X-Frame-Options","SAMEORIGIN");
 // `base-uri` and `object-src` cannot break any page of this site (no <base>, <object> or <embed> is used).
 add("Content-Security-Policy",frame?"base-uri 'self'; object-src 'none'; frame-ancestors 'self'":"base-uri 'self'; object-src 'none'");
 return out;
}

export function withSecurityHeaders(path:string,response:Response):Response{
 const extra=securityHeaders(path,response.headers);
 if(!Object.keys(extra).length)return response;
 const headers=new Headers(response.headers);
 for(const [k,v] of Object.entries(extra))headers.set(k,v);
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
