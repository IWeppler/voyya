"use client";

import type { SurveyAudience } from "@pedilo/domain";
import { useEffect, useState } from "react";

import { SITE_URL } from "@/lib/config";

/** El link lleva `?origen=compartido`: así se ve en el admin cuántos llegan porque alguien se lo pasó. */
const SHARE: Record<SurveyAudience, { path: string; label: string; text: string }> = {
  CUSTOMER: {
    path: "/encuesta/clientes",
    label: "Pasáselo a alguien que pide seguido",
    text: "Estoy ayudando a armar Voyya, la app para pedir a los comercios de Tostado. Contestá vos también, son dos minutos:",
  },
  MERCHANT: {
    path: "/encuesta/comercios",
    label: "Pasáselo a otro comercio",
    // Sin hablar de los lugares con descuento: cuando se terminan, el mensaje ya enviado seguiría diciéndolo.
    text: "Voyya es la app para pedir a los comercios de Tostado. Contestá unas preguntas sobre tu comercio, son dos minutos:",
  },
};

/** Abre el menú de compartir del celular; donde no hay, WhatsApp y copiar el link. `quiet`: hay otro botón principal. */
export function ShareSurvey({ audience, quiet }: { audience: SurveyAudience; quiet: boolean }) {
  const main = quiet ? "button quiet" : "button";
  const { path, label, text } = SHARE[audience];
  const url = `${SITE_URL}${path}?origen=compartido`;
  const [native, setNative] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- navigator no existe en el servidor
    setNative(typeof navigator.share === "function");
  }, []);

  async function share() {
    try {
      await navigator.share({ title: "Voyya", text, url });
    } catch {
      // Cerró el menú sin compartir.
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="share">
      <p>{label}</p>
      <div className="share-actions">
        {native ? (
          <button type="button" className={main} onClick={share}>
            Compartir
          </button>
        ) : (
          <>
            <a className={main} href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noreferrer">
              Mandar por WhatsApp
            </a>
            <button type="button" className="button quiet" onClick={copy}>
              Copiar el link
            </button>
          </>
        )}
      </div>
      <p className="small" role="status">
        {copied ? "Link copiado." : ""}
      </p>
    </div>
  );
}
