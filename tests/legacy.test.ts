import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readLegacy } from "../src/register/legacy";
import { blank, checkBook, summary } from "../src/register/model";
import { encodeBackup, decodeBackup } from "../src/register/snapshot";
import { csv, readCustomers } from "../src/register/csv";
const day = "2026-12-25";
const header = "Table,ID,Name,Mobile,Address,Frequency,DefaultQty,Price,IsActive,DeliveryID,DeliveryDate,DeliveredQty,ReturnedQty,PaymentStatus";
const source = [
  header,
  'Customer,1,Example,0000000000,"Road, Rewa",Daily,1,40,1,,,,,',
  "Customer,2,Other,0000000000,,Weekly,2,35,0,,,,,",
  "Delivery,1,Example,0000000000,, , ,35,,12,2026-11-01,2,1,paid",
  "Delivery,1,Example,0000000000,, , ,40,,13,2026-11-02,1,1,unpaid",
].join("\n");
test("legacy imports all rows, blank phones, archive status, per-row prices and paid flags", async () => {
  const x = readLegacy(source, blank(), day);
  assert.deepEqual([x.customers, x.active, x.deliveries, x.missing, x.paid, x.weekly], [2, 1, 2, 2, 1, 1]);
  assert.deepEqual(x.next.people.map(p => p.mobile), ["", ""]);
  assert.equal(x.next.people[0].start, "2026-11-01");
  assert.equal(x.next.people[1].active, false);
  const s = summary(x.next.people[0], x.next.entries, "2026-11-01", day);
  assert.deepEqual([s.charge, s.paid, s.legacySettled, s.balance, s.held], [11000, 0, 7000, 4000, 1]);
  assert.equal(summary(x.next.people[0], x.next.entries, "2026-12-01", day).opening, 4000);
  const hash = async (v: string) => createHash("sha256").update(v).digest("hex");
  const raw = await encodeBackup(x.next, 1, hash);
  assert.equal(JSON.parse(JSON.parse(raw).payload).schema, 2);
  assert.deepEqual((await decodeBackup(raw, hash)).book, x.next);
  assert.equal(readCustomers(csv(x.next), []).ready.length, 1);
});
test("legacy refuses replay, invalid records and orphans without changing existing data", () => {
  const original = blank();
  const data = readLegacy(source, original, day).next;
  assert.deepEqual(original, blank());
  assert.throws(() => readLegacy(source, data, day), /duplicate/);
  assert.throws(() => readLegacy(source.replace("Delivery,1", "Delivery,99"), original, day), /no customer/);
  assert.throws(() => readLegacy(source.replace(",paid", ",unknown"), original, day), /payment status/);
  assert.throws(() => checkBook({ ...data, entries: [...data.entries, { ...data.entries[0], id: "new" }] }), /duplicate/);
});
