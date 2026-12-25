import { rs, summary, type Book, type Customer } from "./model";
import { billCalendar } from "./billCalendar";
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export function statement(
  book: Book,
  p: Customer,
  from: string,
  to: string,
  hi = book.hi,
) {
  const t = (en: string, h: string) => (hi ? h : en),
    x = summary(p, book.entries, from, to);
  const line = (label: string, v: string) => `<p>${label}<b>${v}</b></p>`;
  return `<!DOCTYPE html><html lang="${hi ? "hi" : "en"}"><meta charset="utf-8"><style>
 @page{margin:12mm}body{font:16px sans-serif;color:#162c48}h1{color:#1859c2}table{border-collapse:collapse;width:100%;margin:22px 0}th,td{text-align:right;padding:9px 5px;border-bottom:1px solid #e1e8f2}th{background:#eaf2ff}tr,.summary{break-inside:avoid}td:first-child,th:first-child{text-align:left}p b{float:right}.total{background:#ecf5ff;color:#164eaa;padding:1px 10px;font-size:20px}h2{overflow-wrap:anywhere}

 .bill-calendar{margin:18px 0;color:#162c48}
 .bill-calendar h3{font-size:16px;margin:0 0 4px;break-after:avoid;page-break-after:avoid}
 .calendar-legend{font-size:11px;margin:0 0 8px;break-after:avoid;page-break-after:avoid}
 .calendar-months{font-size:0}
 .bill-month{display:inline-block;vertical-align:top;box-sizing:border-box;width:31.5%;margin:0 1.5% 8px 0;padding:6px;border:1px solid #dce5f0;border-radius:6px;break-inside:avoid;page-break-inside:avoid;font-size:11px}
 .bill-month h4{text-align:center;font-size:12px;margin:0 0 3px}
 .bill-month table{width:100%;table-layout:fixed;margin:0;border-collapse:collapse}
 .bill-month th,.bill-month td{font-size:10px;text-align:center;padding:2px 0;border:0;height:15px;box-sizing:border-box;background:transparent}
 .bill-month th{font-weight:normal;color:#52657d}
 .bill-month td span{display:inline-block;min-width:14px;line-height:14px;border:1px solid transparent;border-radius:50%}
 .bill-month td.outside-range{color:#a6aeb8}
 .bill-month td.delivery-day span,.delivery-key{border:1px solid #1761bb;background:#e4f0ff;color:#124b98;font-weight:bold;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .delivery-key{display:inline-block;text-align:center;width:14px;line-height:14px;border-radius:50%}
 .outside-key{color:#a6aeb8;margin-left:8px}
 </style><body><h1>${escape(book.business)}</h1>${escape(book.phone)}
 <h2>${escape(p.name)} · ${escape(p.mobile)}</h2>${escape(p.address)}
 ${line(t("Bill period", "बिल की अवधि"), from + " – " + to)}
 ${billCalendar(x.rows, from, to, hi)}
 <table><thead><tr>${[t("Date", "दिन"), t("Full", "दिए"), t("Back", "वापस"), t("Price", "दाम"), t("Paid", "मिले"), t("Charge", "राशि")].map((h) => "<th>" + h + "</th>").join("")}</tr></thead>
 <tbody>${x.rows.map((e) => `<tr><td>${e.day}</td><td>${e.qty || "–"}</td><td>${e.returned || "–"}</td><td>${e.qty ? rs(e.rate) : "–"}</td><td>${e.amount ? rs(e.amount) : e.legacyPayment === "paid" ? t("Legacy settled", "पुराना चुकाया") : "–"}</td><td>${e.qty ? rs(e.qty * e.rate) : "–"}</td></tr>`).join("")}</tbody></table>
 <div class="summary">${line(x.opening < 0 ? t("Earlier credit", "पहले से जमा") : t("Earlier dues", "पिछला बकाया"), rs(x.opening))}
 ${line(x.qty + t(x.qty === 1 ? " camper" : " campers", " कैंपर"), rs(x.charge))}${line(t("Paid", "पैसे मिले"), rs(x.paid))}
 ${x.legacySettled ? line(t("Legacy settled charges", "पुराने चुकाए बिल"), rs(x.legacySettled)) : ""}
 ${x.legacyHistory ? "<p>" + t("Legacy balances are based on exported deliveries and paid flags; verify earlier balances and stock.", "पुराने बकाया और स्टॉक की पुष्टि करें।") + "</p>" : ""}
 <div class="total">${line(x.balance < 0 ? t("Credit", "अग्रिम") : t("Still due", "बाकी रकम"), rs(x.balance))}</div>
 ${line(t("Campers with customer", "ग्राहक के पास कैंपर"), String(x.held))}
 ${line(t("Made on", "बिल की तारीख"), new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }))}</div></body></html>`;
}
