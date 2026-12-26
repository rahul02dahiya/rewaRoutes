// Runs only local Wrangler, on loopback, with a fresh temp D1 database and
// synthetic accounts. No Cloudflare auth, FCM calls, deployment or network
// services are required. The real Worker receives ordinary HTTP requests.
import assert from "node:assert/strict";
import { mkdtempSync,rmSync,writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn,spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { hashPassword } from "../src/crypto";
import { todayIndia } from "../src/queries";

const cwd=fileURLToPath(new URL("..",import.meta.url)),wrangler=join(cwd,"node_modules",".bin","wrangler");
const temp=mkdtempSync(join(tmpdir(),"rewa-beta-http-")),persist=join(temp,"d1"),seed=join(temp,"synthetic.sql");
const env={...process.env,CI:"true",WRANGLER_SEND_METRICS:"false"};
// Delete credential environment variables if someone runs this locally.
for(const key of ["CLOUDFLARE_API_TOKEN","CLOUDFLARE_API_KEY","CF_API_TOKEN","CF_API_KEY","CLOUDFLARE_EMAIL","CF_EMAIL","FCM_SERVICE_ACCOUNT_JSON","FCM_ENABLED"])delete (env as Record<string,string|undefined>)[key];
const PASSWORD="Synthetic test password";
const day=todayIndia();
const [year,month]=day.split("-").map(Number);
const first=new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,10);
const last=new Date(Date.UTC(year,month-1,0)).toISOString().slice(0,10);
const port=18792,origin="http://127.0.0.1:"+port;
const q=(s:string)=>"'"+s.replaceAll("'","''")+"'";
function local(args:string[]){
  const result=spawnSync(wrangler,args,{cwd,env,stdio:"inherit",timeout:90_000});
  if(result.error||result.status!==0)throw new Error("Local Wrangler command failed: "+args.slice(0,3).join(" "));
}
let worker:ReturnType<typeof spawn>|undefined,exitCode:number|null=null;
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
type Reply={status:number;data:any};
async function request(path:string,method="GET",body?:unknown,token?:string):Promise<Reply>{
  const response=await fetch(origin+path,{method,headers:{
    "Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})
  },...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15_000)});
  const data=await response.json().catch(()=>null);
  return {status:response.status,data};
}
function expect(reply:Reply,status:number,label:string){assert.equal(reply.status,status,label+" failed ("+(reply.data?.code??"no response code")+")");}
async function login(mobile:string){
  const response=await request("/auth/login","POST",{mobile,password:PASSWORD,device:"ci-synthetic-"+mobile});
  expect(response,200,"login");return response.data;
}
async function command(token:string,kind:string,payload:unknown,opId=crypto.randomUUID()){
  return request("/commands","POST",{opId,kind,payload},token);
}
try{
  const hash=await hashPassword(PASSWORD);
  local(["d1","migrations","apply","rewaroutes-beta-local","--local","--persist-to",persist]);
  // Seed only independent fixture accounts and one prior-calendar-month ledger.
  writeFileSync(seed,`
    INSERT INTO users(id,name,mobile,password_hash,role,state) VALUES('ci-owner','Synthetic owner','+919000000091',${q(hash)},'owner','active');
    INSERT INTO users(id,name,mobile,password_hash,role,state) VALUES('ci-driver','Synthetic driver','+919000000092',${q(hash)},'driver','active');
    INSERT INTO users(id,name,mobile,password_hash,role,state) VALUES('ci-old-customer','Synthetic previous month customer','+919000000093',${q(hash)},'customer','active');
    INSERT INTO customers(id,user_id,name,mobile,address,active) VALUES('ci-old-profile','ci-old-customer','Synthetic previous month customer','+919000000093','Fictional address',1);
    INSERT INTO orders(id,customer_id,day,qty,type,status,created_by,delivered_by) VALUES('ci-old-order','ci-old-profile',${q(last)},3,'emergency','delivered','ci-owner','ci-owner');
    INSERT INTO entries(id,customer_id,order_id,day,kind,qty,returned,rate_paise,amount_paise,recorded_by) VALUES('ci-old-delivery','ci-old-profile','ci-old-order',${q(last)},'delivery',3,1,4000,12000,'ci-owner');
    INSERT INTO entries(id,customer_id,day,kind,amount_paise,payment_mode,recorded_by) VALUES('ci-old-payment','ci-old-profile',${q(last)},'payment',3000,'cash','ci-owner');
  `,{mode:0o600});
  local(["d1","execute","rewaroutes-beta-local","--local","--persist-to",persist,"--file",seed]);
  worker=spawn(wrangler,["dev","--local","--persist-to",persist,"--ip","127.0.0.1","--port",String(port),
    "--var","AUTH_SECRET:"+randomBytes(32).toString("hex"),"--var","FCM_ENABLED:false"],{cwd,env,stdio:["ignore","inherit","inherit"]});
  worker.on("exit",code=>{exitCode=code??1;});
  worker.on("error",()=>{exitCode=1;});
  let ready=false;
  for(let i=0;i<80;i++){
    if(exitCode!==null)throw new Error("Local Worker exited before HTTP smoke (code "+exitCode+")");
    try{const r=await request("/health");if(r.status===200&&r.data?.ok){ready=true;break;}}catch{}
    await pause(500);
  }
  assert.ok(ready,"Local Worker did not respond on loopback");
  const owner=(await login("9000000091")).accessToken,driver=(await login("9000000092")).accessToken;
  const oldCustomer=(await login("9000000093")).accessToken;
  const billPath="/customers/ci-old-profile/history?from="+first+"&to="+last;
  let bill=await request(billPath,"GET",undefined,oldCustomer);
  expect(bill,200,"prior month bill");assert.equal(bill.data.totals.charges_paise,12000);assert.equal(bill.data.totals.payments_paise,3000);
  expect(await command(owner,"entry.payment",{customerId:"ci-old-profile",day,amountPaise:1000,mode:"upi"}),200,"payment this month");
  bill=await request(billPath,"GET",undefined,oldCustomer);
  assert.equal(bill.data.totals.charges_paise,12000);assert.equal(bill.data.totals.payments_paise,3000);
  assert.equal(bill.data.customer.due_paise,8000);
  expect(await command(owner,"entry.correct_delivery",{id:"ci-old-delivery",version:1,qty:4,returned:1,reason:"Fixture count verified"}),200,"prior bill correction");
  bill=await request(billPath,"GET",undefined,oldCustomer);
  assert.equal(bill.data.totals.charges_paise,16000);assert.equal(bill.data.totals.payments_paise,3000);

  expect(await request("/auth/register","POST",{name:"Synthetic new",mobile:"9000000094",address:"Fictional address",password:PASSWORD}),202,"register");
  const pendingSession=await login("9000000094");assert.equal(pendingSession.user.state,"pending");
  expect(await request("/customers","GET",undefined,pendingSession.accessToken),403,"pending isolation");
  const pending=(await request("/registrations","GET",undefined,owner)).data.registrations[0];
  expect(await command(owner,"registration.approve",{id:pending.id,version:pending.version}),200,"approve");
  const session=await request("/auth/refresh","POST",{refreshToken:pendingSession.refreshToken});
  expect(session,200,"refresh");assert.equal(session.data.user.state,"active");
  const customer=session.data.accessToken,profile=(await request("/customers","GET",undefined,customer)).data.customers[0];
  expect(await request(billPath,"GET",undefined,customer),404,"cross-account denial");
  const orderId=crypto.randomUUID();
  expect(await command(customer,"order.extra",{customerId:profile.id,day,qty:2},orderId),200,"extra order");
  expect(await command(owner,"order.accept",{id:orderId,version:1}),200,"accept order");
  expect(await command(owner,"order.assign",{id:orderId,version:2,driverId:"ci-driver"}),200,"assign order");
  const driverOrders=await request("/orders?day="+day,"GET",undefined,driver);
  expect(driverOrders,200,"driver orders");assert.equal(driverOrders.data.orders.length,1);
  assert.equal("rate_paise" in driverOrders.data.orders[0],false);
  const deliveryOp=crypto.randomUUID(),delivery={id:orderId,version:3,returned:1};
  expect(await command(driver,"order.deliver",delivery,deliveryOp),200,"delivery");
  expect(await command(driver,"order.deliver",delivery,deliveryOp),200,"idempotent delivery");
  expect(await command(customer,"order.cancel",{id:orderId,version:3}),409,"delivered cancellation rejection");
  expect(await command(driver,"entry.payment",{customerId:profile.id,day,amountPaise:4000,mode:"cash"}),403,"driver payment denial");
  const newBill=await request("/customers/"+profile.id+"/history?from="+day+"&to="+day,"GET",undefined,customer);
  expect(newBill,200,"customer bill");assert.equal(newBill.data.totals.charges_paise,8000);assert.equal(newBill.data.entries.length,1);
  console.log("PASS: genuine loopback HTTP through Wrangler/Workerd with real local D1: registration, approval, sessions, role isolation, delivery replay, cancellation, prior-month bill/payment/correction and current balance.");
}finally{
  if(worker&&exitCode===null){
    worker.kill("SIGTERM");
    await Promise.race([new Promise(resolve=>worker?.once("exit",resolve)),pause(3000)]);
    if(exitCode===null)worker.kill("SIGKILL");
  }
  rmSync(temp,{recursive:true,force:true});
}
