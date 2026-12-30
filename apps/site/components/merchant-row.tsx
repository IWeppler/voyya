/* eslint-disable @next/next/no-img-element -- las fotos las sirve la API, ya achicadas */
import type { CityMerchant } from "@pedilo/api-client";
import { thumbnailUrl } from "@pedilo/domain";
import Image from "next/image";
import Link from "next/link";

import { rubroArt } from "@/lib/art";
import { closedLabel, deliveryLabel, etaLabel, ratingLabel } from "@/lib/format";

export function Photo({ url, rubro }: { url: string | null; rubro: string | undefined }) {
  return url ? <img src={thumbnailUrl(url)} alt="" loading="lazy" className="photo" /> : <Image src={rubroArt(rubro)} alt="" sizes="120px" className="art" />;
}

/** Fila de la lista, como en la app: foto de 88 px, nombre, calificación, demora, envío y si abre. */
export function MerchantRow({ merchant: m, rubro, sponsored }: { merchant: CityMerchant; rubro: { slug: string; name: string } | undefined; sponsored?: boolean }) {
  const rating = ratingLabel(m.rating);
  const meta = [rating && `★ ${rating}`, m.openNow ? etaLabel(m) : null, deliveryLabel(m)].filter(Boolean).join(" · ");
  return (
    <Link href={`/tostado/${m.slug}`} className={m.openNow ? "row" : "row closed"}>
      <span className="thumb">
        <Photo url={m.logoUrl ?? m.coverUrl} rubro={rubro?.slug} />
      </span>
      <span className="row-text">
        <strong>{m.displayName}</strong>
        {sponsored && <span className="meta">Publicidad</span>}
        {rubro && <span className="meta">{rubro.name}</span>}
        <span className="meta">{meta}</span>
        <span className={m.openNow ? "status open" : "status"}>{m.openNow ? "Abierto" : closedLabel(m)}</span>
      </span>
    </Link>
  );
}
