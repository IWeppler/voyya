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
  // La página solo le contesta a un origen permitido (los de CORS de la API).
  const src = new URL(url);
  src.searchParams.set("web", window.location.origin);
  return <iframe ref={frame} src={src.toString()} title="Tu tarjeta" style={{ flex: 1, border: 0, width: "100%", height: "100%" }} />;
}
