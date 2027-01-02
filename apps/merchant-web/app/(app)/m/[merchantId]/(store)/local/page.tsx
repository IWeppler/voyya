import { formatARS } from "@pedilo/domain";
import Link from "next/link";
import { Suspense } from "react";

import { LocationForm } from "@/components/location-form";
import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { SetupCard } from "@/components/setup/setup-card";
import { TableSkeleton } from "@/components/table-skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { getMyMerchant, getReferenceData, operationsLocked } from "@/lib/api";
import { mainLocation } from "@/lib/location";
import { inSetup } from "@/lib/setup";

import { createBranch, updateBranch } from "../../actions";

type Props = PageProps<"/m/[merchantId]/local">;

/**
 * Dirección, formas de entrega y zonas de envío. Por detrás es la única sucursal del comercio;
 * el panel no habla de sucursales.
 */
export default function LocalPage({ params }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={8} />}>
      <Local params={params} />
    </Suspense>
  );
}

async function Local({ params }: Pick<Props, "params">) {
  const { merchantId } = await params;
  const [merchant, { cities }] = await Promise.all([getMyMerchant(merchantId), getReferenceData()]);
  const branch = mainLocation(merchant);
  const locked = operationsLocked(merchant.status);
  const zonesBase = branch ? `/m/${merchant.id}/branches/${branch.id}/zones` : "";

  return (
    <>
      <PageHeader title="Dirección y envíos" />

      {locked && (
        <Alert>
          <AlertDescription>{locked}</AlertDescription>
        </Alert>
      )}

      {inSetup(merchant.status) && <SetupCard merchant={merchant} />}

      <SettingsSection id="direccion" title="Dirección y formas de entrega">
        {locked ? (
          branch ? (
            <p className="text-sm text-muted-foreground">
              {branch.addressLine} · {branch.acceptsPickup ? "Retiro en el local" : "Sin retiro"} ·{" "}
              {branch.acceptsDelivery ? "Con envío" : "Sin envío"}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Sin dirección cargada.</p>
          )
        ) : (
          <LocationForm
            key={branch?.id ?? "nuevo"}
            action={branch ? updateBranch.bind(null, merchant.id, branch.id) : createBranch.bind(null, merchant.id)}
            cities={cities}
            merchantName={merchant.displayName}
            branch={branch}
          />
        )}
      </SettingsSection>

      {branch && (
        <SettingsSection
          id="zonas"
          title="Zonas de envío"
          description={
            branch.acceptsDelivery
              ? "Cada zona tiene su costo de envío y pedido mínimo."
              : "No tenés activado el envío a domicilio. Activalo arriba, en las formas de entrega, para cargar zonas."
          }
          action={
            branch.acceptsDelivery && !locked && (
              <Link href={`${zonesBase}/new`} className={buttonVariants({ size: "sm" })}>
                Agregar zona
              </Link>
            )
          }
        >
          {branch.acceptsDelivery && (
            <div className="grid gap-2">
              {branch.zones.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay zonas.</p>}
              {branch.zones.map((z) => (
                <div key={z.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                  <div className="grid">
                    <span className="font-medium">
                      {z.name} {!z.active && <span className="font-normal text-muted-foreground">(inactiva)</span>}
                    </span>
                    <span className="text-muted-foreground">
                      Envío {formatARS(z.feeMinor)} · Mínimo {formatARS(z.minOrderMinor)}
                      {z.maxDistanceM !== null && ` · Hasta ${(z.maxDistanceM / 1000).toLocaleString("es-AR")} km`}
                    </span>
                    {z.description && <span className="text-xs text-muted-foreground">{z.description}</span>}
                  </div>
                  {!locked && (
                    <Link href={`${zonesBase}/${z.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      Editar
                    </Link>
                  )}
                </div>
              ))}
            </div>
          )}
        </SettingsSection>
      )}
    </>
  );
}
