import { Suspense } from "react";

import { ClosuresEditor } from "@/components/closures-editor";
import { HoursEditor } from "@/components/hours-editor";
import { NoLocation } from "@/components/no-location";
import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { TableSkeleton } from "@/components/table-skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getMyMerchant, operationsLocked } from "@/lib/api";
import { mainLocation } from "@/lib/location";

import { addClosure, removeClosure, saveHours } from "../../actions";

type Props = PageProps<"/m/[merchantId]/horarios">;

export default function HoursPage({ params }: Props) {
  return (
    <>
      <PageHeader title="Horarios" />
      <Suspense fallback={<TableSkeleton rows={7} />}>
        <Hours params={params} />
      </Suspense>
    </>
  );
}

async function Hours({ params }: Pick<Props, "params">) {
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
      <SettingsSection title="Horario de atención" description="Los días y horas en que recibís pedidos.">
        <HoursEditor action={saveHours.bind(null, merchant.id, branch.id)} hours={branch.hours} disabled={locked !== null} />
      </SettingsSection>
      <SettingsSection title="Cierres excepcionales" description="Feriados o vacaciones: esos días no se toman pedidos.">
        <ClosuresEditor
          closures={branch.closures}
          add={addClosure.bind(null, merchant.id, branch.id)}
          remove={removeClosure.bind(null, merchant.id, branch.id)}
          disabled={locked !== null}
        />
      </SettingsSection>
    </>
  );
}
