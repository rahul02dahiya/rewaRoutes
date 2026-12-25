import Papa from "papaparse";
import { checkBook, dayInIndia, paise, type Book, type Customer, type Entry } from "./model";

const columns = [
  "Table", "ID", "Name", "Mobile", "Address", "Frequency", "DefaultQty",
  "Price", "IsActive", "DeliveryID", "DeliveryDate", "DeliveredQty",
  "ReturnedQty", "PaymentStatus",
];
const count = (v: string, min = 0) => {
  if (!/^\d+(?:\.0+)?$/.test(v) || !Number.isSafeInteger(+v) || +v < min || +v > 99999)
    throw Error("invalid quantity");
  return +v;
};
const legacyId = (prefix: string, v: string) => {
  if (!/^\d{1,60}$/.test(v)) throw Error("invalid ID");
  return prefix + v;
};

/** Parse the original combined export, with no writes or discarded data rows. */
export function readLegacy(text: string, existing: Book, today = dayInIndia()) {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    delimiter: ",", skipEmptyLines: "greedy",
  });
  const [header, ...rows] = parsed.data;
  if (parsed.errors.length || header?.map((v) => v.trim()).join("|") !== columns.join("|") || !rows.length)
    throw Error("Choose the original CSV exported by the old app.");
  const customers = new Map<string, Customer>();
  const deliveries: Entry[] = [];
  const firstDay = new Map<string, string>();
  let missing = 0, weekly = 0, paid = 0;
  for (const [i, raw] of rows.entries()) {
    try {
      if (raw.length !== columns.length) throw Error("wrong number of fields");
      const [table, id, name, mobile, address, frequency, qty, price, active,
        deliveryId, date, delivered, returned, payment] = raw.map((v) => v.trim());
      const customer = legacyId("legacy-c-", id);
      if (table === "Customer") {
        if (customers.has(customer)) throw Error("duplicate customer ID");
        if (!["Daily", "Alternate", "Weekly"].includes(frequency) || !["0", "1"].includes(active))
          throw Error("unknown frequency or active status");
        const phone = /^0+$/.test(mobile) ? "" : mobile;
        if (phone && !/^\d{10}$/.test(phone)) throw Error("invalid phone");
        if (!phone) missing++;
        if (frequency === "Weekly") weekly++;
        customers.set(customer, {
          id: customer, name, mobile: phone, address, schedule: frequency as Customer["schedule"],
          start: today, days: [], active: active === "1", qty: count(qty, 1),
          rate: paise(price), opening: 0,
        });
      } else if (table === "Delivery") {
        if (payment !== "paid" && payment !== "unpaid") throw Error("unknown payment status");
        const n = count(delivered, 1);
        deliveries.push({
          id: legacyId("legacy-d-", deliveryId), customer, day: date,
          kind: "delivery", qty: n, returned: count(returned),
          rate: paise(price), amount: 0, legacyPayment: payment,
        });
        if (payment === "paid") paid++;
        if (!firstDay.has(customer) || date < firstDay.get(customer)!) firstDay.set(customer, date);
      } else throw Error("unknown row type");
    } catch (err) {
      throw Error("Row " + (i + 2) + ": " + (err instanceof Error ? err.message : "invalid data"));
    }
  }
  if (!customers.size) throw Error("no customers");
  for (const e of deliveries) if (!customers.has(e.customer)) throw Error("delivery has no customer");
  const people = [...customers.values()].map((c) => ({
    ...c, start: firstDay.get(c.id) ?? c.start,
  }));
  // Reject any conflict, including replay of an already imported export; never silently merge rows.
  const next = checkBook({
    ...existing, people: [...existing.people, ...people], entries: [...existing.entries, ...deliveries],
  });
  return {
    next, customers: people.length, active: people.filter((c) => c.active).length,
    deliveries: deliveries.length, missing, weekly, paid,
    delivered: deliveries.reduce((n, e) => n + e.qty, 0),
    returned: deliveries.reduce((n, e) => n + e.returned, 0),
    settled: deliveries.reduce((n, e) => n + (e.legacyPayment === "paid" ? e.qty * e.rate : 0), 0),
  };
}
