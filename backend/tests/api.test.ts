import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync } from "node:fs";
import { app } from "../src/index";
import { hashPassword } from "../src/crypto";
import { todayIndia } from "../src/queries";
import type { Env } from "../src/types";

// SQLite test adapter for the D1 subset used by this API; atomic batch matches
// SQLite transaction semantics. Local Wrangler migration is a separate check.
function makeDb(){
  const sql=new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("../migrations/0001_beta.sql",import.meta.url),"utf8"));
  sql.exec(readFileSync(new URL("../migrations/0002_bulk_assignment.sql",import.meta.url),"utf8"));
  class Statement {
    private params:SQLInputValue[]=[];
    constructor(private query:string){}
    bind(...v:SQLInputValue[]){this.params=v;return this;}
    execute(){
      const stmt=sql.prepare(this.query);
      if(stmt.columns().length){const results=stmt.all(...this.params);return {success:true,results,meta:{changes:0}};}
      const result=stmt.run(...this.params);return {success:true,results:[],meta:{changes:result.changes}};
    }
    async all(){return this.execute();}
    async run(){return this.execute();}
    async first(){return this.execute().results[0]??null;}
  }
  const db={prepare:(s:string)=>new Statement(s),batch:async (statements:Statement[])=>{
    sql.exec("BEGIN");
    try{const data=statements.map(s=>s.execute());sql.exec("COMMIT");return data;}
    catch(e){sql.exec("ROLLBACK");throw e;}
  }} as unknown as D1Database;
  return {db,sql};
}
const PW="Synthetic passphrase";
const DAY=todayIndia();
const secret="a".repeat(64);
test("Beta API role isolation, approval, assignments, atomic ledger and retries",async()=>{
  const {db,sql}=makeDb();
  const env:Env={DB:db,AUTH_SECRET:secret,BUSINESS_NAME:"Test supplier",BUSINESS_UPI:""};
  const hash=await hashPassword(PW);
  sql.prepare("INSERT INTO users(id,name,mobile,password_hash,role,state) VALUES(?,?,?,?,?,?)").run("owner","Test owner","+919000000001",hash,"owner","active");
  sql.prepare("INSERT INTO users(id,name,mobile,password_hash,role,state) VALUES(?,?,?,?,?,?)").run("driver","Test driver","+919000000002",hash,"driver","active");
  sql.prepare("INSERT INTO users(id,name,mobile,password_hash,role,state) VALUES(?,?,?,?,?,?)").run("driver2","Other driver","+919000000003",hash,"driver","active");
  const request=async(path:string,method="GET",body?:unknown,token?:string)=>{
    const response=await app.request(path,{method,headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})},env);
    return {status:response.status,data:await response.json() as any};
  };
  const login=async(mobile:string)=>{
    const r=await request("/auth/login","POST",{mobile,password:PW,device:"synthetic-"+mobile});assert.equal(r.status,200);return r.data;
  };
  const command=async(token:string,kind:string,payload:unknown,opId=crypto.randomUUID())=>request("/commands","POST",{kind,payload,opId},token);
  const owner=(await login("9000000001")).accessToken;
  const driver=(await login("9000000002")).accessToken;
  const driver2=(await login("9000000003")).accessToken;

  const registration={name:"Test customer",mobile:"9000000004",address:"Synthetic test address",password:PW};
  assert.equal((await request("/auth/register","POST",{...registration,address:""})).status,400);
  assert.equal((await request("/auth/register","POST",{...registration,role:"owner"})).status,400);
  assert.equal((await request("/auth/register","POST",registration)).status,202);
  assert.equal((await request("/auth/register","POST",registration)).status,202);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM users WHERE mobile='+919000000004'").get()?.n,1);
  const customerSession=await login("9000000004"),customerToken=customerSession.accessToken;
  assert.equal(customerSession.user.state,"pending");
  assert.equal((await request("/customers","GET",undefined,customerToken)).status,403);
  assert.equal((await request("/registrations","GET",undefined,driver)).status,403);
  const pending=(await request("/registrations","GET",undefined,owner)).data.registrations[0];
  assert.equal((await command(driver,"registration.approve",{id:pending.id,version:pending.version})).status,403);
  assert.equal((await command(owner,"registration.approve",{id:pending.id,version:pending.version})).status,200);
  const profile=(await request("/customers","GET",undefined,customerToken)).data.customers[0];
  assert.equal(profile.rate_paise,4000);
  assert.equal((await request("/customers","GET",undefined,driver)).status,403);
  assert.equal((await command(customerToken,"customer.rate",{id:profile.id,version:profile.version,ratePaise:100})).status,403);
  const rotated=await request("/auth/refresh","POST",{refreshToken:customerSession.refreshToken});
  assert.equal(rotated.status,200);
  assert.equal((await request("/auth/refresh","POST",{refreshToken:customerSession.refreshToken})).status,401);
  const customer=rotated.data.accessToken;

  const schedule={id:profile.id,version:profile.version,qty:2,frequency:"daily",startDay:DAY,weekdays:0};
  assert.equal((await command(customer,"customer.schedule",schedule)).status,200);
  const day=encodeURIComponent(DAY);
  let list=(await request("/orders?day="+day,"GET",undefined,owner)).data.orders;
  assert.equal(list.length,1);
  let regular=list[0];assert.equal(regular.status,"confirmed");
  assert.equal((await request("/orders?day="+day,"GET",undefined,owner)).data.orders.length,1);
  assert.deepEqual((await request("/orders?day="+day,"GET",undefined,driver)).data.orders,[]);
  assert.equal((await command(owner,"order.assign",{id:regular.id,version:regular.version,driverId:"driver"})).status,200);
  regular=(await request("/orders?day="+day,"GET",undefined,driver)).data.orders[0];
  assert.equal("rate_paise" in regular,false);
  assert.equal((await request("/orders?day="+day,"GET",undefined,driver2)).data.orders.length,0);
  assert.equal((await command(driver2,"order.deliver",{id:regular.id,version:regular.version,returned:0})).status,409);
  assert.equal((await command(owner,"order.assign",{id:regular.id,version:regular.version,driverId:"driver2"})).status,200);
  assert.equal((await command(driver,"order.deliver",{id:regular.id,version:regular.version,returned:0})).status,409);
  assert.equal((await request("/sync/bootstrap?day="+day,"GET",undefined,driver)).data.orders.length,0);
  regular=(await request("/orders?day="+day,"GET",undefined,driver2)).data.orders[0];
  const before=sql.prepare("SELECT COUNT(*) AS n FROM sync_changes").get()?.n;
  const outboxBefore=sql.prepare("SELECT COUNT(*) AS n FROM notification_outbox").get()?.n;
  assert.equal((await command(driver2,"order.deliver",{id:regular.id,version:regular.version,returned:100})).status,409);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM sync_changes").get()?.n,before);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM notification_outbox").get()?.n,outboxBefore);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM entries").get()?.n,0);
  // Cancellation wins race; stale physical delivery cannot charge.
  assert.equal((await command(customer,"order.cancel",{id:regular.id,version:regular.version})).status,200);
  assert.equal((await command(driver2,"order.deliver",{id:regular.id,version:regular.version,returned:0})).status,409);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM entries").get()?.n,0);
  list=(await request("/orders?day="+day,"GET",undefined,owner)).data.orders;
  assert.equal(list.length,1);assert.equal(list[0].status,"cancelled");

  // Extra requires approval. Two same-day distinct orders are valid.
  for(let i=0;i<2;i++){
    const op=crypto.randomUUID();
    assert.equal((await command(customer,"order.extra",{customerId:profile.id,day:DAY,qty:2},op)).status,200);
    assert.equal((await command(customer,"order.extra",{customerId:profile.id,day:DAY,qty:2},op)).status,200);
  }
  list=(await request("/orders?day="+day,"GET",undefined,owner)).data.orders;
  const extras=list.filter((o:any)=>o.type==="emergency");assert.equal(extras.length,2);
  for(const extra of extras){
    assert.equal((await command(owner,"order.accept",{id:extra.id,version:extra.version})).status,200);
  }
  const all=(await request("/orders?day="+day,"GET",undefined,owner)).data.orders.filter((o:any)=>o.status==="confirmed");
  const invalidBulk=all.map((o:any,i:number)=>({kind:"order.assign",opId:crypto.randomUUID(),payload:{id:o.id,version:i===1?99:o.version,driverId:"driver"}}));
  assert.equal((await request("/orders/bulk-assign","POST",{commands:invalidBulk},owner)).status,409);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM orders WHERE status='assigned'").get()?.n,0);
  const bulkTarget={day:DAY,driverId:"driver",targets:all.map((o:any)=>({id:o.id,version:o.version}))};
  assert.equal((await command(owner,"order.bulk_assign",{...bulkTarget,targets:bulkTarget.targets.map((t:any,i:number)=>i===1?{...t,version:99}:t)})).status,409);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM orders WHERE status='assigned'").get()?.n,0);
  const bulkOp=crypto.randomUUID();
  assert.equal((await command(owner,"order.bulk_assign",bulkTarget,bulkOp)).status,200);
  assert.equal((await command(owner,"order.bulk_assign",bulkTarget,bulkOp)).status,200);
  const assigned=(await request("/orders?day="+day,"GET",undefined,driver)).data.orders;
  for(const o of assigned){
    const payload={id:o.id,version:o.version,returned:1},op=crypto.randomUUID();
    assert.equal((await command(driver,"order.deliver",payload,op)).status,200);
    assert.equal((await command(driver,"order.deliver",payload,op)).status,200);
    assert.equal((await command(customer,"order.cancel",{id:o.id,version:o.version+1})).status,409);
  }
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM entries WHERE kind='delivery'").get()?.n,2);
  assert.equal(sql.prepare("SELECT SUM(amount_paise) AS n FROM entries WHERE kind='delivery'").get()?.n,16000);
  const latest=(await request("/customers","GET",undefined,owner)).data.customers[0];
  assert.equal((await command(owner,"customer.rate",{id:latest.id,version:latest.version,ratePaise:5000})).status,200);
  const payment={customerId:profile.id,day:DAY,amountPaise:4000,mode:"upi"};
  const paymentOp=crypto.randomUUID();
  assert.equal((await command(driver,"entry.payment",payment)).status,403);
  assert.equal((await command(owner,"entry.payment",payment,paymentOp)).status,200);
  assert.equal((await command(owner,"entry.payment",payment,paymentOp)).status,200);
  assert.equal((await command(owner,"entry.payment",{...payment,amountPaise:99},paymentOp)).status,409);
  const history=(await request("/customers/"+profile.id+"/history?from="+day+"&to="+day,"GET",undefined,customer)).data;
  assert.equal(history.totals.charges_paise,16000);
  assert.equal(history.totals.payments_paise,4000);
  assert.equal(history.customer.rate_paise,5000);
  assert.equal(history.customer.held,2);
  assert.equal((await command(owner,"entry.return",{customerId:profile.id,day:DAY,returned:3})).status,409);
  assert.equal((await command(owner,"entry.return",{customerId:profile.id,day:DAY,returned:1})).status,200);

  await request("/auth/register","POST",{...registration,mobile:"9000000005"});
  const other=(await request("/registrations","GET",undefined,owner)).data.registrations[0];
  await command(owner,"registration.approve",{id:other.id,version:other.version});
  const otherToken=(await login("9000000005")).accessToken;
  assert.equal((await request("/customers/"+profile.id+"/history","GET",undefined,otherToken)).status,404);
  assert.equal((await command(otherToken,"order.extra",{customerId:profile.id,day:DAY,qty:1})).status,409);
  assert.equal((await request("/sync/bootstrap?day="+day,"GET",undefined,customer)).status,403);
  const driverSnapshot=(await request("/sync/bootstrap?day="+day,"GET",undefined,driver)).data;
  assert.equal("customers" in driverSnapshot,false);
  assert.equal("registrations" in driverSnapshot,false);
  assert.equal((await request("/auth/logout","POST",{},customer)).status,200);
  assert.equal((await request("/customers","GET",undefined,customer)).status,401);
  sql.close();
});
