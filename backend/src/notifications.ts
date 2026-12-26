import { createSign } from "node:crypto";
import { Buffer } from "node:buffer";
import type { Context } from "hono";
import { z } from "zod";
import { parse } from "./auth";
import { tokenHash } from "./crypto";
import { todayIndia } from "./queries";
import { ApiError,type AppEnv,type Env } from "./types";

const tokenSchema=z.object({token:z.string().trim().min(20).max(4096)}).strict();
async function device(c:Context<AppEnv>){
  const session=await c.env.DB.prepare("SELECT device FROM sessions WHERE id=? AND user_id=? AND revoked_at IS NULL")
    .bind(c.get("principal").sessionId,c.get("principal").id).first<{device:string}>();
  if(!session)throw new ApiError(401,"session_expired","Please sign in again.");
  return session.device;
}
export async function registerDevice(c:Context<AppEnv>){
  const {token}=await parse(c,tokenSchema),id=await device(c),user=c.get("principal").id;
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM device_tokens WHERE token=? AND device_id!=?").bind(token,id),
    c.env.DB.prepare(`INSERT INTO device_tokens(user_id,device_id,token,active) VALUES(?,?,?,1)
      ON CONFLICT(device_id) DO UPDATE SET user_id=excluded.user_id,token=excluded.token,active=1,updated_at=CURRENT_TIMESTAMP`).bind(user,id,token)
  ]);
  return c.json({ok:true});
}
export async function deactivateDevice(c:Context<AppEnv>){
  const id=await device(c);
  await c.env.DB.prepare("UPDATE device_tokens SET active=0,updated_at=CURRENT_TIMESTAMP WHERE device_id=? AND user_id=?")
    .bind(id,c.get("principal").id).run();
  return c.json({ok:true});
}
export function previousMonth(day:string){
  const [year,month]=day.split("-").map(Number);
  return new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,7);
}
export async function enqueueMonthly(db:D1Database,now=Date.now()){
  const day=todayIndia(now);
  if(!day.endsWith("-01"))return;
  const month=previousMonth(day);
  // One event/customer/month. No bill table or stale stored financial amounts.
  await db.prepare(`INSERT OR IGNORE INTO notification_outbox(recipient,event_key,type,reference_id)
    SELECT u.id,'monthly:'||u.id||':'||?,'bill.monthly',?
      FROM users u JOIN customers c ON c.user_id=u.id WHERE u.role='customer' AND u.state='active' AND c.active=1`)
    .bind(month,month).run();
}
type Event={event_id:number;device_id:string;token:string;attempts:number;event_key:string;type:string;reference_id:string;recipient:string};
type Result="sent"|"unregistered"|"retry"|"failed";
export type Sender=(event:Event)=>Promise<Result>;
const labels:Record<string,string>={
  "registration.created":"A new customer request is ready.",
  "registration.approve":"Your account is approved.",
  "registration.reject":"Your account request has changed.",
  "order.extra":"An extra delivery request is ready.",
  "order.accept":"An order has been confirmed.",
  "order.reject":"An order was declined.",
  "order.cancel":"An order has been cancelled.",
  "order.assign":"A delivery assignment has changed.",
  "order.reassigned":"A delivery assignment has changed.",
  "order.deliver":"A delivery has been recorded.",
  "entry.corrected":"Your account records were updated.",
  "bill.monthly":"Your previous month's bill is ready."
};
export function notificationBody(type:string){return labels[type]??"Open Rewa Routes for an update.";}
export async function dispatchPending(db:D1Database,send:Sender,now=Date.now()){
  // Create targets for devices active at dispatch time. A leased target is
  // revalidated against current ownership just before sending.
  await db.prepare(`INSERT OR IGNORE INTO notification_targets(event_id,device_id,token)
    SELECT o.id,d.device_id,d.token FROM notification_outbox o JOIN device_tokens d ON d.user_id=o.recipient
    WHERE o.status='pending' AND d.active=1`).run();
  const candidates=(await db.prepare(`SELECT t.event_id,t.device_id,t.token,t.attempts,o.event_key,o.type,o.reference_id,o.recipient
    FROM notification_targets t JOIN notification_outbox o ON o.id=t.event_id WHERE t.status='pending' AND o.status='pending'
     AND t.next_at<=? AND t.lease_until<=? ORDER BY t.event_id,t.device_id LIMIT 8`).bind(now,now).all<Event>()).results;
  for(const event of candidates){
    const lease=await db.prepare(`UPDATE notification_targets SET lease_until=?,attempts=attempts+1
      WHERE event_id=? AND device_id=? AND token=? AND status='pending' AND lease_until<=? AND next_at<=? RETURNING attempts`)
      .bind(now+120_000,event.event_id,event.device_id,event.token,now,now).first<{attempts:number}>();
    if(!lease)continue;
    const valid=await db.prepare("SELECT 1 FROM device_tokens WHERE device_id=? AND token=? AND user_id=? AND active=1").bind(event.device_id,event.token,event.recipient).first();
    let result:Result="failed";
    if(valid){try{result=await send(event);}catch{result="retry";}}
    if(result==="unregistered")await db.prepare("UPDATE device_tokens SET active=0 WHERE device_id=? AND token=? AND user_id=?").bind(event.device_id,event.token,event.recipient).run();
    const retry=result==="retry"&&lease.attempts<6;
    await db.prepare("UPDATE notification_targets SET status=?,next_at=?,lease_until=0 WHERE event_id=? AND device_id=? AND token=? AND lease_until=?")
      .bind(result==="sent"?"sent":retry?"pending":"failed",retry?now+Math.min(3600,60*2**lease.attempts)*1000:0,event.event_id,event.device_id,event.token,now+120_000).run();
  }
  await db.prepare(`UPDATE notification_outbox SET status=CASE WHEN EXISTS(SELECT 1 FROM notification_targets t WHERE t.event_id=notification_outbox.id AND t.status='sent')
      OR NOT EXISTS(SELECT 1 FROM notification_targets t WHERE t.event_id=notification_outbox.id) THEN 'sent' ELSE 'failed' END,
      sent_at=CURRENT_TIMESTAMP
    WHERE status='pending' AND NOT EXISTS(SELECT 1 FROM notification_targets t WHERE t.event_id=notification_outbox.id AND t.status='pending')`).run();
}
const serviceSchema=z.object({project_id:z.string().regex(/^[a-z0-9][a-z0-9-]{2,99}$/),client_email:z.email(),private_key:z.string().min(100)});
const OAUTH="https://oauth2.googleapis.com/token";
async function googleAccess(service:z.infer<typeof serviceSchema>){
  const enc=(v:object)=>Buffer.from(JSON.stringify(v)).toString("base64url");
  const now=Math.floor(Date.now()/1000),claim=enc({alg:"RS256",typ:"JWT"})+"."+enc({iss:service.client_email,
    scope:"https://www.googleapis.com/auth/firebase.messaging",aud:OAUTH,iat:now,exp:now+3600});
  const signature=createSign("RSA-SHA256").update(claim).sign(service.private_key,"base64url");
  const response=await fetch(OAUTH,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:claim+"."+signature}),signal:AbortSignal.timeout(15_000)});
  if(!response.ok)throw new Error("FCM authorization failed");
  const data=await response.json() as {access_token?:string};
  if(!data.access_token)throw new Error("FCM authorization failed");
  return data.access_token;
}
export async function notificationJob(env:Env){
  // No external delivery unless explicitly enabled alongside real Worker
  // secrets and an independently configured scheduled trigger.
  if(env.FCM_ENABLED!=="true"||!env.FCM_SERVICE_ACCOUNT_JSON)return;
  const service=serviceSchema.parse(JSON.parse(env.FCM_SERVICE_ACCOUNT_JSON));
  await enqueueMonthly(env.DB);
  let access:string|undefined;
  await dispatchPending(env.DB,async event=>{
    access??=await googleAccess(service);
    // Generic notification text avoids exposing financial balances or addresses
    // on lock screens. Bill is calculated on demand inside the authenticated app.
    const response=await fetch("https://fcm.googleapis.com/v1/projects/"+encodeURIComponent(service.project_id)+"/messages:send",{
      method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+access},
      body:JSON.stringify({message:{token:event.token,notification:{title:"Rewa Routes",body:notificationBody(event.type)},
        data:{type:event.type,event:tokenHash(event.event_key),...(event.type==="bill.monthly"?{period:event.reference_id}:{})},android:{notification:{channel_id:"rewa-beta",tag:tokenHash(event.event_key)}}}}),
      signal:AbortSignal.timeout(15_000)
    });
    if(response.ok)return "sent";
    const data=await response.json().catch(()=>null) as {error?:{details?:{errorCode?:string}[]}}|null;
    if(data?.error?.details?.some(v=>v.errorCode==="UNREGISTERED"))return "unregistered";
    if(response.status===401){access=undefined;return "retry";}
    if(response.status===429||response.status>=500)return "retry";
    return "failed";
  });
}
