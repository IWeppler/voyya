import { redirect } from "next/navigation";
import { Suspense } from "react";

import { MercadoPagoRow } from "@/components/mercado-pago-row";
import { PageHeader } from "@/components/page-header";
import { PaymentSettingsForm } from "@/components/payment-settings-form";
import { SettingsSection } from "@/components/settings-section";
import { TableSkeleton } from "@/components/table-skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getMyMerchant, merchantCall, operationsLocked } from "@/lib/api";
import { inSetup, setupPath } from "@/lib/setup";

import { connectMercadoPago, disconnectMercadoPago, savePaymentSettings } from "../../actions";

type Props = PageProps<"/m/[merchantId]/cobros">;

export default function PaymentsPage({ params, searchParams }: Props) {
  return (
    <>
      <PageHeader title="Medios de pago" />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <Payments params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Payments({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { merchantId } = await params;
  const { mp } = await searchParams;
  const [merchant, mpConnection] = await Promise.all([
    getMyMerchant(merchantId),
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/mercadopago", { params: { path: { merchantId } } })),
  ]);
  // La API siempre vuelve de Mercado Pago al panel: en el alta guiada se sigue en su paso (ADR 0121).
  if (inSetup(merchant.status) && typeof mp === "string") {
    redirect(`${setupPath(merchant.id, "cobros")}?mp=${mp === "connected" ? "connected" : "error"}`);
  }
  const locked = operationsLocked(merchant.status);
  if (locked) {
    return (
      <Alert>
        <AlertDescription>{locked}</AlertDescription>
      </Alert>
    );
  }
  return (
    <SettingsSection title="Cómo te pagan">
      <div className="grid max-w-xl gap-3">
        <MercadoPagoRow
          connection={mpConnection}
          result={typeof mp === "string" ? mp : undefined}
          connect={connectMercadoPago.bind(null, merchant.id)}
          disconnect={disconnectMercadoPago.bind(null, merchant.id)}
        />
        <PaymentSettingsForm action={savePaymentSettings.bind(null, merchant.id)} payment={merchant.payment} />
      </div>
    </SettingsSection>
  );
}
