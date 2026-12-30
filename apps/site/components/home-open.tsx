/* eslint-disable @next/next/no-img-element -- las fotos las sirve la API */
import { formatARSWhole, offerConditions, thumbnailUrl } from "@pedilo/domain";
import Image from "next/image";
import Link from "next/link";

import { rubroArt } from "@/lib/art";
import { getBanners, getCategories, getMerchants, getMoment, getOffers } from "@/lib/catalog";
import { deliveryLabel, etaLabel, SHORT_RUBRO } from "@/lib/format";

import { Footer } from "./footer";
import { Photo } from "./merchant-row";
import { MerchantList } from "./merchant-list";
import { SearchShell } from "./search-shell";
import { StoreButtons } from "./store-button";
import { Tracked } from "./tracked";

/** Inicio con comercios abiertos (ADR 0108, boceto 2): los mismos bloques y en el mismo orden que la app. */
export async function HomeOpen() {
  const [merchants, moment, banners, offers, categories] = await Promise.all([getMerchants(), getMoment(), getBanners(), getOffers(), getCategories()]);
  const all = merchants ?? [];
  const byId = new Map((categories ?? []).map((c) => [c.id, c]));
  const rubros = Object.fromEntries([...byId].map(([id, c]) => [id, { slug: c.slug, name: c.name }]));
  const open = new Map(all.filter((m) => m.openNow).map((m) => [m.slug, m]));
  const featured = [...open.values()].filter((m) => m.featuredRank !== null).sort((a, b) => a.featuredRank! - b.featuredRank!);
  const ads = (banners ?? []).filter((b) => open.has(b.merchant.slug));
  const picks = (categories ?? []).filter((c) => c.featuredOrder !== null).sort((a, b) => a.featuredOrder! - b.featuredOrder!);
  const hasMoment = moment && (moment.products.length > 0 || moment.merchants.length > 0 || moment.imageUrl);

  return (
    <>
      <SearchShell merchants={all} rubros={rubros}>
        {!merchants && <p className="problem">No pudimos cargar los comercios. Probá de nuevo en un rato.</p>}

        {hasMoment && (
          <Moment moment={moment} />
        )}

        {featured.length > 0 && (
          <section aria-labelledby="destacados">
            <h2 id="destacados">Comercios destacados</h2>
            <div className="covers">
              {featured.map((m) => (
                <Tracked key={m.id} ad={{ type: "featured", id: m.id, surface: "HOME" }}>
                  <Link href={`/tostado/${m.slug}`} className="cover">
                    <span className="frame">
                      <Photo url={m.coverUrl ?? m.logoUrl} rubro={rubros[m.categoryId]?.slug} />
                      <span className="ad">Publicidad</span>
                    </span>
                    <strong>{m.displayName}</strong>
                    <span className="meta">{[etaLabel(m), deliveryLabel(m)].filter(Boolean).join(" · ")}</span>
                  </Link>
                </Tracked>
              ))}
            </div>
          </section>
        )}

        {ads.length > 0 && (
          <div className="banners">
            {ads.map((b) => (
              <Tracked key={b.id} ad={{ type: "banner", id: b.id }}>
                <Link href={`/tostado/${b.merchant.slug}${b.productId ? `#p-${b.productId}` : ""}`} className="banner">
                  <img src={b.imageUrl} alt={`${b.title}, ${b.merchant.name}`} />
                  <span className="ad">Publicidad</span>
                </Link>
              </Tracked>
            ))}
          </div>
        )}

        {picks.length > 0 && (
          <section aria-labelledby="rubros">
            <h2 id="rubros">¿Qué tenés ganas de pedir?</h2>
            <div className="picks">
              {picks.map((c) => (
                <Link key={c.id} href={`/tostado/rubro/${c.slug}`}>
                  <Image src={rubroArt(c.slug)} alt="" sizes="64px" />
                  {(c.kind === "MERCHANT" && SHORT_RUBRO[c.slug]) || c.name}
                </Link>
              ))}
            </div>
          </section>
        )}

        {offers && offers.length > 0 && (
          <section aria-labelledby="ofertas">
            <h2 id="ofertas">Ofertas de hoy</h2>
            <div className="offers">
              {offers.map(({ merchant, offer }) => (
                <Tracked key={offer.id} ad={{ type: "offer", id: offer.id }}>
                  <Link href={`/tostado/${merchant.slug}`} className="offer">
                    <span className="label">{offer.label}</span>
                    <span className="row-text">
                      <strong>{offer.title}</strong>
                      <span className="meta">{offerConditions(offer)}</span>
                      <span className="meta">{merchant.name}</span>
                    </span>
                  </Link>
                </Tracked>
              ))}
            </div>
          </section>
        )}

        {merchants && <MerchantList title="Todos los comercios" merchants={all} rubros={rubros} />}

        <section className="get-app">
          <div>
            <h2>Pedí desde la app</h2>
            <p className="meta">Pagás desde el celular y seguís el pedido hasta tu puerta. Pronto también desde esta página.</p>
          </div>
          <StoreButtons />
        </section>
      </SearchShell>
      <Footer />
    </>
  );
}

/** La campaña del momento o la colección de la hora. Solo la campaña es publicidad y se mide. */
function Moment({ moment }: { moment: NonNullable<Awaited<ReturnType<typeof getMoment>>> }) {
  const block = (
    <section className="moment" aria-labelledby="momento">
      {moment.imageUrl && <img src={moment.imageUrl} alt="" className="moment-image" />}
      <div>
        {moment.kind === "CAMPAIGN" && <p className="eyebrow">Campaña del momento</p>}
        <h2 id="momento">{moment.title}</h2>
        {moment.subtitle && <p className="meta">{moment.subtitle}</p>}
        {moment.sponsorName && <p className="meta">Con {moment.sponsorName}</p>}
        <div className="chips">
          {moment.merchants.map((m) => (
            <Link key={m.slug} href={`/tostado/${m.slug}`}>
              {m.name}
            </Link>
          ))}
        </div>
      </div>
      {moment.products.length > 0 && (
        <ul className="dishes">
          {moment.products.slice(0, 8).map((p) => (
            <li key={p.productId}>
              <Link href={`/tostado/${p.merchant.slug}#p-${p.productId}`}>
                {p.imageUrl && <img src={thumbnailUrl(p.imageUrl)} alt="" loading="lazy" />}
                <strong>{p.name}</strong>
                <span className="price">{formatARSWhole(p.fromPriceMinor)}</span>
                <span className="meta">{p.merchant.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  return moment.campaignId ? <Tracked ad={{ type: "campaign", id: moment.campaignId }}>{block}</Tracked> : block;
}
