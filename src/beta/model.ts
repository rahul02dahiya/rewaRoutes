export type Role="owner"|"driver"|"customer";
export type State="active"|"pending"|"disabled";
export type User={id:string;name:string;mobile:string;role:Role;state:State};
export type Session={user:User;accessToken:string;refreshToken:string};
export type OrderStatus="pending"|"confirmed"|"assigned"|"delivered"|"cancelled"|"rejected";
export type Order={
  id:string;customer_id:string;customer_name:string;address:string;mobile:string|null;
  day:string;qty:number;type:"recurring"|"emergency";status:OrderStatus;
  assigned_driver_id:string|null;version:number;
};
export type Profile={
  id:string;name:string;mobile:string|null;address:string;rate_paise:number;default_qty:number;
  opening_held:number;frequency:"none"|"daily"|"alternate"|"weekly"|"custom";start_day:string|null;
  weekdays:number;version:number;held:number;due_paise:number;
};
export type Driver={id:string;name:string};
export type Registration={id:string;name:string;mobile:string;address:string;version:number};
export type Snapshot={day:string;cursor?:number;orders:Order[];customers?:Profile[];drivers?:Driver[];registrations?:Registration[];pendingOrders?:Order[]};
type Target={id:string;version:number};
type CommandData =
  | {kind:"registration.approve"|"registration.reject"|"order.accept"|"order.reject"|"order.cancel";payload:Target}
  | {kind:"customer.rate";payload:Target&{ratePaise:number}}
  | {kind:"customer.schedule";payload:Target&{qty:number;frequency:Profile["frequency"];startDay:string|null;weekdays:number}}
  | {kind:"order.extra";payload:{customerId:string;day:string;qty:number}}
  | {kind:"order.assign";payload:Target&{driverId:string}}
  | {kind:"order.bulk_assign";payload:{day:string;driverId:string;targets:Target[]}}
  | {kind:"order.deliver";payload:Target&{returned:number}}
  | {kind:"entry.return";payload:{customerId:string;day:string;returned:number}}
  | {kind:"entry.payment";payload:{customerId:string;day:string;amountPaise:number;mode:"cash"|"upi"}}
  | {kind:"entry.void";payload:Target&{reason:string}}
  | {kind:"entry.correct_delivery";payload:Target&{reason:string;qty:number;returned:number}}
  | {kind:"entry.correct_return";payload:Target&{reason:string;returned:number}}
  | {kind:"entry.correct_payment";payload:Target&{reason:string;amountPaise:number;mode:"cash"|"upi"}};
export type Command=CommandData&{opId:string};
export type QueueItem={id:string;day:string;commands:Command[];status:"pending"|"conflict";message:string|null};
export type History={
  customer:Profile;from:string;to:string;
  entries:{id:string;order_id:string|null;day:string;kind:"delivery"|"return"|"payment";qty:number;returned:number;rate_paise:number;amount_paise:number;payment_mode:"cash"|"upi"|null;version:number;corrects_id:string|null}[];
  totals:{charges_paise:number;payments_paise:number;delivered:number;returned:number};nextOffset:number|null;
};
export const blank=(day:string):Snapshot=>({day,orders:[]});
export const todayIndia=(now=Date.now())=>new Date(now+330*60_000).toISOString().slice(0,10);
export const shiftDay=(day:string,n:number)=>new Date(Date.parse(day+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
export function monthRange(day:string,previous=false):[string,string]{
  const [y,m]=day.split("-").map(Number);
  const first=new Date(Date.UTC(y,m-(previous?2:1),1)).toISOString().slice(0,10);
  const last=new Date(Date.UTC(y,m-(previous?1:0),0)).toISOString().slice(0,10);
  return [first,last];
}
export function billRange(day:string,previous=false,notificationPeriod?:string):[string,string]{
  // Notification supplies YYYY-MM only; never trust an amount from push data.
  if(notificationPeriod&&/^\d{4}-(0[1-9]|1[0-2])$/.test(notificationPeriod)&&notificationPeriod<=day.slice(0,7))
    return monthRange(notificationPeriod+"-01");
  return monthRange(day,previous);
}
export function billSummary(totals:History["totals"]){
  return {billTotal:totals.charges_paise,payments:totals.payments_paise,periodBalance:totals.charges_paise-totals.payments_paise};
}
export const money=(paise:number)=>"₹"+(paise/100).toLocaleString("en-IN",{minimumFractionDigits:0,maximumFractionDigits:2});
export const statusLabel:Record<OrderStatus,string>={pending:"Waiting for approval",confirmed:"Confirmed",assigned:"Assigned",delivered:"Delivered",cancelled:"Cancelled",rejected:"Declined"};
export const canCancel=(order:Order)=>["pending","confirmed","assigned"].includes(order.status);
export const canDeliver=(order:Order)=>["confirmed","assigned"].includes(order.status);
export function entityPending(queue:QueueItem[],id:string){
  return queue.some(q=>q.commands.some(c=>("id" in c.payload&&c.payload.id===id)||("customerId" in c.payload&&c.payload.customerId===id)||(c.kind==="order.bulk_assign"&&c.payload.targets.some(t=>t.id===id))));
}
export function optimisticOrder(order:Order,queue:QueueItem[]){
  let view={...order},pending=false,conflict=false;
  for(const item of queue)for(const c of item.commands){
    const targets=c.kind==="order.bulk_assign"?c.payload.targets.some(t=>t.id===order.id):("id" in c.payload&&c.payload.id===order.id);
    if(!targets)continue;
    if(item.status==="conflict"){conflict=true;continue;}
    pending=true;
    if(c.kind==="order.accept")view.status="confirmed";
    if(c.kind==="order.reject")view.status="rejected";
    if(c.kind==="order.cancel")view.status="cancelled";
    if(c.kind==="order.deliver")view.status="delivered";
    if(c.kind==="order.assign"||c.kind==="order.bulk_assign"){view.status="assigned";view.assigned_driver_id=c.payload.driverId;}
  }
  return {view,pending,conflict};
}
