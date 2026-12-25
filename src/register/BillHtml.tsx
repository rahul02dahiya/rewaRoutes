import { useMemo } from "react";
import { WebView } from "react-native-webview";
import { previewBill } from "./billPreview";

/** The bill is local, static HTML. Disable scripts and external navigation. */
export function BillHtml({ html }: { html: string }) {
  const source = useMemo(() => ({ html: previewBill(html) }), [html]);
  return (
    <WebView
      source={source}
      style={{ flex: 1, backgroundColor: "white" }}
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={(request) =>
        request.url === "about:blank" || request.url.startsWith("data:text/html")
      }
      javaScriptEnabled={false}
      domStorageEnabled={false}
      allowFileAccess={false}
      allowUniversalAccessFromFileURLs={false}
      mixedContentMode="never"
      setSupportMultipleWindows={false}
      incognito
    />
  );
}
