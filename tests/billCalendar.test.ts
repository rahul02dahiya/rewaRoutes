import { test } from "node:test";
import assert from "node:assert/strict";
import { billCalendar } from "../src/register/billCalendar";
import { blank, type Customer, type Entry } from "../src/register/model";
import { statement } from "../src/register/statement";

const entry: Entry = {
  id: "d", customer: "c", day: "2024-02-29", kind: "delivery",
  qty: 1, returned: 0, amount: 0, rate: 4000,
};
const person: Customer = {
  id: "c", name: "Example customer", mobile: "", address: "Rewa",
  start: "2024-02-01", schedule: "Daily", days: [], rate: 4000,
  qty: 1, opening: 0, active: true,
};
test("calendar contains each month and marks only dates with delivery inside range", () => {
  const entries: Entry[] = [
    entry,
    { ...entry, id: "other", customer: "other", day: "2024-03-01" },
    { ...entry, id: "p", day: "2024-03-02", kind: "payment", qty: 0, rate: 0, amount: 4000 },
    { ...entry, id: "r", day: "2024-03-03", kind: "return", qty: 0, rate: 0, returned: 1 },
    { ...entry, id: "out", day: "2024-03-11" },
  ];
  const html = statement({ ...blank(), people: [person], entries }, person, "2024-02-25", "2024-03-10");
  assert.match(html, /February 2024/);
  assert.match(html, /March 2024/);
  assert.match(html, /data-date="2024-02-29" class="delivery-day"/);
  assert.match(html, /data-date="2024-02-24" class="outside-range"/);
  assert.match(html, /data-date="2024-03-11" class="outside-range"/);
  for (const date of ["2024-03-01", "2024-03-02", "2024-03-03"]) {
    assert.ok(html.includes('data-date="' + date + '"><span>'));
  }
  assert.equal((html.match(/class="delivery-day"/g) || []).length, 1);
  assert.equal((html.match(/class="bill-month"/g) || []).length, 2);
});
test("months with no deliveries remain visible, including across year boundary", () => {
  const html = billCalendar([], "2025-12-30", "2026-02-01", false);
  assert.match(html, /December 2025/);
  assert.match(html, /January 2026/);
  assert.match(html, /February 2026/);
  assert.equal((html.match(/class="bill-month"/g) || []).length, 3);
  assert.doesNotMatch(html, /class="delivery-day"/);
  assert.doesNotMatch(html, /data-date="2026-02-29"/);
});
test("Hindi calendar has localized heading and weekdays", () => {
  const html = billCalendar([entry], "2024-02-01", "2024-02-29", true);
  assert.match(html, /डिलीवरी कैलेंडर/);
  assert.match(html, /रवि/);
  assert.match(html, /data-date="2024-02-29" class="delivery-day"/);
});
test("bill puts amount due first and labels older and new payments without inventing dates", () => {
  const oldPaid: Entry = { ...entry, day: "2024-02-20", legacyPayment: "paid" };
  const newDelivery: Entry = { ...entry, id: "new" };
  const payment: Entry = { ...entry, id: "payment", day: "2024-03-02", kind: "payment", qty: 0, returned: 0, rate: 0, amount: 1000 };
  const html = statement({
    ...blank(), people: [person], entries: [oldPaid, newDelivery, payment],
  }, { ...person, mobile: "", address: "0000000000" }, "2024-02-01", "2024-03-03");
  assert.match(html, /Amount due<\/span><strong>₹30/);
  assert.ok(html.indexOf("Amount due<") < html.indexOf("Delivery calendar<"));
  assert.match(html, /Already paid<\/span><strong>− ₹40/);
  assert.match(html, /2 Mar 2024<small>Payment<\/small>/);
  assert.match(html, /₹40<small>Already paid<\/small>/);
  assert.doesNotMatch(html, /Legacy settled|0000000000/);
  assert.match(html, /payment dates/);
});

test("mobile bill preview is derived from same bill without changing payment content", async () => {
  const { previewBill } = await import("../src/register/billPreview");
  const original = statement({ ...blank(), people: [person], entries: [entry] }, person, "2024-02-01", "2024-02-29");
  const preview = previewBill(original);
  assert.match(preview, /name="viewport"/);
  assert.match(preview, /@media screen/);
  assert.match(preview, /Amount due<\/span><strong>₹40/);
  assert.match(preview, /data-date="2024-02-29" class="delivery-day"/);
  assert.doesNotMatch(original, /name="viewport"/);
});
