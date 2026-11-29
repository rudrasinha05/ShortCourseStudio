import {pbkdf2,timingSafeEqual} from "node:crypto";
import {pbkdf2Async} from "@noble/hashes/pbkdf2.js";
import {sha256} from "@noble/hashes/sha2.js";

const iterations=600_000,dummySalt="0".repeat(32),dummyHash="0".repeat(64);
async function derive(value:string,salt:string){
 const bytes=Buffer.from(salt,"hex");
 try{
  return await new Promise<Buffer>((resolve,reject)=>{
   pbkdf2(value,bytes,iterations,32,"sha256",(err,buf)=>err?reject(err):resolve(buf));
  });
 }catch(error){
  if(!(error instanceof Error)||!/iteration counts above \d+ are not supported/i.test(error.message))throw error;
  // Preserve the stored PBKDF2 format when the hosting runtime caps native iterations.
  console.warn("SCS password derivation used the compatible PBKDF2 implementation because of the native iteration limit");
  return Buffer.from(await pbkdf2Async(sha256,value,bytes,{c:iterations,dkLen:32}));
 }
}
export async function passwordHash(value:string){
 const salt=Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("hex");
 return "pbkdf2-sha256:"+salt+":"+(await derive(value,salt)).toString("hex");
}
export async function passwordMatches(value:string,encoded?:string|null){
 const [,salt,stored]=encoded?.match(/^pbkdf2-sha256:([a-f0-9]{32}):([a-f0-9]{64})$/)??[];
 const actual=await derive(value,salt??dummySalt);
 return timingSafeEqual(actual,Buffer.from(stored??dummyHash,"hex"))&&!!stored;
}
