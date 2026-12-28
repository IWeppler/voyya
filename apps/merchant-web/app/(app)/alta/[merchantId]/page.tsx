import { resumeSlug } from "@pedilo/web-utils";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { TableSkeleton } from "@/components/table-skeleton";
import { getMyMerchant } from "@/lib/api";
import { getSetupSteps, inSetup, setupPath } from "@/lib/setup";

/** Retoma el alta donde quedó. */
export default function SetupPage({ params }: PageProps<"/alta/[merchantId]">) {
  return (
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <Resume params={params} />
    </Suspense>
  );
}

async function Resume({ params }: { params: PageProps<"/alta/[merchantId]">["params"] }): Promise<never> {
  const { merchantId } = await params;
  const merchant = await getMyMerchant(merchantId);
  if (!inSetup(merchant.status)) redirect(`/m/${merchant.id}`);
  redirect(setupPath(merchant.id, resumeSlug(await getSetupSteps(merchant))));
}
