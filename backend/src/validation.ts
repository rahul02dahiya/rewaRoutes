import { z } from "zod";
export const name = z.string().trim().min(2).max(100);
export const mobile = z.string().trim().transform(s => s.replace(/[\s()-]/g,"").replace(/^(?:\+91|91)(?=[6-9]\d{9}$)/,""))
  .pipe(z.string().regex(/^[6-9]\d{9}$/)).transform(s => "+91"+s);
export const password = z.string().min(12).max(128);
export const registration = z.object({name,mobile,address:z.string().trim().min(5).max(300),password}).strict();
export const login = z.object({mobile,password:z.string().min(1).max(128),device:z.string().trim().min(1).max(100)}).strict();
export const refresh = z.object({refreshToken:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
export const id = z.string().min(1).max(128).regex(/^[a-zA-Z0-9:_-]+$/);
export const version = z.number().int().positive();
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => {
  const n=Date.parse(s+"T00:00:00Z");return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s;
},"Choose a valid date");
const qty=z.number().int().min(1).max(1000);
const returned=z.number().int().min(0).max(1000);
const base=z.object({opId:z.string().uuid()});
const tagged=(kind: string, payload: z.ZodType) => base.extend({kind:z.literal(kind),payload}).strict();
const target=z.object({id,version}).strict();
const correction=target.extend({reason:z.string().trim().min(3).max(300)}).strict();
export const command=z.union([
 tagged("registration.approve",target),tagged("registration.reject",target),
 tagged("customer.rate",target.extend({ratePaise:z.number().int().min(0).max(10000000)}).strict()),
 tagged("customer.schedule",target.extend({qty,frequency:z.enum(["none","daily","alternate","weekly","custom"]),startDay:day.nullable(),weekdays:z.number().int().min(0).max(127)}).strict().refine(v => v.frequency==="none" || (!!v.startDay && (v.frequency!=="custom" || v.weekdays>0)))),
 tagged("order.extra",z.object({customerId:id,day,qty}).strict()),
 tagged("order.accept",target),tagged("order.reject",target),tagged("order.cancel",target),
 tagged("order.assign",target.extend({driverId:id}).strict()),
 tagged("order.bulk_assign",z.object({driverId:id,day,targets:z.array(target).min(1).max(200).refine(v=>new Set(v.map(t=>t.id)).size===v.length)}).strict()),
 tagged("order.deliver",target.extend({returned}).strict()),
 tagged("entry.return",z.object({customerId:id,day,returned:returned.min(1)}).strict()),
 tagged("entry.payment",z.object({customerId:id,day,amountPaise:z.number().int().min(1).max(1000000000),mode:z.enum(["cash","upi"])}).strict()),
 tagged("entry.void",correction),
 tagged("entry.correct_delivery",correction.extend({qty,returned}).strict()),
 tagged("entry.correct_return",correction.extend({returned:returned.min(1)}).strict()),
 tagged("entry.correct_payment",correction.extend({amountPaise:z.number().int().min(1).max(1000000000),mode:z.enum(["cash","upi"])}).strict())
]);
export type Command = z.infer<typeof command>;
