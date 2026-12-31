"use client";

/* eslint-disable @next/next/no-img-element -- las fotos las sirve la API */
import { type CityMerchant, createApiClient, unwrap } from "@pedilo/api-client";
import { formatARSWhole, normalizeSearch, rankSearchResults, thumbnailUrl } from "@pedilo/domain";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { API_URL, CITY_SLUG } from "@/lib/config";

import { CatalogHeader } from "./catalog-header";
import { MerchantRow } from "./merchant-row";

const api = createApiClient({ baseUrl: API_URL });
const loadProducts = () => unwrap(api.GET("/v1/public/cities/{citySlug}/product-index", { params: { path: { citySlug: CITY_SLUG } } }));
type Product = Awaited<ReturnType<typeof loadProducts>>[number];
type Rubros = Record<string, { slug: string; name: string }>;

/** El encabezado con buscador: mientras se busca, los resultados reemplazan los bloques del inicio. */
export function SearchShell({ merchants, rubros, children }: { merchants: CityMerchant[]; rubros: Rubros; children: ReactNode }) {
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<Product[] | null>(null);
  const searching = normalizeSearch(query).length > 0;

  // El índice de productos se pide recién al tocar el buscador, como en la app.
  function prepare() {
    if (!products) loadProducts().then(setProducts, () => undefined);
  }

  const found = searching ? rankSearchResults(products ?? [], query, (p) => p.name).slice(0, 24) : [];
  const sellers = new Set(found.map((p) => p.merchant.slug));
  const direct = searching ? rankSearchResults(merchants, query, (m) => `${m.displayName} ${rubros[m.categoryId]?.name ?? ""}`) : [];
  const shown = [...direct, ...merchants.filter((m) => sellers.has(m.slug) && !direct.includes(m))];

  return (
    <>
      <CatalogHeader>
        <label className="search">
          <span className="sr-only">Buscar</span>
          <input type="search" placeholder="Pizza, helado, un comercio…" value={query} onFocus={prepare} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </CatalogHeader>
      <main id="contenido" className="wrap catalog">
        {!searching ? (
          children
        ) : (
          <>
            {found.length > 0 && (
              <section>
                <h2>Productos</h2>
                <ul className="products">
                  {found.map((p) => (
                    <li key={p.productId}>
                      <Link href={`/tostado/${p.merchant.slug}#p-${p.productId}`} className="product">
                        <span className="row-text">
                          <strong>{p.name}</strong>
                          <span className="meta">{p.merchant.name}</span>
                          <span className="price">{formatARSWhole(p.fromPriceMinor)}</span>
                        </span>
                        {p.imageUrl && (
                          <span className="thumb">
                            <img src={thumbnailUrl(p.imageUrl)} alt="" loading="lazy" className="photo" />
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {shown.length > 0 && (
              <section>
                <h2>Comercios</h2>
                <div className="rows">
                  {shown.map((m) => (
                    <MerchantRow key={m.id} merchant={m} rubro={rubros[m.categoryId]} />
                  ))}
                </div>
              </section>
            )}
            {found.length === 0 && shown.length === 0 && <p className="meta">{products ? "No encontramos nada con ese nombre." : "Buscando…"}</p>}
          </>
        )}
      </main>
    </>
  );
}
