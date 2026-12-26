// Development-only CLI; no public staff provisioning or remote DB access.
import { spawnSync } from "node:child_process";
import { mkdtempSync,writeFileSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hashPassword } from "../src/crypto";
import { mobile,name,password } from "../src/validation";

async function readSecret(){
  if(!process.stdin.isTTY)throw new Error("Run in an interactive terminal.");
  process.stdout.write("Password (hidden): ");
  const stdin=process.stdin;
  stdin.setRawMode(true);stdin.resume();stdin.setEncoding("utf8");
  return new Promise<string>((resolve,reject)=>{
    let value="";
    const stop=()=>{stdin.off("data",handle);stdin.setRawMode(false);stdin.pause();process.stdout.write("\n");};
    const handle=(s:string)=>{
      for(const ch of s){
        if(ch==="\u0003"){stop();reject(new Error("Cancelled"));return;}
        if(ch==="\r"||ch==="\n"){stop();resolve(value);return;}
        if(ch==="\u007f"||ch==="\b"){value=value.slice(0,-1);continue;}
        if(ch>=" "&&value.length<129)value+=ch;
      }
    };
    stdin.on("data",handle);
  });
}
const [action,role,rawName,rawMobile]=process.argv.slice(2);
const q=(s:string)=>"'"+s.replaceAll("'","''")+"'";
if((action!=="create"&&action!=="reset")||!["owner","driver"].includes(role??"")||!rawName||!rawMobile)
  throw new Error("Usage: npm run staff -- create|reset owner|driver NAME MOBILE");
const n=name.parse(rawName),m=mobile.parse(rawMobile);
const hash=await hashPassword(password.parse(await readSecret()));
const temp=mkdtempSync(join(tmpdir(),"rewa-staff-"));
try{
  const file=join(temp,"staff.sql");
  const sql=action==="create"
    ? `INSERT INTO users(id,name,mobile,password_hash,role,state) VALUES(${q(crypto.randomUUID())},${q(n)},${q(m)},${q(hash)},${q(role)},'active');`
    : `UPDATE users SET password_hash=${q(hash)},version=version+1,updated_at=CURRENT_TIMESTAMP WHERE role=${q(role)} AND mobile=${q(m)};
      UPDATE sessions SET revoked_at=${Date.now()} WHERE user_id=(SELECT id FROM users WHERE role=${q(role)} AND mobile=${q(m)});`;
  writeFileSync(file,sql,{mode:0o600});
  const result=spawnSync("wrangler",["d1","execute","rewaroutes-beta-local","--local","--file",file],{stdio:["ignore","pipe","pipe"]});
  // Never print raw SQL or hashes from the process output.
  if(result.status!==0)throw new Error("Local staff command failed. Check migrations and existing user.");
  console.log("Local staff command completed. Verify by signing in.");
}finally{rmSync(temp,{recursive:true,force:true});}
