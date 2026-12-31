import type { MerchantDetail } from "@pedilo/api-client";
import { needsPrice } from "@pedilo/domain";
import { isSetupSlug, type SetupSlug, slugAfter, slugBefore } from "@pedilo/web-utils";
import { Check, CreditCard } from "reicon-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { HoursEditor } from "@/components/hours-editor";
import { MerchantForm } from "@/components/merchant-form";
import { PaymentSettingsForm } from "@/components/payment-settings-form";
import { AddressForm } from "@/components/setup/address-form";
import { DeliveryForm } from "@/components/setup/delivery-form";
import { SetupScreen } from "@/components/setup/frame";
import { ProductsStep } from "@/components/setup/products-step";
import { StorePhotos } from "@/components/setup/store-photos";
import { SubmitButton } from "@/components/submit-button";
import { TableSkeleton } from "@/components/table-skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { getMenuPhotoStatus, getMyMerchant, getProductTypes, getReferenceData, getStarterStatus, merchantCall } from "@/lib/api";
import { mainLocation } from "@/lib/location";
import { getMercadoPago, getSetupSteps, inSetup, needsMercadoPago, setupPath } from "@/lib/setup";
import { cn } from "@/lib/utils";

import { SubmitForReview } from "../../../m/[merchantId]/submit-button";
import {
  addProduct,
  connectMercadoPagoStep,
  removeProduct,
  saveAddressStep,
  saveBusinessStep,
  saveDeliveryStep,
  saveHoursStep,
  savePaymentsStep,
  setProductType,
  uploadStorePhoto,
} from "../actions";

type Props = PageProps<"/alta/[merchantId]/[step]">;

export default function SetupStepPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <Step params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Step({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ merchantId, step }, { mp }] = await Promise.all([params, searchParams]);
  if (!isSetupSlug(step)) notFound();
  const merchant = await getMyMerchant(merchantId);
  if (!inSetup(merchant.status)) redirect(`/m/${merchant.id}`);

  return (
    <div className="grid gap-6 pb-6">
      {merchant.status === "REJECTED" && (
        <Alert variant="destructive">
          <AlertTitle>Necesitamos que corrijas algo</AlertTitle>
          <AlertDescription>{merchant.rejectionReason ?? "Revisá tus datos."} Cuando esté, envialo de nuevo desde el último paso.</AlertDescription>
        </Alert>
      )}
      <StepContent step={step} merchant={merchant} mpResult={typeof mp === "string" ? mp : undefined} />
    </div>
  );
}

async function StepContent({ step, merchant, mpResult }: { step: SetupSlug; merchant: MerchantDetail; mpResult: string | undefined }) {
  const id = merchant.id;
  const branch = mainLocation(merchant);
  const backHref = setupPath(id, slugBefore(step) ?? "negocio");
  const nextHref = setupPath(id, slugAfter(step));

  switch (step) {
    case "negocio": {
      const { rubros } = await getReferenceData();
      return (
        <SetupScreen title="Contanos de tu negocio" description="El nombre y el rubro los ven tus clientes. El resto es para verificarte.">
          <MerchantForm action={saveBusinessStep.bind(null, id)} rubros={rubros} merchant={merchant} setup />
        </SetupScreen>
      );
    }

    case "fotos": {
      const { rubros } = await getReferenceData();
      return (
        <SetupScreen title="Ponele cara a tu comercio" description="Así te van a ver en la app.">
          <StorePhotos
            name={merchant.displayName}
            rubro={rubros.find((r) => r.id === merchant.categoryId)?.name ?? null}
            logoUrl={merchant.logoUrl}
            coverUrl={merchant.coverUrl}
            upload={uploadStorePhoto.bind(null, id)}
            backHref={backHref}
            nextHref={nextHref}
          />
        </SetupScreen>
      );
    }

    case "local": {
      const { cities } = await getReferenceData();
      return (
        <SetupScreen title="¿Dónde está tu local?" description="Es la dirección donde se retiran los pedidos y de donde salen los envíos.">
          <AddressForm action={saveAddressStep.bind(null, id)} cities={cities} branch={branch} backHref={backHref} />
        </SetupScreen>
      );
    }

    case "entregas":
      if (!branch) redirect(setupPath(id, "local"));
      return (
        <SetupScreen title="Pedidos y entregas" description="Cómo te piden y cómo le llega al cliente.">
          <DeliveryForm action={saveDeliveryStep.bind(null, id, branch.id)} branch={branch} backHref={backHref} />
        </SetupScreen>
      );

    case "horario":
      if (!branch) redirect(setupPath(id, "local"));
      return (
        <SetupScreen title="¿Cuándo recibís pedidos?" description="Cargá el lunes y copialo a los demás días. Después cambiás los que sean distintos.">
          <HoursEditor action={saveHoursStep.bind(null, id, branch.id)} hours={branch.hours} setupBackHref={backHref} />
        </SetupScreen>
      );

    case "productos": {
      const [menu, photoStatus, productTypes, starter] = await Promise.all([
        merchantCall((api) => api.GET("/v1/merchants/{merchantId}/menu", { params: { path: { merchantId: id } } })),
        getMenuPhotoStatus(id),
        getProductTypes(),
        getStarterStatus(id),
      ]);
      return (
        <SetupScreen
          title="Cargá tus productos"
          description="Con uno alcanza para seguir. Secciones, tamaños y extras los sumás cuando quieras desde el catálogo."
        >
          <ProductsStep
            products={menu.products
              .filter((p) => p.active && p.available)
              .map((p) => ({ id: p.id, name: p.name, priceMinor: p.fromPriceMinor, imageUrl: p.imageUrl, categoryId: p.categoryId }))}
            unpriced={menu.products.filter((p) => p.active && !p.available && needsPrice(p)).length}
            starterHref={starter ? `/m/${id}/menu/starter` : null}
            catalogHref={`/m/${id}/menu`}
            productTypes={productTypes}
            setType={setProductType.bind(null, id)}
            add={addProduct.bind(null, id)}
            remove={removeProduct.bind(null, id)}
            photoImportHref={photoStatus?.available ? `/m/${id}/menu/photo-import` : null}
            importHref={`/m/${id}/menu/import`}
            backHref={backHref}
            nextHref={nextHref}
          />
        </SetupScreen>
      );
    }

    case "cobros":
      return (
        <SetupScreen title="¿Cómo querés cobrar?" description="Conectá Mercado Pago para que te paguen con tarjeta y elegí qué más aceptás.">
          <MercadoPagoCard merchant={merchant} result={mpResult} />
          <PaymentSettingsForm action={savePaymentsStep.bind(null, id)} payment={merchant.payment} setupBackHref={backHref} />
        </SetupScreen>
      );

    case "revisar":
      return <Review merchant={merchant} backHref={backHref} />;
  }
}

async function MercadoPagoCard({ merchant, result }: { merchant: MerchantDetail; result: string | undefined }) {
  const [mp, required] = await Promise.all([getMercadoPago(merchant.id), needsMercadoPago(merchant)]);
  if (!mp.available) return null;
  if (mp.connected) {
    return (
      <div className="flex items-center gap-3 rounded-xl border p-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white" aria-hidden>
          <Check className="size-4" strokeWidth={3} />
        </span>
        <div className="grid gap-0.5">
          <p className="font-medium">Mercado Pago conectado</p>
          <p className="text-sm text-muted-foreground">Los pagos con tarjeta entran a tu cuenta.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="grid gap-4 rounded-xl border p-4 sm:p-5">
      {result === "error" && (
        <Alert variant="destructive">
          <AlertDescription>No se pudo conectar. Probá de nuevo: el link vence a los 10 minutos.</AlertDescription>
        </Alert>
      )}
      <div className="flex gap-3">
        <CreditCard className="mt-0.5 size-6 shrink-0" aria-hidden />
        <div className="grid gap-1">
          <p className="font-medium">Tarjeta, con Mercado Pago</p>
          <p className="text-sm text-pretty text-muted-foreground">
            Te llevamos a Mercado Pago, entrás con tu cuenta, autorizás y volvés acá. La plata entra directo a tu cuenta.
          </p>
          <p className="text-sm text-pretty text-muted-foreground">
            {required
              ? "Podés hacerlo más adelante, pero hasta que lo conectes tu comercio no aparece en la app."
              : "También podés hacerlo más adelante."}
          </p>
        </div>
      </div>
      <form action={connectMercadoPagoStep.bind(null, merchant.id)}>
        <SubmitButton variant="outline" size="lg" pendingText="Abriendo Mercado Pago…">
          Conectar Mercado Pago
        </SubmitButton>
      </form>
    </div>
  );
}

/** Todo junto antes de enviar: qué está, qué falta y qué conviene sumar. */
async function Review({ merchant, backHref }: { merchant: MerchantDetail; backHref: string }) {
  const [steps, mpRequired] = await Promise.all([getSetupSteps(merchant), needsMercadoPago(merchant)]);
  const mpPending = mpRequired && steps.some((s) => s.slug === "cobros" && !s.done);
  const missing = steps.filter((s) => s.required && !s.done);
  const ready = missing.length === 0 && merchant.onboarding.ready;
  return (
    <SetupScreen
      title={ready ? "¡Ya casi! Revisá y envialo" : "Te falta poco"}
      description={
        ready
          ? `El equipo de Voyya lo revisa y, cuando lo aprueba${mpPending ? " y conectás Mercado Pago" : ""}, tu comercio aparece en la app.`
          : "Completá lo que está marcado y vas a poder enviarlo a revisión."
      }
    >
      <ul className="divide-y overflow-hidden rounded-2xl border">
        {steps.map((s) => (
          <li key={s.slug}>
            <Link
              href={setupPath(merchant.id, s.slug)}
              className="flex min-h-14 items-center gap-3 px-4 py-2 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
            >
              <span
                aria-hidden
                className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", s.done ? "bg-emerald-600 text-white" : "border border-dashed border-muted-foreground")}
              >
                {s.done && <Check className="size-3.5" strokeWidth={3} />}
              </span>
              <span className="flex-1 font-medium">{s.title}</span>
              <span className={cn("text-sm", !s.done && s.required ? "font-medium text-destructive" : "text-muted-foreground")}>
                {s.done ? "Editar" : s.required ? "Falta" : s.slug === "cobros" && mpPending ? "Mercado Pago sin conectar" : "Recomendado"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-start justify-between gap-3 border-t pt-5">
        <Link href={backHref} className={buttonVariants({ variant: "ghost", size: "lg" })}>
          Volver
        </Link>
        {ready ? (
          <SubmitForReview merchantId={merchant.id} resubmit={merchant.status === "REJECTED"} />
        ) : (
          missing[0] && (
            <Link href={setupPath(merchant.id, missing[0].slug)} className={buttonVariants({ size: "lg" })}>
              Completar lo que falta
            </Link>
          )
        )}
      </div>
    </SetupScreen>
  );
}
