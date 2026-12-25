import { test } from "node:test";
import assert from "node:assert/strict";
import { choosePeriod, periodOnNavigate, periodRange, periodTab, thisMonth, type PeriodSelection } from "../src/register/period";

const today = "2026-12-25";
test("last month selection and range are inherited from Bills to customer and bill", () => {
  const selected = choosePeriod(thisMonth, 1, today);
  const history = periodOnNavigate("bills", "history", selected);
  const bill = periodOnNavigate("history", "bill", history);
  for (const period of [selected, history, bill, periodOnNavigate("bills", "bill", selected)]) {
    assert.equal(periodTab(period), 1);
    assert.deepEqual(periodRange(period, today), ["2026-11-01", "2026-11-30"]);
  }
});
test("custom dates stay custom even if equivalent to a preset; original Bills selection is not mutated", () => {
  const bills: PeriodSelection = { mode: "custom", range: ["2026-11-01", "2026-11-30"] };
  const history = periodOnNavigate("bills", "history", bills);
  assert.equal(periodTab(history), 2);
  assert.deepEqual(periodRange(history, today), bills.range);
  const changed = choosePeriod(history, 0, today);
  assert.equal(periodTab(changed), 0);
  assert.equal(periodTab(bills), 2);
  assert.deepEqual(periodRange(bills, "2027-01-01"), ["2026-11-01", "2026-11-30"]);
  assert.deepEqual(periodRange(periodOnNavigate("history", "bill", history), today), bills.range);
});
test("preset periods roll across months and ordinary history defaults to This month", () => {
  assert.deepEqual(periodRange({ mode: "last" }, "2027-01-01"), ["2026-12-01", "2026-12-31"]);
  assert.deepEqual(periodRange(thisMonth, "2027-01-01"), ["2027-01-01", "2027-01-01"]);
  assert.equal(periodTab(periodOnNavigate("customers", "history", { mode: "last" })), 0);
  assert.equal(periodTab(choosePeriod({ mode: "last" }, 2, today)), 2);
});
