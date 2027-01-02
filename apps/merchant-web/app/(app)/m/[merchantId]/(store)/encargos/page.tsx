import { Suspense } from "react";

import { NoLocation } from "@/components/no-location";
import { PageHeader } from "@/components/page-header";
import { PrepTimeForm } from "@/components/prep-time-form";
import { SchedulingForm } from "@/components/scheduling-form";
import { SettingsSection } from "@/components/settings-section";
import { TableSkeleton } from "@/components/table-skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getMyMerchant, operationsLocked } from "@/lib/api";
import { mainLocation } from "@/lib/location";

import { savePrepTime, saveScheduling } from "../../actions";

type Props = PageProps<"/m/[merchantId]/encargos">;

export default function SchedulingPage({ params }: Props) {
  return (
    <>
      <PageHeader title="Preparación y encargos" />
      <Suspense fallback={<TableSkeleton rows={5} />}>
        <Scheduling params={params} />
      </Suspense>
    </>
  );
}

async function Scheduling({ params }: Pick<Props, "params">) {
  const merchant = await getMyMerchant((await params).merchantId);
  const branch = mainLocation(merchant);
  const locked = operationsLocked(merchant.status);
  if (!branch) return <NoLocation merchantId={merchant.id} />;

  return (
    <>
      {locked && (
        <Alert>
          <AlertDescription>{locked}</AlertDescription>
        </Alert>
      )}
      <SettingsSection title="Tiempo de preparación" description="Con esto la app le muestra al cliente cuánto va a tardar su pedido.">
        <PrepTimeForm action={savePrepTime.bind(null, merchant.id)} prepMinutes={merchant.prepMinutes} disabled={locked !== null} />
      </SettingsSection>
      <SettingsSection
        title="Pedidos en el momento o por encargo"
        description="Por encargo, el cliente elige día y horario dentro de tu horario de atención."
      >
        <SchedulingForm
          action={saveScheduling.bind(null, merchant.id, branch.id)}
          scheduling={branch.scheduling}
          disabled={locked !== null}
        />
      </SettingsSection>
    </>
  );
}
