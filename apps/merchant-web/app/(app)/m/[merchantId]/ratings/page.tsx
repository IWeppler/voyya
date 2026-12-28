import type { MerchantRatings } from "@pedilo/api-client";
import { MIN_RATINGS_PUBLIC } from "@pedilo/domain";
import { formatDateTime } from "@pedilo/web-utils";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { pageParam, Pagination } from "@/components/pagination";
import { TableSkeleton } from "@/components/table-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { merchantCall } from "@/lib/api";

type Props = PageProps<"/m/[merchantId]/ratings">;

const PAGE_SIZE = 8;

export default function RatingsPage({ params, searchParams }: Props) {
  return (
    <>
      <PageHeader title="Calificaciones" />
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <Ratings params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const fmt = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * El promedio arriba y, debajo, dos columnas: lo que dicen los clientes y cómo ven el retiro los
 * repartidores. Cada una con sus páginas (`page` y `retiro` en la URL).
 */
async function Ratings({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ merchantId }, query] = await Promise.all([params, searchParams]);
  const page = pageParam(query.page);
  const pickupPage = pageParam(query.retiro);
  const data = await merchantCall(
    (api) =>
      api.GET("/v1/merchants/{merchantId}/ratings", {
        params: { path: { merchantId }, query: { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE, pickupOffset: (pickupPage - 1) * PAGE_SIZE } },
      }),
    { notFoundOn404: true },
  );
  const s = data.summary;
  const href = (next: { page?: number; retiro?: number }) =>
    `/m/${merchantId}/ratings?${new URLSearchParams({ page: String(next.page ?? page), retiro: String(next.retiro ?? pickupPage) })}`;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Promedio</CardTitle>
          <CardDescription>
            {!s
              ? "Todavía no te calificaron. Los clientes pueden hacerlo hasta 14 días después de recibir o retirar su pedido."
              : data.public
                ? "Se muestra en la app junto a tu comercio."
                : `En la app aparece cuando tengas ${MIN_RATINGS_PUBLIC} calificaciones (te faltan ${MIN_RATINGS_PUBLIC - s.count}).`}
          </CardDescription>
        </CardHeader>
        {s && (
          <CardContent className="flex flex-wrap items-center gap-8">
            <div>
              <p className="text-5xl font-semibold tabular-nums">{fmt(s.average)}</p>
              <p className="text-sm text-muted-foreground">
                de 5 · {s.count} {s.count === 1 ? "calificación" : "calificaciones"}
              </p>
            </div>
            <ul className="grid min-w-56 flex-1 gap-1.5" aria-label="Cuántas de cada cantidad de estrellas">
              {[5, 4, 3, 2, 1].map((stars) => {
                const n = s.distribution[stars - 1] ?? 0;
                return (
                  <li key={stars} className="flex items-center gap-2 text-sm">
                    <span className="w-6 tabular-nums">{stars}★</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <span className="block h-full rounded-full bg-foreground" style={{ width: `${(n / s.count) * 100}%` }} />
                    </span>
                    <span className="w-8 text-right tabular-nums text-muted-foreground">{n}</span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        )}
      </Card>

      <div className="@container">
        <div className="grid items-start gap-4 @2xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Lo que dicen tus clientes</CardTitle>
            <CardDescription>Los comentarios solo los ves vos.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-1">
            {data.recent.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">Sin calificaciones todavía.</p>
            ) : (
              <ul className="divide-y">
                {data.recent.map((r) => (
                  <li key={r.id} className="grid gap-1 py-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <Stars value={r.stars} />
                      <span className="text-muted-foreground tabular-nums">
                        {r.orderCode} · {formatDateTime(r.createdAt)}
                      </span>
                    </div>
                    {r.comment && <p>«{r.comment}»</p>}
                  </li>
                ))}
              </ul>
            )}
            <Pagination page={page} pageSize={PAGE_SIZE} total={s?.count ?? 0} label="Páginas de calificaciones" href={(p) => href({ page: p })} />
          </CardContent>
        </Card>

        <PickupRatings pickup={data.pickup} page={pickupPage} href={(p) => href({ retiro: p })} />
        </div>
      </div>
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} de 5 estrellas`} className="tracking-wider">
      {"★".repeat(value)}
      <span className="text-muted-foreground/40">{"★".repeat(5 - value)}</span>
    </span>
  );
}

/** El retiro, calificado por los repartidores de Voyya (ADR 0044). Sin pedido ni repartidor: no se sabe quién fue. */
function PickupRatings({ pickup, page, href }: { pickup: MerchantRatings["pickup"]; page: number; href: (page: number) => string }) {
  const s = pickup.summary;
  return (
    <Card>
      <CardHeader>
        <CardTitle>El retiro, según los repartidores</CardTitle>
        <CardDescription>
          {s
            ? "Si estaba listo, el trato y el embalaje. Es anónimo y no se muestra en la app."
            : pickup.count === 0
              ? "Todavía no te calificaron. Pueden hacerlo después de retirar un pedido."
              : `Te calificaron ${pickup.count} ${pickup.count === 1 ? "vez" : "veces"}. Se ve con ${MIN_RATINGS_PUBLIC}, para que no se sepa quién fue.`}
        </CardDescription>
        {s && (
          <p className="pt-1">
            <span className="text-3xl font-semibold tabular-nums">{fmt(s.average)}</span>{" "}
            <span className="text-sm text-muted-foreground">
              de 5 · {s.count} {s.count === 1 ? "calificación" : "calificaciones"}
            </span>
          </p>
        )}
      </CardHeader>
      {pickup.comments.length > 0 && (
        <CardContent className="grid gap-1">
          <ul className="divide-y border-t">
            {pickup.comments.map((c) => (
              <li key={`${c.createdAt}-${c.comment}`} className="grid gap-1 py-3 text-sm">
                <Stars value={c.stars} />
                <p>«{c.comment}»</p>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={PAGE_SIZE} total={pickup.commentsCount} label="Páginas de comentarios del retiro" href={href} />
        </CardContent>
      )}
    </Card>
  );
}
