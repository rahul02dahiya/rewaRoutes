import type { Entry } from "./model";

/** Small, print-friendly calendars for every month touched by the bill range. */
export function billCalendar(
  rows: Entry[],
  from: string,
  to: string,
  hi: boolean,
): string {
  const start = new Date(from + "T00:00:00Z");
  const end = new Date(to + "T00:00:00Z");
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || start > end) return "";

  const t = (en: string, hindi: string) => (hi ? hindi : en);
  const weekdays = hi
    ? ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const title = new Intl.DateTimeFormat(hi ? "hi-IN" : "en-IN", {
    month: "long", year: "numeric", timeZone: "UTC",
  });
  const delivered = new Set(
    rows.filter((e) => e.kind === "delivery" && e.qty > 0 && e.day >= from && e.day <= to).map((e) => e.day),
  );
  const months: string[] = [];
  const month = new Date(start);
  month.setUTCDate(1);
  while (month <= end) {
    const current = month.toISOString().slice(0, 7);
    const offset = month.getUTCDay();
    month.setUTCMonth(month.getUTCMonth() + 1);
    const last = new Date(+month - 86400000).getUTCDate();
    const cells: string[] = Array(offset).fill('<td aria-hidden="true"></td>');
    for (let day = 1; day <= last; day++) {
      const date = current + "-" + String(day).padStart(2, "0");
      const outside = date < from || date > to;
      const marked = !outside && delivered.has(date);
      cells.push(
        '<td data-date="' + date + '"' +
          (outside ? ' class="outside-range"' : marked ? ' class="delivery-day"' : "") +
          '><span>' + day + '</span></td>',
      );
    }
    while (cells.length % 7) cells.push('<td aria-hidden="true"></td>');
    const weeks: string[] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push("<tr>" + cells.slice(i, i + 7).join("") + "</tr>");
    months.push('<div class="bill-month"><h4>' +
      title.format(new Date(current + "-01T00:00:00Z")) +
      '</h4><table><thead><tr>' +
      weekdays.map((d) => "<th>" + d + "</th>").join("") +
      '</tr></thead><tbody>' + weeks.join("") + '</tbody></table></div>');
  }
  return '<section class="bill-calendar"><h3>' + t("Delivery calendar", "डिलीवरी कैलेंडर") +
    '</h3><div class="calendar-legend"><span class="delivery-key">✓</span> ' +
    t("Delivery day", "डिलीवरी का दिन") + ' <span class="outside-key">·</span> ' +
    t("Outside bill period", "बिल अवधि से बाहर") + '</div><div class="calendar-months">' +
    months.join("") + '</div></section>';
}
