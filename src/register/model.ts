import { z } from "zod";
const date = z.iso.date(),
  id = z.string().min(1).max(80),
  count = z.int().min(0).max(99999),
  money = z.int().min(0).max(999999999);
const customer = z
  .object({
    id,
    name: z.string().trim().min(1).max(120),
    mobile: z.string().regex(/^(\d{10})?$/),
    address: z.string().max(300),
    start: date,
    schedule: z.enum(["Daily", "Alternate", "Weekly", "Custom"]),
    days: z.array(z.int().min(0).max(6)).max(7),
    rate: money,
    qty: count.min(1),
    opening: count,
    active: z.boolean(),
  })
  .refine((c) => c.schedule !== "Custom" || c.days.length > 0);
const entry = z
  .object({
    id,
    customer: id,
    day: date,
    kind: z.enum(["delivery", "return", "payment"]),
    qty: count,
    returned: count,
    rate: money,
    amount: money,
    corrected: z.boolean().optional(),
    legacyPayment: z.enum(["paid", "unpaid"]).optional(),
  })
  .refine((e) => !e.legacyPayment || e.kind === "delivery")
  .refine((e) =>
    e.kind === "delivery"
      ? e.qty > 0 && !e.amount
      : e.kind === "payment"
        ? e.amount > 0 && !e.qty && !e.rate && !e.returned
        : e.returned > 0 && !e.amount && !e.rate && !e.qty,
  );
const schema = z.object({
  people: z.array(customer),
  entries: z.array(entry),
  hi: z.boolean(),
  business: z.string().max(120),
  phone: z.string().regex(/^(\d{10})?$/),
});
export type Customer = z.infer<typeof customer>;
export type Entry = z.infer<typeof entry>;
export type Book = z.infer<typeof schema>;
export const blank = (): Book => ({
  people: [],
  entries: [],
  hi: false,
  business: "Rewa Routes",
  phone: "",
});
export const dayInIndia = (d = new Date()) =>
  new Date(+d + 330 * 60000).toISOString().slice(0, 10);
export const shift = (d: string, n: number) =>
  new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
export const first = (d: string) => d.slice(0, 7) + "-01";
export function scheduled(c: Customer, day: string) {
  if (!c.active || day < c.start) return false;
  const gap = (Date.parse(day) - Date.parse(c.start)) / 86400000;
  return (
    c.schedule === "Daily" ||
    (c.schedule === "Weekly" && gap % 7 === 0) ||
    (c.schedule === "Alternate" && gap % 2 === 0) ||
    (c.schedule === "Custom" && c.days.includes(new Date(day).getUTCDay()))
  );
}
export function paise(value: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value.trim())) throw Error("money");
  return Math.round(Number(value) * 100);
}
export const rs = (value: number) =>
  "₹" +
  (Math.abs(value) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: value % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
export function summary(
  person: Customer,
  entries: Entry[],
  from: string,
  to: string,
) {
  let opening = 0,
    charge = 0,
    qty = 0,
    paid = 0,
    legacySettled = 0,
    legacyHistory = false,
    held = person.opening;
  const rows: Entry[] = [];
  for (const e of entries) {
    if (e.customer !== person.id || e.day > to) continue;
    held += e.qty - e.returned;
    const settled = e.legacyPayment === "paid" ? e.qty * e.rate : 0;
    if (e.legacyPayment) legacyHistory = true;
    if (e.day < from) {
      opening += e.qty * e.rate - e.amount - settled;
      continue;
    }
    rows.push(e);
    charge += e.qty * e.rate;
    qty += e.qty;
    paid += e.amount;
    legacySettled += settled;
  }
  rows.sort((a, b) => a.day.localeCompare(b.day));
  return {
    opening,
    charge,
    paid,
    legacySettled,
    legacyHistory,
    qty,
    held,
    rows,
    balance: opening + charge - paid - legacySettled,
  };
}
export function checkBook(input: unknown): Book {
  const data = schema.parse(input);
  const ids = new Set(data.people.map((c) => c.id));
  const phones = data.people.map((p) => p.mobile).filter(Boolean);
  if (
    ids.size !== data.people.length ||
    new Set(phones).size !== phones.length ||
    new Set(data.entries.map((e) => e.id)).size !== data.entries.length
  )
    throw Error("duplicate");
  const groups = new Map<string, Map<string, { qty: number; back: number }>>();
  for (const e of data.entries) {
    if (!ids.has(e.customer)) throw Error("customer");
    let days = groups.get(e.customer);
    if (!days) {
      days = new Map();
      groups.set(e.customer, days);
    }
    const record = days.get(e.day) || { qty: 0, back: 0 };
    if (record.qty && e.qty) throw Error("duplicate");
    record.qty += e.qty;
    record.back += e.returned;
    days.set(e.day, record);
  }
  for (const c of data.people) {
    let n = c.opening;
    const days = groups.get(c.id);
    if (days)
      for (const d of [...days.keys()].sort()) {
        const x = days.get(d)!;
        n += x.qty - x.back;
        if (n < 0) throw Error("returns");
      }
  }
  return data;
}
