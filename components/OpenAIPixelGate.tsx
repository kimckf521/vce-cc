"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { TOKEN_PATHS } from "@/components/GoogleAnalyticsGate";

// OpenAI Ads pixel, as given by the OpenAI Ads "Set up your data source"
// screen. Same rules as Google Analytics: production only (see layout.tsx),
// and never loaded on pages whose URL carries a one-time login token, so the
// pixel cannot copy that token off the page. It loads normally once the
// visitor moves on to a clean URL.
const OPENAI_PIXEL_ID = "2Npp5Jwv4EuFFFzW71e2bd";

const SNIPPET = `!function(w,d,s,u){if(w.oaiq)return;var q=function(){q.q.push(arguments)};q.q=[];w.oaiq=q;var j=d.createElement(s);j.async=1;j.src=u;var f=d.getElementsByTagName(s)[0];f.parentNode.insertBefore(j,f);}(window,document,"script","https://bzrcdn.openai.com/sdk/oaiq.min.js");oaiq("init",{pixelId:"${OPENAI_PIXEL_ID}",debug:false});`;

export default function OpenAIPixelGate() {
  const pathname = usePathname() ?? "";
  if (TOKEN_PATHS.some((re) => re.test(pathname))) return null;
  return (
    <Script id="openai-pixel" strategy="afterInteractive">
      {SNIPPET}
    </Script>
  );
}
