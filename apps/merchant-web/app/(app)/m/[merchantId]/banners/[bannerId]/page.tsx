import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AdEditor } from "@/components/ad-editor";
import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { merchantCall } from "@/lib/api";

import { saveAd } from "../actions";
import { adEditorData } from "../shared";

type Props = PageProps<"/m/[merchantId]/banners/[bannerId]">;

// Los datos van dentro de <Suspense>: con Cache Components, leerlos afuera rompe el build.
export default function EditBannerPage({ params }: Props) {
  return (
    <>
      <PageHeader title="Editar banner" description="Cambiá lo que necesites: lo demás queda como estaba." />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <Editor params={params} />
      </Suspense>
    </>
  );
}

async function Editor({ params }: Pick<Props, "params">) {
  const { merchantId, bannerId } = await params;
  const [banners, data] = await Promise.all([
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/banners", { params: { path: { merchantId } } }), { notFoundOn404: true }),
    adEditorData(merchantId),
  ]);
  const banner = banners.find((b) => b.id === bannerId);
  if (!banner || (banner.status !== "DRAFT" && banner.status !== "REJECTED" && banner.status !== "AWAITING_PAYMENT")) notFound();
  return <AdEditor action={saveAd.bind(null, merchantId, banner.id)} banner={banner} {...data} />;
}
