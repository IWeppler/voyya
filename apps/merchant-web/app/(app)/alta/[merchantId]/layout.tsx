import { Suspense } from "react";

import { ExitLink, SetupFrame } from "@/components/setup/frame";
import { SetupProgress } from "@/components/setup/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { getMyMerchant } from "@/lib/api";
import { getSetupSteps } from "@/lib/setup";

type Params = LayoutProps<"/alta/[merchantId]">["params"];

/** Alta guiada (ADR 0121): una cosa por pantalla. Cada paso se guarda al avanzar. */
export default function SetupLayout({ children, params }: LayoutProps<"/alta/[merchantId]">) {
  return (
    <SetupFrame
      exit={
        <Suspense fallback={null}>
          <Exit params={params} />
        </Suspense>
      }
      progress={
        <Suspense fallback={<Skeleton className="h-8 w-full lg:h-80" />}>
          <Progress params={params} />
        </Suspense>
      }
    >
      {children}
    </SetupFrame>
  );
}

async function Exit({ params }: { params: Params }) {
  const { merchantId } = await params;
  return <ExitLink href={`/m/${merchantId}`}>Seguir después</ExitLink>;
}

async function Progress({ params }: { params: Params }) {
  const { merchantId } = await params;
  const steps = await getSetupSteps(await getMyMerchant(merchantId));
  return <SetupProgress merchantId={merchantId} done={steps.filter((s) => s.done).map((s) => s.slug)} />;
}
