/* eslint-disable @next/next/no-img-element -- las fotos las sirve la API */
import { formatARSWhole, offerConditions, thumbnailUrl } from "@pedilo/domain";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CatalogHeader } from "@/components/catalog-header";
import { Footer } from "@/components/footer";
import { ShareButton } from "@/components/share-button";
import { StoreButton, StoreButtons } from "@/components/store-button";
import { rubroArt } from "@/lib/art";
import { getCategories, getMerchant } from "@/lib/catalog";
import { SITE_URL } from "@/lib/config";
import { closedLabel, etaLabel, ratingLabel, SHORT_RUBRO } from "@/lib/format";
import { closesAt, opensNext, weekLines } from "@/lib/hours";
import { surveyMetadata } from "@/lib/survey-metadata";

export const dynamic = "force-dynamic";

type Page = Exclude<Awaited<ReturnType<typeof getMerchant>>, "missing" | null>;

async function load(slug: string) {
  const [page, categories] = await Promise.all([getMerchant(slug), getCategories()]);
  if (page === "missing") notFound();
  return { page, rubro: page ? categories?.find((c) => c.id === page.merchant.categoryId) : undefined };
}

/** El envío más barato y, si hay una oferta de envío gratis, desde cuánto. */
function deliveryText(page: Page): string {
  const branches = page.merchant.branches.filter((b) => b.acceptsDelivery);
  const fees = branches.flatMap((b) => b.zones.map((z) => z.feeMinor));
  if (fees.length === 0) return "Retiro en el local";
  const min = Math.min(...fees);
  const price = min === 0 ? "Gratis" : `${Math.max(...fees) > min ? "Desde " : ""}${formatARSWhole(min)}`;
  const free = page.offers.find((o) => o.discountType === "FREE_DELIVERY");
  if (min > 0 && free) return `${price} · gratis ${free.minSubtotalMinor > 0 ? `desde ${formatARSWhole(free.minSubtotalMinor)}` : "hoy"}`;
  const minimum = Math.min(...branches.flatMap((b) => b.zones.map((z) => z.minOrderMinor)));
  return (minimum > 0 ? `${price} · mínimo ${formatARSWhole(minimum)}` : price).replaceAll("$ ", "$\u00a0");
}

export async function generateMetadata({ params }: PageProps<"/tostado/[comercio]">): Promise<Metadata> {
  const { comercio } = await params;
  const { page, rubro } = await load(comercio);
  if (!page) return { title: "Comercio" };
  const title = `${page.merchant.displayName} en Tostado: menú y precios`;
  const description = [rubro?.name, `Envío: ${deliveryText(page).toLowerCase()}`, "Mirá el menú y pedí con Voyya."].filter(Boolean).join(". ");
  return surveyMetadata(title, description, `/tostado/${comercio}`);
}

export default async function MerchantPage({ params }: PageProps<"/tostado/[comercio]">) {
  const { comercio } = await params;
  const { page, rubro } = await load(comercio);
  if (!page)
    return (
      <>
        <CatalogHeader />
        <main id="contenido" className="wrap catalog">
          <p className="problem">No pudimos cargar este comercio. Probá de nuevo en un rato.</p>
        </main>
        <Footer />
      </>
    );

  const { merchant, sections, offers } = page;
  const branch = merchant.branches.find((b) => b.openNow) ?? merchant.branches[0];
  const open = Boolean(branch?.openNow) && !merchant.paused;
  const until = open && branch ? closesAt(branch) : null;
  const when = open
    ? until
      ? `Hasta las ${until === "24:00" ? "00:00" : until}`
      : "Ahora"
    : (branch?.closedToday?.reason ??
      closedLabel({ opensNext: branch ? opensNext(branch) : null, schedulingEnabled: branch?.scheduling.enabled ?? false, paused: merchant.paused }));
  const rating = ratingLabel(page.rating);
  const delivers = merchant.branches.some((b) => b.acceptsDelivery && b.zones.length > 0);
  const eta = etaLabel({ prepMinutes: merchant.prepMinutes, acceptsDelivery: delivers, scheduledOnly: branch?.scheduling.scheduledOnly ?? false, scheduleLeadMinutes: branch?.scheduling.leadMinutes ?? null });
  const url = `${SITE_URL}/tostado/${merchant.slug}`;
  const rubroName = rubro && (SHORT_RUBRO[rubro.slug] ?? rubro.name);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": rubro?.commissionCategory === "GASTRONOMY" ? "Restaurant" : "LocalBusiness",
    name: merchant.displayName,
    url,
    ...(merchant.coverUrl && { image: merchant.coverUrl }),
    ...(branch && {
      address: { "@type": "PostalAddress", streetAddress: branch.addressLine, addressLocality: "Tostado", addressRegion: "Santa Fe", addressCountry: "AR" },
      openingHoursSpecification: branch.hours.map((h) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][h.weekday],
        opens: h.opensAt,
        closes: h.closesAt === "24:00" ? "23:59" : h.closesAt,
      })),
    }),
    hasMenu: {
      "@type": "Menu",
      hasMenuSection: sections.map((s) => ({
        "@type": "MenuSection",
        name: s.name,
        hasMenuItem: s.products.map((p) => ({ "@type": "MenuItem", name: p.name, offers: { "@type": "Offer", price: p.fromPriceMinor / 100, priceCurrency: "ARS" } })),
      })),
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <CatalogHeader />
      <main id="contenido" className="wrap catalog">
        <p className="crumbs">
          <Link href="/">Tostado</Link>
          {rubro && (
            <>
              {" / "}
              <Link href={`/tostado/rubro/${rubro.slug}`}>{rubroName}</Link>
            </>
          )}
          {" / "}
          {merchant.displayName}
        </p>

        <section className="shop">
          <div className="shop-cover">
            {merchant.coverUrl ? <img src={merchant.coverUrl} alt="" /> : <Image src={rubroArt(rubro?.slug)} alt="" sizes="160px" />}
          </div>
          <div className="shop-head">
            <div className="shop-name">
              <span className="shop-logo">
                {merchant.logoUrl ? <img src={thumbnailUrl(merchant.logoUrl)} alt="" /> : <Image src={rubroArt(rubro?.slug)} alt="" sizes="72px" />}
              </span>
              <div>
                <h1>{merchant.displayName}</h1>
                <p className="meta">{[rubro?.name, branch?.addressLine].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            <div className="actions">
              <StoreButton label="Pedir en la app" />
              <ShareButton title={merchant.displayName} url={url} />
            </div>
          </div>
        </section>

        <dl className="facts-row">
          <div className={open ? "open" : undefined}>
            <dt>{open ? "Abierto" : "Cerrado"}</dt>
            <dd>{when}</dd>
          </div>
          {eta && (
            <div>
              <dt>{branch?.scheduling.scheduledOnly ? "Por encargo" : merchant.delayMinutes ? "Con demora" : "Demora"}</dt>
              <dd>{eta}</dd>
            </div>
          )}
          <div>
            <dt>Envío</dt>
            <dd>{deliveryText(page)}</dd>
          </div>
          {rating && (
            <div>
              <dt>Calificación</dt>
              <dd>
                {rating} · {page.rating!.count === 1 ? "1 opinión" : `${page.rating!.count} opiniones`}
              </dd>
            </div>
          )}
        </dl>

        {offers.map((o) => (
          <div key={o.id} className="offer tinted">
            <span className="label">{o.label}</span>
            <span className="row-text">
              <strong>{o.title}</strong>
              <span className="meta">{offerConditions(o)}</span>
            </span>
          </div>
        ))}

        <div className="menu">
          {sections.length > 1 && (
            <nav aria-label="Secciones del menú">
              {sections.map((s, i) => (
                <a key={s.id ?? "otros"} href={`#s-${i}`}>
                  {s.name}
                </a>
              ))}
            </nav>
          )}
          <div>
            {page.hasAdultProducts && <p className="meta">También tiene productos para mayores de 18. Se ven en la app, con tu fecha de nacimiento.</p>}
            {sections.map((s, i) => (
              <section key={s.id ?? "otros"} id={`s-${i}`} aria-label={s.name}>
                <h2>{s.name}</h2>
                <ul className="products">
                  {s.products.map((p) => (
                    <li key={p.id} id={`p-${p.id}`} className={p.available ? "product" : "product closed"}>
                      <span className="row-text">
                        <strong>{p.name}</strong>
                        {p.description && <span className="meta">{p.description}</span>}
                        <span className="price">
                          {p.variants.length > 0 ? "Desde " : ""}
                          {formatARSWhole(p.fromPriceMinor)}
                        </span>
                        {!p.available && <span className="status">No disponible</span>}
                      </span>
                      {p.imageUrl && (
                        <span className="thumb">
                          <img src={thumbnailUrl(p.imageUrl)} alt="" loading="lazy" className="photo" />
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>

        <section className="pair">
          {branch && branch.hours.length > 0 && (
            <div className="card">
              <h2>Horarios</h2>
              <ul>
                {weekLines(branch).map((line) => (
                  <li key={line.days}>
                    {line.days} · {line.times}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="card dark">
            <h2>Se pide desde la app</h2>
            <p>Pagás desde el celular y seguís el pedido hasta tu puerta. Pronto también vas a poder pedir desde acá.</p>
            <StoreButtons />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
