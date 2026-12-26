import * as SQLite from "expo-sqlite";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import type { Command,QueueItem,Session } from "./model";

const SESSION="rewaroutes.beta.session.v1";
const DEVICE="rewaroutes.beta.device.v1";
let opening:Promise<SQLite.SQLiteDatabase>|undefined;
function db(){
  if(!opening)opening=(async()=>{
    // A new database only. Do not open, migrate or overwrite the v1 register.
    const conn=await SQLite.openDatabaseAsync("rewaroutes-beta-v1.db");
    await conn.execAsync(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS beta_cache(user_id TEXT NOT NULL,key TEXT NOT NULL,body TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(user_id,key));
      CREATE TABLE IF NOT EXISTS beta_outbox(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,day TEXT NOT NULL,body TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending','conflict')),message TEXT,created INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS beta_outbox_user ON beta_outbox(user_id,created);`);
    return conn;
  })().catch(error=>{opening=undefined;throw error;});
  return opening;
}
export async function readSession(){
  const raw=await SecureStore.getItemAsync(SESSION);
  if(!raw)return null;
  try{const v=JSON.parse(raw) as Session;return v.user?.id&&v.accessToken&&v.refreshToken?v:null;}
  catch{return null;}
}
export async function writeSession(session:Session|null){
  if(session)await SecureStore.setItemAsync(SESSION,JSON.stringify(session));
  else await SecureStore.deleteItemAsync(SESSION);
}
export async function deviceId(){
  const existing=await SecureStore.getItemAsync(DEVICE);
  if(existing)return existing;
  const id=Crypto.randomUUID();await SecureStore.setItemAsync(DEVICE,id);return id;
}
export async function cache<T>(user:string,key:string){
  const row=await (await db()).getFirstAsync<{body:string;updated:number}>("SELECT body,updated FROM beta_cache WHERE user_id=? AND key=?",user,key);
  if(!row)return null;
  return {value:JSON.parse(row.body) as T,updated:row.updated};
}
export async function saveCache(user:string,key:string,value:unknown){
  const updated=Date.now();
  await (await db()).runAsync("INSERT INTO beta_cache(user_id,key,body,updated) VALUES(?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET body=excluded.body,updated=excluded.updated",user,key,JSON.stringify(value),updated);
  return updated;
}
export async function outbox(user:string):Promise<QueueItem[]>{
  const rows=await (await db()).getAllAsync<{id:string;day:string;body:string;status:"pending"|"conflict";message:string|null}>("SELECT id,day,body,status,message FROM beta_outbox WHERE user_id=? ORDER BY created,rowid",user);
  return rows.map(({body,...row})=>({...row,commands:JSON.parse(body) as Command[]}));
}
export async function blockedAccount(user:string){
  const row=await (await db()).getFirstAsync<{user_id:string}>("SELECT user_id FROM beta_outbox WHERE user_id!=? LIMIT 1",user);
  return !!row;
}
export async function enqueue(user:string,day:string,commands:Command[]){
  if(!commands.length)throw new Error("Nothing to save");
  // Optimistic projection is derived from this single durable row; a crash
  // cannot leave the view updated without the corresponding operation receipt.
  await (await db()).runAsync("INSERT INTO beta_outbox(id,user_id,day,body,status,created) VALUES(?,?,?,?,'pending',?)",commands[0].opId,user,day,JSON.stringify(commands),Date.now());
}
export async function finish(user:string,id:string){
  await (await db()).runAsync("DELETE FROM beta_outbox WHERE user_id=? AND id=?",user,id);
}
export async function conflict(user:string,id:string,message:string){
  await (await db()).runAsync("UPDATE beta_outbox SET status='conflict',message=? WHERE user_id=? AND id=?",message,user,id);
}
export async function clearCache(user:string){
  await (await db()).runAsync("DELETE FROM beta_cache WHERE user_id=?",user);
}
