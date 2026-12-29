import { Suspense } from "react";

import { AdEditor } from "@/components/ad-editor";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { TableSkeleton } from "@/components/table-skeleton";

import { saveAd } from "../actions";
import { adEditorData } from "../shared";

type Props = PageProps<"/m/[merchantId]/banners/new">;

// Los datos van dentro de <Suspense>: con Cache Components, leerlos afuera rompe el build.
export default function NewBannerPage({ params }: Props) {
  return (
    <>
      <PageHeader title="Crear publicidad" description="Elegí qué promocionar, dónde y por cuánto tiempo." />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <Editor params={params} />
      </Suspense>
    </>
  );
}

async function Editor({ params }: Pick<Props, "params">) {
  const { merchantId } = await params;
  const data = await adEditorData(merchantId);
  // Con el comercio fuera de la app nadie vería la publicidad: ni se arma ni se cobra (ADR 0128).
  if (data.specs.blockedReason) {
    return (
      <Alert>
        <AlertDescription>{data.specs.blockedReason}</AlertDescription>
      </Alert>
    );
  }
  return <AdEditor action={saveAd.bind(null, merchantId, null)} {...data} />;
}
