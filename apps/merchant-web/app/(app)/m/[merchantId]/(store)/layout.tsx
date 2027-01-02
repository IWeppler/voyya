import { Suspense } from "react";

import { StoreNav } from "@/components/store-nav";
import { getMyMerchant } from "@/lib/api";

type Props = LayoutProps<"/m/[merchantId]">;

/** «Mi comercio»: su menú a la izquierda y, al lado, la página elegida. */
export default function StoreLayout({ children, params }: Props) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
      <Suspense fallback={<div className="h-12" />}>
        <Nav params={params} />
      </Suspense>
      <div className="grid min-w-0 max-w-3xl grid-cols-1 content-start gap-8">{children}</div>
    </div>
  );
}

async function Nav({ params }: Pick<Props, "params">) {
  const merchant = await getMyMerchant((await params).merchantId);
  return <StoreNav merchantId={merchant.id} approved={merchant.status === "APPROVED"} />;
}
