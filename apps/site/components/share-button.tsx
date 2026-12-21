"use client";

import { useState } from "react";

/** Abre el menú de compartir del celular; donde no hay, copia el link. */
export function ShareButton({ title, url }: { title: string; url: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    try {
      if (typeof navigator.share === "function") await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // Cerró el menú sin compartir, o el navegador no deja copiar.
    }
  }

  return (
    <button type="button" className="button quiet" onClick={share}>
      {copied ? "Link copiado" : "Compartir"}
    </button>
  );
}
