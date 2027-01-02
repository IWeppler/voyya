import type { MerchantDetail } from "@pedilo/api-client";
import { formatTaxId, taxIdLabel } from "@pedilo/domain";
import { ArrowUpRightSquare as ExternalLink } from "reicon-react";
import Link from "next/link";
import { Suspense } from "react";

import { ImageUpload } from "@/components/image-upload";
import { MerchantForm } from "@/components/merchant-form";
import { MerchantStatusBadge } from "@/components/merchant-status-badge";
import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { SetupCard } from "@/components/setup/setup-card";
import { TableSkeleton } from "@/components/table-skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { getMyMerchant, getReferenceData } from "@/lib/api";
import { getLaunchSteps, type LaunchSteps, serverPending } from "@/lib/launch";
import { mainLocation } from "@/lib/location";
import { inSetup } from "@/lib/setup";
import { storeUrl } from "@/lib/store-url";

import { connectMercadoPago, removeMerchantImage, setDeliveryCouriers, updateProfile, uploadMerchantImage } from "../actions";
import { LaunchGuide } from "../launch";

type Params = PageProps<"/m/[merchantId]">["params"];

export default function MerchantHomePage({ params }: PageProps<"/m/[merchantId]">) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <MerchantHome params={params} />
    </Suspense>
  );
}

async function MerchantHome({ params }: { params: Params }) {
  const { merchantId } = await params;
  const [merchant, { rubros, cities }] = await Promise.all([getMyMerchant(merchantId), getReferenceData()]);
  // «Poné tu comercio en marcha» (ADR 0101): con el comercio aprobado.
  const launch = merchant.status === "APPROVED" ? await getLaunchSteps(merchant) : null;
  const rubro = rubros.find((r) => r.id === merchant.categoryId);
  const cityName = new Map(cities.map((c) => [c.id, c.name]));
  const editable = merchant.status !== "PENDING_REVIEW" && merchant.status !== "SUSPENDED";

  return (
    <>
      {/* El resto de «Mi comercio» está en su menú, al costado (layout). */}
      <PageHeader
        title="Datos del comercio"
        description={<MerchantStatusBadge status={merchant.status} />}
        actions={merchant.status === "APPROVED" ? (
          <Link href={storeUrl(merchant.slug)} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
            Ver página pública <ExternalLink aria-hidden="true" />
          </Link>
        ) : undefined}
      />

      <StatusMessage merchant={merchant} launch={launch} />

      {launch && (
        <LaunchGuide
          merchantId={merchant.id}
          merchantName={merchant.displayName}
          cityName={cityName.get(mainLocation(merchant)?.cityId ?? "") ?? null}
          publicHref={storeUrl(merchant.slug)}
          steps={launch}
          connectMercadoPago={connectMercadoPago.bind(null, merchant.id)}
          setDeliveryCouriers={setDeliveryCouriers.bind(null, merchant.id)}
        />
      )}

      {inSetup(merchant.status) && <SetupCard merchant={merchant} />}

      {editable ? (
        <>
          <SettingsSection title="Datos">
            <MerchantForm action={updateProfile.bind(null, merchant.id)} rubros={rubros} merchant={merchant} />
          </SettingsSection>
          <SettingsSection title="Logo y portada" description="Se ven en la app, en la lista de comercios y arriba de tu menú.">
            <div className="grid gap-6">
              <ImageUpload
                label="Logo"
                hint="Es tu foto de perfil: poné el logo de tu comercio, no un plato. Cuadrado, se recorta al centro."
                currentUrl={merchant.logoUrl}
                upload={uploadMerchantImage.bind(null, merchant.id, "logo")}
                remove={removeMerchantImage.bind(null, merchant.id, "logo")}
              />
              <ImageUpload
                label="Portada"
                hint="Horizontal (por ejemplo, el local o un plato). Se recorta a 1600 × 640."
                currentUrl={merchant.coverUrl}
                upload={uploadMerchantImage.bind(null, merchant.id, "cover")}
                remove={removeMerchantImage.bind(null, merchant.id, "cover")}
                aspect="wide"
              />
            </div>
          </SettingsSection>
        </>
      ) : (
        <SettingsSection title="Datos">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <Item label="Rubro">{rubro?.name ?? "—"}</Item>
            <Item label="Razón social">{merchant.legalName}</Item>
            <Item label={taxIdLabel(merchant.taxId)}>
              <span className="font-mono">{formatTaxId(merchant.taxId)}</span>
            </Item>
            <Item label="Contacto">
              {merchant.contactPhone}
              {merchant.contactEmail && <span className="block">{merchant.contactEmail}</span>}
            </Item>
          </dl>
        </SettingsSection>
      )}
    </>
  );
}

function StatusMessage({ merchant, launch }: { merchant: MerchantDetail; launch: LaunchSteps | null }) {
  switch (merchant.status) {
    case "DRAFT":
    // En revisión alcanza con el estado que está bajo el título.
    case "PENDING_REVIEW":
      return null;
    case "REJECTED":
      return (
        <Alert variant="destructive">
          <AlertTitle>Necesitamos que corrijas algo</AlertTitle>
          <AlertDescription>
            {merchant.rejectionReason ?? "Revisá tus datos."} Cuando lo corrijas, volvé a enviarlo a revisión.
          </AlertDescription>
        </Alert>
      );
    case "APPROVED":
      // Mientras falten pasos, la guía dice qué hacer (Mercado Pago incluido, si es obligatorio).
      if (launch && serverPending(launch) > 0) return null;
      // Sin Mercado Pago, cuando la plataforma lo exige, no aparece en la app (ADR 0071).
      if (launch?.payments.required && launch.payments.state !== "connected") {
        return (
          <Alert variant="destructive">
            <AlertTitle>Conectá Mercado Pago para aparecer en la app</AlertTitle>
            <AlertDescription>
              Tu comercio está aprobado, pero los clientes todavía no lo ven: para estar en la app hace falta que puedan pagarte con
              tarjeta. Conectá tu cuenta en <Link href={`/m/${merchant.id}/cobros`} className="font-medium underline">Medios de pago</Link>; vas a
              seguir pudiendo cobrar en efectivo o por transferencia.
            </AlertDescription>
          </Alert>
        );
      }
      return null;
    case "SUSPENDED":
      return (
        <Alert variant="destructive">
          <AlertTitle>Tu comercio está suspendido</AlertTitle>
          <AlertDescription>
            {merchant.rejectionReason ? `Motivo: ${merchant.rejectionReason}. ` : ""}No aparece en la app ni recibe pedidos nuevos;
            podés terminar los que tenías en curso. Contactá al equipo de Voyya.
          </AlertDescription>
        </Alert>
      );
  }
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
