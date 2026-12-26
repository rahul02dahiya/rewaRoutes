import { test } from "node:test";
import assert from "node:assert/strict";
import { billRange,billSummary,entityPending,monthRange,optimisticOrder,todayIndia,type Order,type QueueItem } from "../src/beta/model";
import { BetaClient,type Me } from "../src/beta/client";
import type { Session } from "../src/beta/model";
const order:Order={id:"order-1",customer_id:"customer-1",day:"2026-12-26",customer_name:"Fictional",address:"Test address",mobile:null,qty:2,type:"recurring",status:"confirmed",assigned_driver_id:null,version:1};
test("offline UI projects a durable pending operation without changing server state or treating conflicts as delivered",()=>{
  const pending:QueueItem={id:"op",day:order.day,status:"pending",message:null,commands:[{opId:"test",kind:"order.deliver",payload:{id:order.id,version:1,returned:0}}]};
  assert.equal(entityPending([pending],order.id),true);
  assert.equal(optimisticOrder(order,[pending]).view.status,"delivered");
  assert.equal(optimisticOrder(order,[pending]).pending,true);
  assert.equal(order.status,"confirmed");
  assert.equal(optimisticOrder(order,[{...pending,status:"conflict"}]).view.status,"confirmed");
  assert.equal(optimisticOrder(order,[{...pending,status:"conflict"}]).conflict,true);
  const bulk:QueueItem={...pending,commands:[{opId:"test",kind:"order.bulk_assign",payload:{day:order.day,driverId:"driver",targets:[{id:order.id,version:1}]}}]};
  assert.equal(entityPending([bulk],order.id),true);
  assert.equal(optimisticOrder(order,[bulk]).view.assigned_driver_id,"driver");
  assert.equal(optimisticOrder({...order,id:"another"},[bulk]).pending,false);
});
test("month ranges have correct leap-year and December/January boundaries in IST",()=>{
  assert.deepEqual(monthRange("2024-03-01",true),["2024-02-01","2024-02-29"]);
  assert.deepEqual(monthRange("2027-01-04",true),["2026-12-01","2026-12-31"]);
  assert.equal(todayIndia(Date.parse("2026-12-31T18:30:00Z")),"2027-01-01");
});
test("parallel unauthorized requests share one refresh and preserve the new session",async()=>{
  const old=global.fetch, user={id:"u",name:"Fictional",mobile:"+919000000001",role:"customer" as const,state:"active" as const};
  const first:Session={user,accessToken:"old",refreshToken:"first"},next:Session={user,accessToken:"new",refreshToken:"second"};
  let refreshed=0;const persisted:(Session|null)[]=[];
  global.fetch=async(input,init)=>{
    const path=String(input);
    if(path.endsWith("/auth/refresh")){refreshed++;return Response.json(next);}
    const token=(init?.headers as Record<string,string>)?.Authorization;
    if(token==="Bearer old")return Response.json({code:"session_expired",message:"Sign in again"},{status:401});
    assert.equal(token,"Bearer new");return Response.json({user,business:{name:"Test",upi:""}} satisfies Me);
  };
  try{
    const client=new BetaClient("https://example.test",async value=>{persisted.push(value);});
    client.restore(first);
    const [a,b]=await Promise.all([client.request<Me>("/me"),client.request<Me>("/me")]);
    assert.equal(a.user.id,"u");assert.equal(b.user.id,"u");
    assert.equal(refreshed,1);assert.equal(persisted.length,1);assert.equal(client.session?.refreshToken,"second");
    await client.clear();assert.equal(persisted.at(-1),null);assert.equal(client.session,null);
  }finally{global.fetch=old;}
});

test("bill notification opens the actual notified month and separates total bill from other balances",()=>{
  assert.deepEqual(billRange("2027-03-05",true,"2026-12"),["2026-12-01","2026-12-31"]);
  assert.deepEqual(billRange("2027-03-05",true,"not-a-month"),["2027-02-01","2027-02-28"]);
  assert.deepEqual(billSummary({charges_paise:16000,payments_paise:3000,delivered:4,returned:1}),
    {billTotal:16000,payments:3000,periodBalance:13000});
});
