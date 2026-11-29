import {cfg} from "./enrollment";

type Portal="ADMIN"|"FACULTY";
type Settings=Partial<Record<string,string>>;

// The one callback address registered with the existing Google OAuth client (the student one).
export const sharedGoogleCallbackPath="/student/auth/google/callback";

// One Google OAuth client can serve every portal. Faculty and admin use their own client when both of its
// values are set; otherwise they use the student client, and then Google must return to the callback that
// client already has registered. The student callback hands the sign-in on to the right portal.
// The id and secret always come from the same pair, and stray whitespace from pasting is ignored.
export function googleClient(portal:Portal){
 const env=cfg as Settings;
 const pair=(prefix:string)=>({id:env[prefix+"_GOOGLE_CLIENT_ID"]?.trim(),secret:env[prefix+"_GOOGLE_CLIENT_SECRET"]?.trim()});
 const own=pair(portal);
 return own.id&&own.secret?{...own,shared:false}:{...pair("STUDENT"),shared:true};
}
export const googleCallbackUrl=(client:{shared:boolean},ownPath:string,origin:string)=>new URL(client.shared?sharedGoogleCallbackPath:ownPath,origin).href;
