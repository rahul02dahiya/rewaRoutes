import type { Context } from "hono";
import { z } from "zod";
import { only } from "./auth";
import { ApiError,type AppEnv,type Principal } from "./types";
import { day as daySchema } from "./validation";

export function todayIndia(now=Date.now()){return new Date(now+330*60_000).toISOString().slice(0,10);}
function dateParam(c:Context<AppEnv>,name:string,fallback:string){
  const v=daySchema.safeParse(c.req.query(name)??fallback);
  if(!v.success) throw new ApiError(400,"invalid_date","Choose a valid date.");
  return v.data;
}
export async function ensureRecurring(db:D1Database,p:Principal,day:string){
  if(p.role==="driver"||day<todayIndia()||day>new Date(Date.now()+330*60_000+31*86400_000).toISOString().slice(0,10))return;
  // One set-based statement; matching occurrence uniqueness retains skipped/cancelled rows.
  await db.prepare(`INSERT OR IGNORE INTO orders(id,customer_id,day,qty,type,status,created_by)
    SELECT 'recurring:'||c.id||':'||?,c.id,?,c.default_qty,'recurring','confirmed',?
    FROM customers c WHERE c.active=1 AND c.start_day IS NOT NULL AND c.start_day<=?
      AND (?='owner' OR c.user_id=?)
      AND (c.frequency='daily'
        OR (c.frequency='alternate' AND CAST(julianday(?) - julianday(c.start_day) AS INTEGER)%2=0)
        OR (c.frequency='weekly' AND strftime('%w',?)=strftime('%w',c.start_day))
        OR (c.frequency='custom' AND (c.weekdays & (1 << CAST(strftime('%w',?) AS INTEGER)))!=0))`)
    .bind(day,day,p.id,day,p.role,p.id,day,day,day).run();
}
function scopedOrders(db:D1Database,p:Principal,day:string){
  // Only the owner and customer get financial profile data elsewhere. No rate in this projection.
  const select=`SELECT o.id,o.customer_id,o.day,o.qty,o.type,o.status,o.assigned_driver_id,o.version,
    c.name AS customer_name,c.address,c.mobile FROM orders o JOIN customers c ON c.id=o.customer_id WHERE o.day=?`;
  if(p.role==="owner")return db.prepare(select+" ORDER BY c.name,o.id").bind(day);
  if(p.role==="driver")return db.prepare(select+" AND o.assigned_driver_id=? AND o.status IN ('assigned','delivered') ORDER BY c.name,o.id").bind(day,p.id);
  return db.prepare(select+" AND c.user_id=? ORDER BY o.id").bind(day,p.id);
}
export async function orders(c:Context<AppEnv>){
  const p=c.get("principal"),day=dateParam(c,"day",todayIndia());
  await ensureRecurring(c.env.DB,p,day);
  return c.json({day,orders:(await scopedOrders(c.env.DB,p,day).all()).results});
}
export async function pending(c:Context<AppEnv>){
  only(c.get("principal"),"owner");
  return c.json({registrations:(await c.env.DB.prepare(`SELECT u.id,u.name,u.mobile,u.version,c.address,c.id AS customer_id
    FROM users u JOIN customers c ON c.user_id=u.id WHERE u.role='customer' AND u.state='pending' ORDER BY u.created_at`).all()).results});
}
export async function drivers(c:Context<AppEnv>){
  only(c.get("principal"),"owner");
  return c.json({drivers:(await c.env.DB.prepare("SELECT id,name FROM users WHERE role='driver' AND state='active' ORDER BY name").all()).results});
}
const profiles=`SELECT c.id,c.name,c.mobile,c.address,c.rate_paise,c.default_qty,c.opening_held,c.frequency,c.start_day,c.weekdays,c.version,
 c.opening_held+COALESCE((SELECT SUM(qty-returned) FROM entries e WHERE e.customer_id=c.id AND e.voided_at IS NULL),0) AS held,
 COALESCE((SELECT SUM(CASE e.kind WHEN 'payment' THEN -amount_paise ELSE amount_paise END) FROM entries e WHERE e.customer_id=c.id AND e.voided_at IS NULL),0) AS due_paise
 FROM customers c WHERE c.active=1`;
export async function customers(c:Context<AppEnv>){
  const p=c.get("principal");only(p,"owner","customer");
  const stmt=p.role==="owner"?c.env.DB.prepare(profiles+" ORDER BY c.name"):c.env.DB.prepare(profiles+" AND c.user_id=?").bind(p.id);
  return c.json({customers:(await stmt.all()).results});
}
export async function history(c:Context<AppEnv>){
  const p=c.get("principal");only(p,"owner","customer");
  const customerId=c.req.param("id"), start=dateParam(c,"from",todayIndia().slice(0,8)+"01"),end=dateParam(c,"to",todayIndia());
  if(start>end||Date.parse(end)-Date.parse(start)>366*86400_000)throw new ApiError(400,"invalid_date","Choose a range of up to one year.");
  const db=c.env.DB;
  const profileStmt=p.role==="owner"?db.prepare(profiles+" AND c.id=?").bind(customerId):db.prepare(profiles+" AND c.id=? AND c.user_id=?").bind(customerId,p.id);
  const offset=z.coerce.number().int().min(0).max(100000).safeParse(c.req.query("offset")??0);
  if(!offset.success)throw new ApiError(400,"invalid_details","Check the page.");
  // Authorization and every bill value share a single D1 read snapshot; a
  // concurrent payment/correction cannot mix records from different versions.
  const scoped=`customer_id=? AND day BETWEEN ? AND ? AND voided_at IS NULL
    AND EXISTS(SELECT 1 FROM customers c WHERE c.id=entries.customer_id AND c.active=1 AND (?='owner' OR c.user_id=?))`;
  const results=await db.batch([
    profileStmt,
    db.prepare(`SELECT id,order_id,day,kind,qty,returned,rate_paise,amount_paise,payment_mode,version,corrects_id
      FROM entries WHERE ${scoped} ORDER BY day DESC,id LIMIT 101 OFFSET ?`).bind(customerId,start,end,p.role,p.id,offset.data),
    db.prepare(`SELECT COALESCE(SUM(CASE WHEN kind='delivery' THEN amount_paise ELSE 0 END),0) AS charges_paise,
      COALESCE(SUM(CASE WHEN kind='payment' THEN amount_paise ELSE 0 END),0) AS payments_paise,
      COALESCE(SUM(qty),0) AS delivered,COALESCE(SUM(returned),0) AS returned
      FROM entries WHERE ${scoped}`).bind(customerId,start,end,p.role,p.id)
  ]);
  const profile=results[0].results[0];
  if(!profile)throw new ApiError(404,"not_found","Customer not found.");
  const entries=results[1].results.slice(0,100),totals=results[2].results[0];
  return c.json({customer:profile,from:start,to:end,entries,totals,nextOffset:results[1].results.length>100?offset.data+100:null});
}
export async function snapshot(c:Context<AppEnv>){
  const p=c.get("principal");only(p,"owner","driver");
  const day=dateParam(c,"day",todayIndia()),db=c.env.DB;
  await ensureRecurring(db,p,day);
  const requested=z.coerce.number().int().nonnegative().safeParse(c.req.query("cursor")??0);
  if(!requested.success)throw new ApiError(400,"invalid_details","Try syncing again.");
  // Small-business beta uses full role/day scoped replacement when cursor changes.
  // Cursor and rows are read in one D1 batch snapshot so no missed reassignments.
  const statements=[
    db.prepare("SELECT COALESCE(MAX(seq),0) AS cursor FROM sync_changes"),
    scopedOrders(db,p,day)
  ];
  if(p.role==="owner")statements.push(db.prepare(profiles+" ORDER BY c.name"),
    db.prepare("SELECT id,name FROM users WHERE role='driver' AND state='active' ORDER BY name"),
    db.prepare("SELECT u.id,u.name,u.mobile,u.version,c.address FROM users u JOIN customers c ON c.user_id=u.id WHERE u.state='pending' AND u.role='customer'"),
    db.prepare("SELECT o.id,o.customer_id,o.day,o.qty,o.type,o.status,o.assigned_driver_id,o.version,c.name AS customer_name,c.address,c.mobile FROM orders o JOIN customers c ON c.id=o.customer_id WHERE o.status='pending' ORDER BY o.day,c.name LIMIT 500"));
  const results=await db.batch(statements);
  const cursor=Number((results[0].results[0] as {cursor:number}).cursor);
  // Always provide a scoped replacement, even if cursor unchanged: caller may have picked a different day.
  return c.json({cursor,day,orders:results[1].results,...(p.role==="owner"?{customers:results[2].results,drivers:results[3].results,registrations:results[4].results,pendingOrders:results[5].results}:{})});
}
