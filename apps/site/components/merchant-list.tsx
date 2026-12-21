"use client";

import type { CityMerchant } from "@pedilo/api-client";
import { useState } from "react";

import { hasFreeDelivery } from "@/lib/format";

import { MerchantRow } from "./merchant-row";
import { Tracked } from "./tracked";

const FILTERS = [
  { id: "open", label: "Abiertos ahora", test: (m: CityMerchant) => m.openNow },
  { id: "free", label: "Envío gratis", test: hasFreeDelivery },
  { id: "offers", label: "Con ofertas", test: (m: CityMerchant) => m.offer !== null },
];

/** La lista completa con sus filtros. `sponsored`: en un rubro los destacados van primero, con «Publicidad». */
export function MerchantList({
  title,
  merchants,
  rubros,
  sponsored = false,
}: {
  title: string;
  merchants: CityMerchant[];
  rubros: Record<string, { slug: string; name: string }>;
  sponsored?: boolean;
}) {
  const [on, setOn] = useState<string[]>([]);
  const shown = merchants.filter((m) => FILTERS.every((f) => !on.includes(f.id) || f.test(m)));
  if (sponsored) shown.sort((a, b) => (a.featuredRank ?? Infinity) - (b.featuredRank ?? Infinity));

  return (
    <section aria-labelledby="comercios">
      <div className="head">
        <h2 id="comercios">{title}</h2>
        <div className="filters">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={on.includes(f.id)} onClick={() => setOn(on.includes(f.id) ? on.filter((x) => x !== f.id) : [...on, f.id])}>
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div className="rows">
        {shown.map((m) =>
          sponsored && m.featuredRank !== null ? (
            <Tracked key={m.id} ad={{ type: "featured", id: m.id, surface: "LIST" }}>
              <MerchantRow merchant={m} rubro={rubros[m.categoryId]} sponsored />
            </Tracked>
          ) : (
            <MerchantRow key={m.id} merchant={m} rubro={rubros[m.categoryId]} />
          ),
        )}
      </div>
      {shown.length === 0 && <p className="meta">{merchants.length === 0 ? "Todavía no hay comercios acá." : "Ningún comercio cumple con esos filtros."}</p>}
    </section>
  );
}
