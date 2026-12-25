import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { Register } from "../src/register/storage";
import {
  summary,
  scheduled,
  checkBook,
  blank,
  type Customer,
  type Entry,
  dayInIndia,
  paise,
} from "../src/register/model";
import { csv, readCustomers } from "../src/register/csv";
import { statement } from "../src/register/statement";
import {
  encodeBackup,
  decodeBackup,
  chooseUpload,
  prune,
} from "../src/register/snapshot";
import { createHash } from "node:crypto";

function open() {
  const db = new DatabaseSync(":memory:");
  const sql = {
    execSync: (s: string) => db.exec(s),
    runSync: (s: string, ...v: (string | number)[]) => db.prepare(s).run(...v),
    getAllSync: <T>(s: string) => db.prepare(s).all() as T[],
  };
  return { sql, db, reg: new Register(sql) };
}
const date = "2026-12-21";

test("restored data and Drive revision commit together or roll back together", () => {
  const { reg, db } = open();
  reg.save(book, 0);
  reg.setDrive({ head: "before", saved: 1 });
  db.exec(
    "CREATE TRIGGER fail_meta BEFORE INSERT ON meta WHEN NEW.k='drive' BEGIN SELECT RAISE(ABORT,'fail'); END",
  );
  assert.throws(() => reg.restore(blank(), 1, { head: "new", saved: -1 }));
  assert.equal(reg.rev(), 1);
  assert.deepEqual(reg.load(), book);
  assert.equal(reg.recovery(), null);
  db.exec("DROP TRIGGER fail_meta");
  reg.restore(blank(), 1, { head: "new", saved: -1 });
  assert.deepEqual(JSON.parse(reg.get("drive")!), { head: "new", saved: -1 });
  assert.deepEqual(reg.recovery(), book);
});

test("partial or unsupported backup files cannot become the active register", async () => {
  await assert.rejects(decodeBackup("null", hash), /corrupt/);
  const payload = JSON.stringify({ schema: 999, revision: 1, book });
  await assert.rejects(
    decodeBackup(
      JSON.stringify({ payload, checksum: await hash(payload) }),
      hash,
    ),
    /unsupported/,
  );
});
const p: Customer = {
  id: "1",
  name: "राम & Co",
  address: "House 2, Rewa",
  mobile: "9999999999",
  start: date,
  days: [],
  schedule: "Daily",
  rate: 4000,
  qty: 2,
  opening: 0,
  active: true,
};
const e: Entry = {
  id: "d",
  customer: p.id,
  day: date,
  kind: "delivery",
  qty: 2,
  returned: 0,
  rate: 4000,
  amount: 0,
};
const payment: Entry = {
  ...e,
  id: "p",
  qty: 0,
  rate: 0,
  kind: "payment",
  amount: 5000,
};
const book = { ...blank(), people: [p], entries: [e, payment] };
test("clean launch, transaction, persisted revision, duplicate protection and undo", () => {
  const { sql, reg } = open();
  assert.deepEqual(reg.load(), blank());
  reg.save(book, 0);
  assert.equal(new Register(sql).load().people.length, 1);
  assert.equal(reg.rev(), 1);
  assert.throws(() =>
    reg.save({ ...book, entries: [e, { ...e, id: "2" }] }, 1),
  );
  assert.throws(() => reg.save(blank(), 0));
  assert.deepEqual(reg.load(), book);
  reg.save(blank(), 1);
  assert.deepEqual(reg.load(), blank());
});
test("two at 40, 50 paid, later rate change and next month", () => {
  const x = summary({ ...p, rate: 6000 }, book.entries, "2026-12-01", date);
  assert.deepEqual(
    [x.charge, x.paid, x.balance, x.held],
    [8000, 5000, 3000, 2],
  );
  assert.equal(
    summary(p, book.entries, "2027-01-01", "2027-01-31").opening,
    3000,
  );
  assert.equal(
    summary(p, [e, { ...payment, amount: 9500 }], date, date).balance,
    -1500,
  );
  assert.equal(paise("2.07"), 207);
  assert.throws(() => paise("2.777"));
});
test("independent returns, multiple per day, negative history prevented", () => {
  const ret: Entry = {
    ...e,
    id: "r",
    kind: "return",
    qty: 0,
    rate: 0,
    returned: 2,
    day: "2026-12-23",
  };
  const entries = [
    e,
    { ...e, id: "d2", day: "2026-12-22", qty: 3 },
    ret,
    { ...ret, id: "r2" },
  ];
  checkBook({ ...book, entries });
  const x = summary(p, entries, date, ret.day);
  assert.equal(x.charge, 20000);
  assert.equal(x.held, 1);
  assert.throws(() =>
    checkBook({ ...book, entries: [ret, { ...e, day: "2026-12-24" }] }),
  );
  assert.throws(() =>
    checkBook({ ...book, entries: [{ ...ret, customer: "missing" }] }),
  );
});
test("India midnight and schedules", () => {
  assert.equal(dayInIndia(new Date("2026-12-20T18:31Z")), date);
  assert(!scheduled(p, "2026-12-20"));
  assert(!scheduled({ ...p, schedule: "Alternate" }, "2026-12-22"));
  assert(scheduled({ ...p, schedule: "Weekly" }, "2026-12-28"));
  assert(scheduled({ ...p, schedule: "Custom", days: [1] }, date));
});
test("CSV roundtrip includes live camper count, skips duplicates and malformed rows", () => {
  const text = csv(book);
  const result = readCustomers(text + "\r\nBad,7,Test,1,10,0", []);
  assert.equal(result.ready[0].opening, 2);
  assert.equal(result.ready[0].name, p.name);
  assert.equal(result.ready[0].address, p.address);
  assert.equal(result.bad.length, 1);
  assert.equal(readCustomers(text, [p]).duplicates, 1);
});
test("print statement escapes input and reflects the same ledger in Hindi", () => {
  const html = statement(book, p, date, date, true);
  assert.match(html, /राम &amp; Co/);
  assert.match(html, /₹30/);
  assert.match(html, /बाकी/);
});
const hash = async (s: string) => createHash("sha256").update(s).digest("hex");
test("backup integrity, revision and conflict guards, seven versions retained", async () => {
  const raw = await encodeBackup(book, 2, hash);
  assert.deepEqual((await decodeBackup(raw, hash)).book, book);
  await assert.rejects(decodeBackup(raw.replace("4000", "1000"), hash));
  await assert.rejects(decodeBackup('{"schema":20}', hash));
  assert.equal(chooseUpload(blank(), null, "remote"), "empty");
  assert.equal(chooseUpload(book, null, "remote"), "conflict");
  assert.equal(chooseUpload(book, "remote", "remote"), "upload");
  assert.deepEqual(prune(["1", "2", "3", "4", "5", "6", "7", "8"]), ["8"]);
});
test("restore keeps a recovery copy and rolls back a failed write", () => {
  const { reg, db } = open();
  reg.save(book, 0);
  db.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON customers WHEN NEW.id='bad' BEGIN SELECT RAISE(ABORT,'fail'); END",
  );
  assert.throws(() =>
    reg.restore({ ...blank(), people: [{ ...p, id: "bad" }] }, 1),
  );
  assert.deepEqual(reg.load(), book);
  assert.equal(reg.rev(), 1);
  reg.restore({ ...blank(), people: [p] }, 1);
  assert.deepEqual(reg.recovery(), book);
});
