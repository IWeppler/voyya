import { useEffect, useRef } from "react";

/** En la web no hay WebView: un iframe. Solo se escucha a la página que se abrió. */
export function CardFormView({ url, onMessage }: { url: string; onMessage: (data: string) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && typeof e.data === "string") onMessage(e.data);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [onMessage]);
  return <iframe ref={frame} src={url} title="Tu tarjeta" style={{ flex: 1, border: 0, width: "100%", height: "100%" }} />;
}
