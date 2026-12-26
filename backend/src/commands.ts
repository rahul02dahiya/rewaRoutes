import type { Context } from "hono";
import { z } from "zod";
import { only,parse } from "./auth";
import { ApiError, type AppEnv,type Principal } from "./types";
import { command,type Command } from "./validation";
import { todayIndia } from "./queries";

const ownerCommands=new Set(["registration.approve","registration.reject","customer.rate","order.accept","order.reject","order.assign","order.bulk_assign","entry.payment","entry.void","entry.correct_delivery","entry.correct_return","entry.correct_payment"]);
function validateRole(principal:Principal,op:Command,offline=false){
  if(offline) only(principal,"owner","driver");
  if(ownerCommands.has(op.kind)) only(principal,"owner");
  if(op.kind==="order.extra"||op.kind==="order.cancel"||op.kind==="customer.schedule") only(principal,"owner","customer");
  if(op.kind==="order.deliver"||op.kind==="entry.return") only(principal,"owner","driver");
  if(offline&&(op.kind==="registration.approve"||op.kind==="registration.reject"))
    throw new ApiError(400,"online_approval","Connect to approve new customers.");
  if(op.kind==="order.extra"){
    const day=(op.payload as {day:string}).day,today=todayIndia(), latest=shiftDay(today,31);
    if(day<today||day>latest) throw new ApiError(400,"invalid_date","Choose a delivery date within the next month.");
  }
}
function shiftDay(d:string,n:number){return new Date(Date.parse(d+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);}
function canonical(value:unknown):string{
  if(Array.isArray(value)) return "["+value.map(canonical).join(",")+"]";
  if(value!==null&&typeof value==="object") return "{"+Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+":"+canonical(v)).join(",")+"}";
  return JSON.stringify(value);
}
type Receipt={seq:number;op_id:string;actor:string;kind:string;payload:string};
async function receipt(db:D1Database,id:string){return db.prepare("SELECT seq,op_id,actor,kind,payload FROM sync_changes WHERE op_id=?").bind(id).first<Receipt>();}
async function replay(db:D1Database,p:Principal,op:Command){
  const r=await receipt(db,op.opId);
  if(!r)return null;
  if(r.actor!==p.id||r.kind!==op.kind||r.payload!==canonical(op.payload))
    throw new ApiError(409,"conflict","This change was already used for a different request.");
  return {opId:op.opId,cursor:r.seq};
}
function stmt(db:D1Database,p:Principal,op:Command){
  return db.prepare("INSERT INTO sync_changes(op_id,actor,kind,payload) VALUES(?,?,?,?)").bind(op.opId,p.id,op.kind,canonical(op.payload));
}
function translate(e:unknown):never{
  const m=String(e);
  if(m.includes("too_many_returns"))throw new ApiError(409,"too_many_returns","Too many returns. Check this and later dates.");
  if(m.includes("forbidden"))throw new ApiError(403,"forbidden","This action is not available to you.");
  if(m.includes("conflict")||m.includes("UNIQUE constraint"))throw new ApiError(409,"conflict","This record has changed. Refresh and try again.");
  throw e;
}
export async function apply(db:D1Database,p:Principal,ops:Command[],offline=false){
  for(const op of ops)validateRole(p,op,offline);
  if(new Set(ops.map(op=>op.opId)).size!==ops.length)
    throw new ApiError(400,"invalid_details","Each change must have a different ID.");
  const pending:Command[]=[];
  for(const op of ops)if(!await replay(db,p,op))pending.push(op);
  if(pending.length){
    try {await db.batch(pending.map(op=>stmt(db,p,op)));}
    catch(e){
      // A simultaneous replay may already have committed these exact requests.
      // Never swallow a partially applied/different command batch.
      if(!(await Promise.all(ops.map(op=>replay(db,p,op)))).every(Boolean))translate(e);
    }
  }
  return Promise.all(ops.map(async op=>{
    const r=await replay(db,p,op);
    if(!r)throw new Error("Missing command receipt");
    return r;
  }));
}
export async function runCommand(c:Context<AppEnv>){
  const data=await parse(c,command);
  const [result]=await apply(c.env.DB,c.get("principal"),[data]);
  return c.json(result);
}
const batch=z.object({commands:z.array(command).min(1).max(12)}).strict();
export async function bulkAssign(c:Context<AppEnv>){
  const p=c.get("principal");only(p,"owner");
  const {commands}=await parse(c,batch);
  if(commands.some(op=>op.kind!=="order.assign"))throw new ApiError(400,"invalid_details","Choose deliveries to assign.");
  return c.json({results:await apply(c.env.DB,p,commands)});
}
export async function syncPush(c:Context<AppEnv>){
  const p=c.get("principal");only(p,"owner","driver");
  const {commands}=await parse(c,batch);
  return c.json({results:await apply(c.env.DB,p,commands,true)});
}
