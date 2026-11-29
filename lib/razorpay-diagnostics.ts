const providerCodes=new Set([
 "BAD_REQUEST_ERROR","AUTHENTICATION_ERROR","UNAUTHORIZED","FORBIDDEN","GATEWAY_ERROR",
 "SERVER_ERROR","INTERNAL_SERVER_ERROR","SERVICE_UNAVAILABLE","RATE_LIMIT_ERROR",
]);

// Provider messages can include merchant or applicant data. Inspect a bounded
// body and emit only fixed labels and the HTTP status, never raw messages.
export async function reportOrderRejection(response:Response){
 let providerCode="unclassified",reason="unclassified";
 const limit=8192,body=response.body?.getReader();
 try{
  let raw="",bytes=0;
  const decode=new TextDecoder();
  if(body){
   for(;;){
    const {value,done}=await body.read();
    if(done)break;
    bytes+=value.length;
    if(bytes>limit){await body.cancel();throw Error("Oversized response");}
    raw+=decode.decode(value,{stream:true});
   }
   const payload=JSON.parse(raw+decode.decode());
   const error=payload?.error;
   if(typeof error?.code==="string"&&providerCodes.has(error.code))providerCode=error.code;
   const desc=typeof error?.description==="string"?error.description.toLowerCase():"";
   const reasonText=typeof error?.reason==="string"?error.reason.toLowerCase():"";
   const details=desc+" "+reasonText;
   if(/ip.{0,48}(whitelist|allowlist|not allowed|restrict)|(?:whitelist|allowlist).{0,40}ip/.test(details))reason="ip_restriction";
   else if(/duplicate|receipt.{0,48}(already|unique)/.test(details))reason="duplicate_receipt";
   else if(/authentication|invalid api (key|secret|credential)|invalid credentials|key.secret.*invalid/.test(details)||providerCode==="AUTHENTICATION_ERROR")reason="authentication";
   else if(/not enabled|not activated|not permitted|permission|feature not available/.test(details))reason="account_or_permission";
   else if(/amount|currency|receipt|validation|notes/.test(details))reason="order_fields";
  }
 }catch{/* The status alone is useful when the provider body is unreadable. */}
 finally{body?.releaseLock();}
 if(reason==="unclassified"){
  if(response.status===401)reason="authentication";
  else if(response.status===403)reason="account_or_permission";
  else if(response.status===429)reason="rate_limit";
  else if(response.status>=500)reason="provider_unavailable";
 }
 console.error("Razorpay order rejected",response.status,providerCode,reason);
}

export function reportOrderTransport(error:unknown){
 const name=error instanceof Error?error.name:"";
 const reason=name==="TimeoutError"||name==="AbortError"?"timeout":name==="InvalidCharacterError"?"invalid_credential_encoding":"request_failed";
 console.error("Razorpay order request failed",reason);
}
