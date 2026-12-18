"use client";

import { useState } from "react";

export default function ReportHtmlPage({ html, title, transparentBackground }: { html: string; title: string; transparentBackground?: boolean }) {
  const [height, setHeight] = useState(0);

  return <iframe
    srcDoc={html}
    title={title}
    sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
    style={{ border: 0, display: "block", width: "100%", height }}
    onLoad={({ currentTarget }) => {
      const document = currentTarget.contentDocument;
      if (transparentBackground && document?.body) {
        document.body.style.background = "transparent";
      }
      setHeight(document?.documentElement.scrollHeight ?? 0);
    }}
  />;
}
