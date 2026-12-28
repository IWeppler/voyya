import type { AdminMerchantDetail } from "@pedilo/api-client";
import { formatARS, formatTaxId, OnboardingIssue, taxIdLabel, toArgentineMobile, VEHICLE_LABELS } from "@pedilo/domain";
import { formatDateTime, ONBOARDING_ISSUE_LABELS, scheduleByDay } from "@pedilo/web-utils";
import { Check } from "reicon-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ContactButton } from "@/components/contacts/contact-button";
import { adminCall } from "@/lib/api";

import { CourierReview } from "./couriers/courier-review";
import { MerchantSignupDecision } from "./merchants/signup-decision";

/** Cuántas altas de cada tipo se resuelven acá; el resto queda en su lista. */
const SHOWN = 10;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export async function MerchantSignups() {
  const [all, rubros, cities] = await Promise.all([
    adminCall((api) => api.GET("/v1/admin/merchants", { params: { query: { status: "PENDING_REVIEW" } } })),
    adminCall((api) => api.GET("/v1/admin/categories", { params: { query: { kind: "MERCHANT" } } })),
    adminCall((api) => api.GET("/v1/admin/cities")),
  ]);
  const merchants = await Promise.all(
    all.slice(0, SHOWN).map((m) => adminCall((api) => api.GET("/v1/admin/merchants/{id}", { params: { path: { id: m.id } } }))),
  );
  const rubroName = new Map(rubros.map((r) => [r.id, r.name]));
  const cityName = new Map(cities.map((c) => [c.id, c.name]));

  return (
    <SignupList
      title={plural(all.length, "comercio por aprobar", "comercios por aprobar")}
      total={all.length}
      href="/merchants?status=PENDING_REVIEW"
    >
      {merchants.map((m) => (
        <Signup
          key={m.id}
          name={m.displayName}
          href={`/merchants/${m.id}`}
          kind={rubroName.get(m.categoryId ?? "")}
          since={m.submittedAt && `Enviado ${formatDateTime(m.submittedAt)}`}
          contact={<ContactButton name={m.displayName} phone={toArgentineMobile(m.contactPhone)} email={m.contactEmail} />}
          decision={
            <MerchantSignupDecision
              merchantId={m.id}
              canApprove={!m.onboarding.problems.some((p) => p.issue === OnboardingIssue.NO_PRODUCTS)}
            />
          }
        >
          {m.branches.map((b) => (
            <p key={b.id}>
              {[
                b.addressLine,
                cityName.get(b.cityId),
                b.acceptsDelivery && "envío a domicilio",
                b.acceptsPickup && "retiro en el local",
              ]
                .filter(Boolean)
                .join(", ")}
            </p>
          ))}
          <p className="text-muted-foreground tabular-nums">
            {m.legalName}, {taxIdLabel(m.taxId)} {formatTaxId(m.taxId)}
          </p>
          <Readiness merchant={m} />
          <details>
            <summary className="w-fit cursor-pointer rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Horarios, zonas de envío y contacto
            </summary>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              {m.branches.map((b) => (
                <div key={b.id} className="grid content-start gap-2">
                  {m.branches.length > 1 && <p className="font-medium">{b.name}</p>}
                  <ul className="tabular-nums">
                    {scheduleByDay(b.hours).map((d) => (
                      <li key={d.weekday} className="flex gap-3">
                        <span className="w-24 shrink-0">{d.label}</span>
                        <span className={d.closed ? "text-muted-foreground" : undefined}>{d.text}</span>
                      </li>
                    ))}
                  </ul>
                  {b.acceptsDelivery && (
                    <ul>
                      {b.zones
                        .filter((z) => z.active)
                        .map((z) => (
                          <li key={z.id}>
                            {z.name}: envío {formatARS(z.feeMinor)}, mínimo {formatARS(z.minOrderMinor)}
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              ))}
              <div className="grid content-start gap-1 break-words">
                <p>Teléfono: {m.contactPhone}</p>
                <p>Email: {m.contactEmail ?? "no dejó"}</p>
                <p>Cuenta del dueño: {m.owner?.email ?? "sin email"}</p>
              </div>
            </div>
          </details>
        </Signup>
      ))}
    </SignupList>
  );
}

/** El checklist del alta: completo, o qué le falta. */
function Readiness({ merchant }: { merchant: AdminMerchantDetail }) {
  const { problems } = merchant.onboarding;
  if (problems.length === 0) {
    return (
      <p className="flex items-center gap-1.5">
        <Check className="size-4 text-(--pedilo-success)" aria-hidden /> Completó todo lo necesario para vender
      </p>
    );
  }
  const branchName = new Map(merchant.branches.map((b) => [b.id, b.name]));
  return (
    <p className="text-destructive">
      Le falta:{" "}
      {problems
        .map((p) => `${p.branchId && merchant.branches.length > 1 ? `${branchName.get(p.branchId)}: ` : ""}${ONBOARDING_ISSUE_LABELS[p.issue]}`)
        .join(" ")}
    </p>
  );
}

export async function CourierSignups() {
  const [all, cities] = await Promise.all([
    adminCall((api) => api.GET("/v1/admin/couriers", { params: { query: { status: "PENDING_REVIEW" } } })),
    adminCall((api) => api.GET("/v1/admin/cities")),
  ]);
  const cityName = new Map(cities.map((c) => [c.id, c.name]));

  return (
    <SignupList
      title={plural(all.length, "repartidor por aprobar", "repartidores por aprobar")}
      total={all.length}
      href="/couriers?status=PENDING_REVIEW"
    >
      {all.slice(0, SHOWN).map((c) => (
        <Signup
          key={c.id}
          name={c.displayName}
          kind={VEHICLE_LABELS[c.vehicle]}
          since={`Se registró ${formatDateTime(c.createdAt)}`}
          contact={<ContactButton name={c.displayName} phone={toArgentineMobile(c.phone)} email={null} />}
          decision={<CourierReview courierId={c.id} status={c.status} />}
        >
          <p className="tabular-nums">
            {[cityName.get(c.cityId), c.phone, `tarifa mínima ${formatARS(c.minFeeMinor)}`].filter(Boolean).join(", ")}
          </p>
          <p className="text-muted-foreground">Verificá identidad y vehículo antes de aprobar.</p>
        </Signup>
      ))}
    </SignupList>
  );
}

function SignupList({ title, total, href, children }: { title: string; total: number; href: string; children: ReactNode }) {
  if (total === 0) return null;
  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="divide-y rounded-xl border">{children}</ul>
      {total > SHOWN && (
        <Link href={href} className="w-fit text-sm underline underline-offset-4">
          Ver los {total - SHOWN} que faltan
        </Link>
      )}
    </div>
  );
}

/** Quién es y qué hace falta para decidir a la izquierda; la decisión a la derecha (abajo en celular). */
function Signup({
  name,
  href,
  kind,
  since,
  contact,
  decision,
  children,
}: {
  name: string;
  href?: string;
  kind?: string;
  since: string | null;
  contact: ReactNode;
  decision: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="grid gap-3 p-4 text-sm md:grid-cols-[minmax(0,1fr)_auto] md:gap-6">
      <div className="grid min-w-0 content-start gap-1 break-words">
        <p>
          {href ? (
            <Link href={href} className="text-base font-semibold underline-offset-4 hover:underline">
              {name}
            </Link>
          ) : (
            <span className="text-base font-semibold">{name}</span>
          )}
          {kind && <span className="ml-2 text-muted-foreground">{kind}</span>}
        </p>
        {since && <p className="text-muted-foreground">{since}</p>}
        {children}
      </div>
      <div className="flex flex-wrap content-start items-start gap-2 md:flex-col md:items-end max-sm:[&_button]:h-11 max-sm:[&_button]:px-4">
        {decision}
        {contact}
      </div>
    </li>
  );
}
