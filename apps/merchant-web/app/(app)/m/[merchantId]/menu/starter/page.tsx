import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getMyMerchant, getStarterStatus } from "@/lib/api";
import { inSetup, setupPath } from "@/lib/setup";

import { Starter } from "./starter";

type Props = PageProps<"/m/[merchantId]/menu/starter">;

// La propuesta de la IA puede tardar (vale para las Server Actions de la página).
export const maxDuration = 90;

/** Desde el catálogo y desde el alta guiada. */
export default function StarterPage({ params }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Props["params"] }) {
  const { merchantId } = await params;
  const [merchant, status] = await Promise.all([getMyMerchant(merchantId), getStarterStatus(merchantId)]);
  const back = inSetup(merchant.status) ? { href: setupPath(merchantId, "productos"), label: "Volver al alta" } : { href: `/m/${merchantId}/menu`, label: "Volver al catálogo" };
  return (
    <>
      <PageHeader title="Armar mi catálogo" description="Elegí qué vendés y te proponemos los productos." back={back} />
      {merchant.status === "SUSPENDED" || !status ? (
        <Alert>
          <AlertDescription>
            {merchant.status === "SUSPENDED" ? "Tu comercio está suspendido: el catálogo no se puede modificar." : "No está disponible por ahora. Podés cargar los productos a mano o con una planilla."}
          </AlertDescription>
        </Alert>
      ) : (
        <Starter merchantId={merchantId} status={status} doneHref={back.href} />
      )}
    </>
  );
}
