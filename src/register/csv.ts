import Papa from "papaparse";
import { paise, type Book, type Customer } from "./model";
export const columns = [
  "Name",
  "Mobile",
  "Address",
  "Campers per delivery",
  "Price per camper",
  "Campers with customer",
];
export function csv(data: Book) {
  const held = new Map(data.people.map((c) => [c.id, c.opening]));
  for (const e of data.entries)
    held.set(e.customer, held.get(e.customer)! + e.qty - e.returned);
  return (
    "\ufeff" +
    Papa.unparse(
      [
        columns,
        ...data.people
          .filter((p) => p.active)
          .map((p) => [
            p.name.trim(),
            p.mobile,
            p.address.trim(),
            p.qty,
            p.rate / 100,
            held.get(p.id),
          ]),
      ],
      { quotes: true, escapeFormulae: true },
    )
  );
}
export function readCustomers(text: string, existing: Customer[]) {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    delimiter: ",",
    skipEmptyLines: "greedy",
  });
  const [header, ...rows] = parsed.data;
  if (
    parsed.errors.length ||
    header?.map((v) => v.trim().toLowerCase()).join("|") !==
      columns.join("|").toLowerCase()
  )
    throw Error("csv");
  const seen = new Set(existing.map((p) => p.mobile).filter(Boolean));
  let duplicates = 0;
  const bad: number[] = [],
    ready: Pick<
      Customer,
      "name" | "mobile" | "address" | "qty" | "rate" | "opening"
    >[] = [];
  rows.forEach((row, i) => {
    const [name, mobile, address, qty, price, opening] = row.map((x) =>
      x.trim(),
    );
    if (
      row.length !== 6 ||
      !name ||
      name.length > 120 ||
      address.length > 300 ||
      (mobile !== "" && !/^\d{10}$/.test(mobile)) ||
      !/^[1-9]\d{0,4}$/.test(qty) ||
      !/^\d{0,5}$/.test(opening) ||
      !/^\d{1,7}(\.\d{1,2})?$/.test(price)
    ) {
      bad.push(i + 2);
      return;
    }
    if (mobile && seen.has(mobile)) {
      duplicates++;
      return;
    }
    if (mobile) seen.add(mobile);
    ready.push({
      name,
      mobile,
      address,
      qty: +qty,
      rate: paise(price),
      opening: +opening,
    });
  });
  return { duplicates, bad, ready };
}
