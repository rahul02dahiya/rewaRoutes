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
  const line = (label: string, v: string) => `<div class="amount-line"><span>${label}</span><strong>${v}</strong></div>`;
  const date = (day: string) => new Intl.DateTimeFormat(hi ? "hi-IN" : "en-IN", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(day + "T00:00:00Z"));
  const contact = (value: string) => value.trim() && !/^0+$/.test(value.trim()) ? escape(value.trim()) : "";
  const customerDetails = [contact(p.mobile), contact(p.address)].filter(Boolean).join(" · ");
  const dueLabel = x.balance < 0 ? t("Advance balance", "अग्रिम जमा") : x.balance === 0 ? t("Fully paid", "पूरा भुगतान हुआ") : t("Amount due", "बाकी रकम");
  return `<!DOCTYPE html><html lang="${hi ? "hi" : "en"}"><meta charset="utf-8"><style>
 @page{margin:10mm}
 *{box-sizing:border-box}
 body{font:13px/1.35 sans-serif;color:#18283d;margin:0}
 h1{font-size:23px;color:#164eaa;margin:0}
 h2{font-size:17px;overflow-wrap:anywhere;margin:8px 0 2px}
 h3{font-size:14px;margin:8px 0 5px;break-after:avoid;page-break-after:avoid}
 .muted{color:#536579;font-size:11px}
 .header{border-bottom:1px solid #dce5f0;padding-bottom:7px}
 .bill-period{margin:5px 0 9px;font-size:12px}
 .payment-summary{border:1px solid #dce5f0;border-radius:6px;padding:8px 10px;break-inside:avoid;page-break-inside:avoid}
 .amount-due{display:flex;justify-content:space-between;align-items:center;background:#eaf2ff;border:1px solid #c2d8f5;border-radius:5px;padding:5px 9px;margin-bottom:4px;font-weight:700;color:#124b98;font-size:17px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .amount-due strong{font-size:21px}
 .amount-line{display:flex;justify-content:space-between;gap:8px;padding:2px 0}
 .amount-line strong{white-space:nowrap}
 .bill-note{font-size:10px;color:#536579;margin:5px 0 0}
 .details{border-collapse:collapse;width:100%;font-size:11.5px;margin:5px 0 8px}
 .details th,.details td{text-align:right;padding:5px 4px;border-bottom:1px solid #e1e8f2}
 .details th{background:#eaf2ff;color:#233f60}
 .details td:first-child,.details th:first-child{text-align:left}
 .details tr{break-inside:avoid;page-break-inside:avoid}
 .details thead{display:table-header-group}
 .details small{display:block;font-size:10px;color:#536579}
 .footer{border-top:1px solid #dce5f0;padding-top:4px;display:flex;justify-content:space-between;gap:10px;font-size:10px;color:#536579}

 .bill-calendar{margin:9px 0;color:#162c48}
 .bill-calendar h3{font-size:14px;margin:0 0 4px;break-after:avoid;page-break-after:avoid}
 .calendar-legend{font-size:11px;margin:0 0 4px;break-after:avoid;page-break-after:avoid}
 .calendar-months{font-size:0}
 .bill-month{display:inline-block;vertical-align:top;box-sizing:border-box;width:31.5%;margin:0 1.5% 4px 0;padding:4px;border:1px solid #dce5f0;border-radius:6px;break-inside:avoid;page-break-inside:avoid;font-size:11px}
 .bill-month h4{text-align:center;font-size:12px;margin:0 0 3px}
 .bill-month table{width:100%;table-layout:fixed;margin:0;border-collapse:collapse}
 .bill-month th,.bill-month td{font-size:10px;text-align:center;padding:1px 0;border:0;height:13px;box-sizing:border-box;background:transparent}
 .bill-month th{font-weight:normal;color:#52657d}
 .bill-month td span{display:inline-block;min-width:14px;line-height:12px;border:1px solid transparent;border-radius:50%}
 .bill-month td.outside-range{color:#a6aeb8}
 .bill-month td.delivery-day span,.delivery-key{border:1px solid #1761bb;background:#e4f0ff;color:#124b98;font-weight:bold;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .delivery-key{display:inline-block;text-align:center;width:14px;line-height:14px;border-radius:50%}
 .outside-key{color:#a6aeb8;margin-left:8px}
 </style><body>
 <header class="header"><h1>${escape(book.business)}</h1>
 ${contact(book.phone) ? '<div class="muted">' + contact(book.phone) + '</div>' : ''}
 <h2>${escape(p.name)}</h2>
 ${customerDetails ? '<div class="muted">' + customerDetails + '</div>' : ''}
 <div class="bill-period">${t("Bill period", "बिल की अवधि")}: ${date(from)} – ${date(to)}</div></header>
 <section class="payment-summary">
 <div class="amount-due"><span>${dueLabel}</span><strong>${rs(x.balance)}</strong></div>
 ${x.opening !== 0 ? line(x.opening < 0 ? t("Earlier advance", "पहले से जमा") : t("Earlier dues", "पिछला बकाया"), (x.opening < 0 ? "− " : "") + rs(x.opening)) : ""}
 ${line(t("Delivery charges", "डिलीवरी की राशि") + " (" + x.qty + " " + t(x.qty === 1 ? "camper" : "campers", "कैंपर") + ")", rs(x.charge))}
 ${x.paid || !x.legacySettled ? line(t("Payment received", "भुगतान मिला"), (x.paid ? "− " : "") + rs(x.paid)) : ""}
 ${x.legacySettled ? line(t("Already paid", "पहले से भुगतान"), "− " + rs(x.legacySettled)) : ""}
 ${x.legacyHistory ? '<p class="bill-note">' + t("Older records may not include earlier balances, opening stock or payment dates.", "पुराने रिकॉर्ड में पहले का बकाया, स्टॉक या भुगतान की तारीख नहीं हो सकती।") + '</p>' : ""}
 </section>
 ${billCalendar(x.rows, from, to, hi)}
 <h3>${t("Delivery and payment details", "डिलीवरी और भुगतान")}</h3>
 ${x.rows.length ? `<table class="details"><thead><tr>${[t("Date", "तारीख"), t("Delivered", "दिए"), t("Returned", "वापस"), t("Rate", "दाम"), t("Charge", "राशि"), t("Paid", "भुगतान")].map((h) => "<th>" + h + "</th>").join("")}</tr></thead>
 <tbody>${x.rows.map((e) => `<tr><td>${date(e.day)}${e.kind === "payment" ? '<small>' + t("Payment", "भुगतान") + '</small>' : ""}</td><td>${e.qty || "–"}</td><td>${e.returned || "–"}</td><td>${e.qty ? rs(e.rate) : "–"}</td><td>${e.qty ? rs(e.qty * e.rate) : "–"}</td><td>${e.amount ? rs(e.amount) : e.legacyPayment === "paid" ? rs(e.qty * e.rate) + '<small>' + t("Already paid", "पहले से भुगतान") + '</small>' : "–"}</td></tr>`).join("")}</tbody></table>` : '<p class="muted">' + t("No deliveries or payments in this period.", "इस अवधि में कोई डिलीवरी या भुगतान नहीं।") + '</p>'}
 <footer class="footer"><span>${t("Campers with customer", "ग्राहक के पास कैंपर")}: ${x.held}</span><span>${t("Bill made on", "बिल की तारीख")}: ${new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span></footer>
 </body></html>`;
}
