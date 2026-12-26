import { pbkdf2, randomBytes, timingSafeEqual, createHash, createHmac } from "node:crypto";
import { Buffer } from "node:buffer";
const ITERATIONS = 600_000; // OWASP PBKDF2-HMAC-SHA256; never lower for free-tier CPU.
const derive = (password:string,salt:Buffer) => new Promise<Buffer>((resolve,reject) =>
  pbkdf2(password,salt,ITERATIONS,32,"sha256",(error,key)=>error?reject(error):resolve(key))
);
export async function hashPassword(password:string) {
  const salt=randomBytes(16);
  return "pbkdf2-sha256$"+ITERATIONS+"$"+salt.toString("hex")+"$"+(await derive(password,salt)).toString("hex");
}
export async function verifyPassword(password:string,encoded:string) {
  const match=/^pbkdf2-sha256\$600000\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(encoded);
  // Derive even for nonexistent user / invalid stored format.
  const salt=Buffer.from(match?.[1]??"00000000000000000000000000000000","hex");
  const expected=Buffer.from(match?.[2]??"0".repeat(64),"hex");
  const actual=await derive(password,salt);
  return timingSafeEqual(expected,actual)&&!!match;
}
export const randomToken=()=>randomBytes(32).toString("hex");
export const tokenHash=(token:string)=>createHash("sha256").update(token).digest("hex");
function sign(secret:string,payload:string){
  return createHmac("sha256",secret).update(payload).digest("base64url");
}
export function accessToken(secret:string,session:string,user:string,now=Date.now()){
  const payload=Buffer.from(JSON.stringify({session,user,expires:now+15*60_000})).toString("base64url");
  return payload+"."+sign(secret,payload);
}
export function validateAccess(secret:string,token:string,now=Date.now()){
  const [payload,signature,extra]=token.split(".");
  if (!payload||!signature||extra!==undefined||token.length>2048) return null;
  const expected=Buffer.from(sign(secret,payload)),given=Buffer.from(signature);
  if(expected.length!==given.length||!timingSafeEqual(expected,given)) return null;
  try{
    const v=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));
    if(typeof v.session!=="string"||typeof v.user!=="string"||!Number.isSafeInteger(v.expires)||v.expires<=now) return null;
    return v as {session:string;user:string;expires:number};
  }catch{return null;}
}
