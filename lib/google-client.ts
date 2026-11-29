import {cfg} from "./enrollment";

type Portal="ADMIN"|"FACULTY";
type Settings=Partial<Record<string,string>>;

// One Google OAuth client can serve every portal (each portal registers its own redirect URI), so the
// faculty and admin sign-ins fall back to the student sign-in client until they get dedicated ones.
// The id and secret always come from the same pair, and stray whitespace from pasting is ignored.
export function googleClient(portal:Portal){
 const env=cfg as Settings;
 const pair=(prefix:string)=>({id:env[prefix+"_GOOGLE_CLIENT_ID"]?.trim(),secret:env[prefix+"_GOOGLE_CLIENT_SECRET"]?.trim()});
 const own=pair(portal);
 return own.id&&own.secret?own:pair("STUDENT");
}
