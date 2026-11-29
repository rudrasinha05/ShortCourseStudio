// The fallback PBKDF2 (used when the hosting runtime caps native iterations) must produce
// byte-identical hashes to the native one, so existing stored hashes keep verifying.
import assert from "node:assert/strict";
import {pbkdf2} from "node:crypto";
import {pbkdf2Async} from "@noble/hashes/pbkdf2.js";
import {sha256} from "@noble/hashes/sha2.js";
const native=(value,salt,c)=>new Promise((res,rej)=>pbkdf2(value,Buffer.from(salt,"hex"),c,32,"sha256",(e,b)=>e?rej(e):res(b)));
for(const [value,salt,c] of [["correct horse battery","00112233445566778899aabbccddeeff",600000],["pässwörd 🔐","ffeeddccbbaa99887766554433221100",600000],["x","0".repeat(32),1000]]){
 const a=await native(value,salt,c),b=Buffer.from(await pbkdf2Async(sha256,value,Buffer.from(salt,"hex"),{c,dkLen:32}));
 assert.equal(b.toString("hex"),a.toString("hex"),"fallback must match native for "+c+" iterations");
}
console.log("password fallback is hash-compatible: ok");
