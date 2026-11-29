// Some browser previews suppress Origin even for top-level form POSTs.
// In that case require browser-controlled metadata from a same-origin click.
export function approvedFormOrigin(req:Request){
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site");
 if(site==="cross-site"||site==="same-site")return false;
 if(origin===new URL(req.url).origin)return true;
 if(site!=="same-origin")return false;
 if(origin===null)return true;
 return origin==="null"&&req.headers.get("sec-fetch-mode")==="navigate"
  &&req.headers.get("sec-fetch-dest")==="document"&&req.headers.get("sec-fetch-user")==="?1";
}
