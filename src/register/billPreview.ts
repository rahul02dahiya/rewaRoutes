/** Render the very same bill in a readable phone-sized HTML viewport.
 * This changes only screen layout; the PDF generator uses the original HTML.
 */
export function previewBill(html: string) {
  return html
    .replace("<style>", '<meta name="viewport" content="width=device-width, initial-scale=1"><style>')
    .replace("</style>", `
      @media screen {
        body{padding:12px;overflow-wrap:anywhere}
        .bill-month{width:100%;margin-right:0;max-width:360px}
        .bill-month th,.bill-month td{font-size:13px;height:22px}
        .bill-month td span{min-width:20px;line-height:18px}
        .details th,.details td{padding:5px 2px;font-size:10px}
      }
    </style>`);
}
