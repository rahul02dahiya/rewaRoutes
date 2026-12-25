import { first, shift } from "./model";

export type DateRange = [string, string];
export type PeriodSelection =
  | { mode: "this" | "last" }
  | { mode: "custom"; range: DateRange };

export const thisMonth: PeriodSelection = { mode: "this" };

export function periodRange(value: PeriodSelection, today: string): DateRange {
  if (value.mode === "custom") return value.range;
  if (value.mode === "last") {
    const end = shift(first(today), -1);
    return [first(end), end];
  }
  return [first(today), today];
}

export function periodTab(value: PeriodSelection): number {
  return value.mode === "this" ? 0 : value.mode === "last" ? 1 : 2;
}

export function choosePeriod(value: PeriodSelection, tab: number, today: string): PeriodSelection {
  if (tab === 0) return thisMonth;
  if (tab === 1) return { mode: "last" };
  return { mode: "custom", range: periodRange(value, today) };
}

/** A bill or history opened from Bills inherits its selected period.
 * Ordinary customer history keeps the existing current-month default.
 */
export function periodOnNavigate(from: string, to: string, value: PeriodSelection): PeriodSelection {
  if (from === "bills" && (to === "history" || to === "bill")) return value;
  if (from === "history" && to === "bill") return value;
  return thisMonth;
}
