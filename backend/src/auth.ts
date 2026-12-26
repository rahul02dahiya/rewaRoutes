import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, Env, Principal, Role, State } from "./types";
import { ApiError, DEFAULT_RATE_PAISE } from "./types";
import { accessToken, hashPassword, randomToken, tokenHash, validateAccess, verifyPassword } from "./crypto";
import { registration, login, refresh } from "./validation";
import type { z } from "zod";

export function requireSecret(env:Env) {
  if(!/^[0-9a-f]{64}$/i.test(env.AUTH_SECRET??""))
    throw new ApiError(503,"not_configured","The service is not ready yet.");
}
export async function parse<T>(c:Context<AppEnv>,schema:z.ZodType<T>):Promise<T> {
  const body=await c.req.json().catch(()=>null);
  const result=schema.safeParse(body);
  if(!result.success) throw new ApiError(400,"invalid_details","Check the details and try again.");
  return result.data;
}
async function limit(env:Env,kind:string,value:string,max:number){
  const bucket=Math.floor(Date.now()/900_000),key=tokenHash(env.AUTH_SECRET+"|"+kind+"|"+value);
  const n=await env.DB.prepare(`INSERT INTO auth_limits(key,bucket,attempts) VALUES(?,?,1)
      ON CONFLICT(key,bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts`)
    .bind(key,bucket).first<{attempts:number}>();
  if(!n||n.attempts>max) throw new ApiError(429,"try_later","Too many attempts. Try again later.");
  // Only delete a bounded number of obsolete buckets; no sensitive identifiers stored.
  if(n.attempts===1) await env.DB.prepare("DELETE FROM auth_limits WHERE (key,bucket) IN (SELECT key,bucket FROM auth_limits WHERE bucket < ? LIMIT 100)").bind(bucket-2).run();
}
async function authLimit(c:Context<AppEnv>,kind:string,mobile:string){
  requireSecret(c.env);
  await limit(c.env,kind+":ip",c.req.header("CF-Connecting-IP")??"local",30);
  await limit(c.env,kind+":mobile",mobile,6);
}
type User={id:string;name:string;mobile:string;role:Role;state:State;password_hash:string};
type SessionReply={accessToken:string;refreshToken:string;user:Omit<Principal,"sessionId">};
function userPublic(user:User|Principal):Omit<Principal,"sessionId"> {
  return {id:user.id,name:user.name,mobile:user.mobile,role:user.role,state:user.state};
}
function reply(env:Env,user:User|Principal,sessionId:string,refreshToken:string):SessionReply {
  return {accessToken:accessToken(env.AUTH_SECRET,sessionId,user.id),refreshToken,user:userPublic(user)};
}
const AUTH_FAILED=()=>new ApiError(401,"login_failed","Check your mobile number and password.");
export async function register(c:Context<AppEnv>){
  const data=await parse(c,registration);
  await authLimit(c,"register",data.mobile);
  const encoded=await hashPassword(data.password);
  const id=crypto.randomUUID(),customerId=crypto.randomUUID();
  // Do not disclose an existing account or silently link prior imported customer data.
  // The batch's INSERT guard and subsequent SELECTs ensure no half-registration.
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO users(id,name,mobile,password_hash,role,state)
      SELECT ?,?,?,?,'customer','pending'
      WHERE NOT EXISTS(SELECT 1 FROM users WHERE mobile=?)
        AND NOT EXISTS(SELECT 1 FROM customers WHERE mobile=?)`)
      .bind(id,data.name,data.mobile,encoded,data.mobile,data.mobile),
    c.env.DB.prepare(`INSERT INTO customers(id,user_id,name,mobile,address,rate_paise)
      SELECT ?,id,name,mobile,?,? FROM users WHERE id=?`)
      .bind(customerId,data.address,DEFAULT_RATE_PAISE,id),
    c.env.DB.prepare(`INSERT INTO sync_changes(op_id,actor,kind,payload)
      SELECT 'registration:'||id,id,'registration.created','{}' FROM users WHERE id=?`).bind(id)
  ]);
  return c.json({message:"Request received. Contact the owner if you already have an account."},202);
}
export async function signIn(c:Context<AppEnv>){
  const data=await parse(c,login);
  await authLimit(c,"login",data.mobile);
  const user=await c.env.DB.prepare("SELECT * FROM users WHERE mobile=?").bind(data.mobile).first<User>();
  const valid=await verifyPassword(data.password,user?.password_hash??"");
  if(!user||!valid||(user.state==="disabled"&&user.role!=="customer")) throw AUTH_FAILED();
  const sessionId=crypto.randomUUID(),token=randomToken();
  const inserted=await c.env.DB.prepare(`INSERT INTO sessions(id,user_id,refresh_hash,expires_at,device,family)
    SELECT ?,id,?,?,?,? FROM users WHERE id=? AND (state IN ('pending','active') OR role='customer') AND password_hash=? RETURNING id`)
    .bind(sessionId,tokenHash(token),Date.now()+30*86400_000,data.device,sessionId,user.id,user.password_hash).first();
  if(!inserted) throw AUTH_FAILED();
  return c.json(reply(c.env,user,sessionId,token));
}
export async function rotate(c:Context<AppEnv>){
  const data=await parse(c,refresh);
  requireSecret(c.env);
  const token=randomToken(),now=Date.now();
  const session=await c.env.DB.prepare(`UPDATE sessions SET refresh_hash=? WHERE refresh_hash=? AND revoked_at IS NULL
      AND expires_at>? AND EXISTS(SELECT 1 FROM users WHERE users.id=sessions.user_id AND (state IN ('pending','active') OR role='customer'))
      RETURNING id,user_id`).bind(tokenHash(token),tokenHash(data.refreshToken),now).first<{id:string;user_id:string}>();
  if(!session) throw new ApiError(401,"session_expired","Please sign in again.");
  const user=await c.env.DB.prepare("SELECT * FROM users WHERE id=? AND (state IN ('pending','active') OR role='customer')").bind(session.user_id).first<User>();
  if(!user) throw new ApiError(401,"session_expired","Please sign in again.");
  return c.json(reply(c.env,user,session.id,token));
}
export const authenticate:MiddlewareHandler<AppEnv>=async (c,next)=>{
  requireSecret(c.env);
  const raw=c.req.header("Authorization")??"";
  const token=raw.startsWith("Bearer ")?validateAccess(c.env.AUTH_SECRET,raw.slice(7)):null;
  if(!token) throw new ApiError(401,"session_expired","Please sign in again.");
  const user=await c.env.DB.prepare(`SELECT u.id,u.name,u.mobile,u.role,u.state,s.id AS sessionId FROM sessions s
    JOIN users u ON u.id=s.user_id WHERE s.id=? AND u.id=? AND s.revoked_at IS NULL AND s.expires_at>?
      AND (u.state IN ('pending','active') OR u.role='customer')`).bind(token.session,token.user,Date.now()).first<Principal>();
  if(!user) throw new ApiError(401,"session_expired","Please sign in again.");
  c.set("principal",user);
  await next();
};
export const active:MiddlewareHandler<AppEnv>=async (c,next)=>{
  if(c.get("principal").state!=="active") throw new ApiError(403,"waiting_approval",c.get("principal").state==="disabled"?"Contact the owner about your account.":"Waiting for owner approval.");
  await next();
};
export function only(principal:Principal,...roles:Role[]){
  if(!roles.includes(principal.role)) throw new ApiError(403,"forbidden","This action is not available to you.");
}
export async function me(c:Context<AppEnv>){
  return c.json({user:userPublic(c.get("principal")),business:{name:c.env.BUSINESS_NAME||"RewaRoutes",upi:c.env.BUSINESS_UPI||""}});
}
export async function logout(c:Context<AppEnv>){
  const principal=c.get("principal");
  // Revoke session and deactivate its device token, if it has not moved accounts.
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE device_tokens SET active=0,updated_at=CURRENT_TIMESTAMP
      WHERE user_id=? AND device_id=(SELECT device FROM sessions WHERE id=?)`)
      .bind(principal.id,principal.sessionId),
    c.env.DB.prepare("UPDATE sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL")
      .bind(Date.now(),principal.sessionId)
  ]);
  return c.json({ok:true});
}
