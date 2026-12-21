"use client";

import { useEffect, useState } from "react";

import { QuickNotice } from "./quick-notice";
import { StoreIcon } from "./store-icon";
import { useStoreLinks } from "./store-links";

type Store = "play" | "apple";

/** El link a una tienda. Sin link cargado en el admin, dice «Muy pronto» y ofrece el aviso. */
function Store({ store, label, className, noticeHref }: { store: Store; label: string; className: string; noticeHref?: string }) {
  const links = useStoreLinks();
  const url = store === "play" ? links.playStoreUrl : links.appStoreUrl;
  if (url)
    return (
      <a className={`${className} store`} href={url}>
        <StoreIcon store={store} />
        {label}
      </a>
    );
  const soon = (
    <>
      <StoreIcon store={store} />
      <span>
        <small>Muy pronto en</small> {store === "play" ? "Google Play" : "App Store"}
      </span>
    </>
  );
  // Si la página ya tiene el formulario del aviso, el botón lleva ahí en vez de abrir otro igual.
  if (noticeHref)
    return (
      <a className={`${className} store pending`} href={noticeHref}>
        {soon}
      </a>
    );
  return (
    <details className="soon-store">
      <summary className={`${className} store pending`}>{soon}</summary>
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
export function StoreButtons({ noticeHref }: { noticeHref?: string }) {
  return (
    <div className="actions">
      <Store store="play" label="Bajar en Google Play" className="button" noticeHref={noticeHref} />
      <Store store="apple" label="Bajar en App Store" className="button" noticeHref={noticeHref} />
    </div>
  );
}
