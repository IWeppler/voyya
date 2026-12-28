import { Suspense } from "react";

import { MerchantForm } from "@/components/merchant-form";
import { ExitLink, SetupFrame, SetupScreen } from "@/components/setup/frame";
import { SetupSteps } from "@/components/setup/progress";
import { TableSkeleton } from "@/components/table-skeleton";
import { getReferenceData } from "@/lib/api";

import { registerMerchant } from "./actions";

/** Paso 1 del alta guiada: todavía no hay comercio, así que vive fuera de `/alta/[merchantId]`. */
export default function OnboardingPage() {
  return (
    <SetupFrame exit={<ExitLink href="/">Cancelar</ExitLink>} progress={<SetupSteps current="negocio" done={[]} />}>
      <SetupScreen title="Contanos de tu negocio" description="Con estos datos creamos tu comercio. Lo demás lo cargás en los próximos pasos.">
        <Suspense fallback={<TableSkeleton rows={5} />}>
          <RegisterForm />
        </Suspense>
      </SetupScreen>
    </SetupFrame>
  );
}

async function RegisterForm() {
  const { rubros } = await getReferenceData();
  return <MerchantForm action={registerMerchant} rubros={rubros} setup />;
}
