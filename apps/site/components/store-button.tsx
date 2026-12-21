"use client";

import { useEffect, useState } from "react";

import { QuickNotice } from "./quick-notice";
import { useStoreLinks } from "./store-links";

type Store = "play" | "apple";

/** El link a una tienda. Sin link cargado en el admin, dice «Muy pronto» y ofrece el aviso. */
function Store({ store, label, className }: { store: Store; label: string; className: string }) {
  const links = useStoreLinks();
  const url = store === "play" ? links.playStoreUrl : links.appStoreUrl;
  if (url)
    return (
      <a className={className} href={url}>
        {label}
      </a>
    );
  return (
    <details className="soon-store">
      <summary className={className}>Muy pronto en {store === "play" ? "Android" : "iPhone"}</summary>
      <QuickNotice label="Te avisamos cuando esté" />
    </details>
  );
}

/** Un solo botón: manda a la tienda del celular que se está usando. */
export function StoreButton({ label, className = "button" }: { label: string; className?: string }) {
  const [store, setStore] = useState<Store>("play");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- navigator no existe en el servidor
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) setStore("apple");
  }, []);

  return <Store store={store} label={label} className={className} />;
}

/** Las dos tiendas, una al lado de la otra. */
export function StoreButtons() {
  return (
    <div className="actions">
      <Store store="play" label="Bajar en Google Play" className="button" />
      <Store store="apple" label="Bajar en App Store" className="button" />
    </div>
  );
}
