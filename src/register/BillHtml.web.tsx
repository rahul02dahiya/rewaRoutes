import { createElement } from "react";
import { previewBill } from "./billPreview";

export function BillHtml({ html }: { html: string }) {
  return createElement("iframe", {
    title: "Bill preview",
    srcDoc: previewBill(html),
    sandbox: "",
    style: { flex: 1, width: "100%", border: 0, background: "white" },
  });
}
