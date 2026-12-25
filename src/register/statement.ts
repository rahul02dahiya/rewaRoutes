import { rs, summary, type Book, type Customer } from "./model";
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
 </style><body><h1>${escape(book.business)}</h1>${escape(book.phone)}
 <h2>${escape(p.name)} · ${escape(p.mobile)}</h2>${escape(p.address)}
 ${line(t("Bill period", "बिल की अवधि"), from + " – " + to)}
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
