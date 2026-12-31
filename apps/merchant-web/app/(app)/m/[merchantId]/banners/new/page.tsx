import { Suspense } from "react";

import { AdEditor } from "@/components/ad-editor";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { TableSkeleton } from "@/components/table-skeleton";

import { saveAd } from "../actions";
import { adEditorData } from "../shared";

type Props = PageProps<"/m/[merchantId]/banners/new">;

// Los datos van dentro de <Suspense>: con Cache Components, leerlos afuera rompe el build.
export default function NewBannerPage({ params, searchParams }: Props) {
  return (
    <>
      <PageHeader title="Crear publicidad" description="Elegí qué promocionar, dónde y por cuánto tiempo." />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <Editor params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Editor({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ merchantId }, query] = await Promise.all([params, searchParams]);
  const data = await adEditorData(merchantId);
  // Con el comercio fuera de la app nadie vería la publicidad: ni se arma ni se cobra (ADR 0128).
  if (data.specs.blockedReason) {
    return (
      <Alert>
        <AlertDescription>{data.specs.blockedReason}</AlertDescription>
      </Alert>
    );
  }
  // «Volver a destacar»: abre directo en el lugar, con la duración y la ciudad de la vez anterior.
  const again = query.lugar === "destacado" ? { hours: Number(query.horas) || null, cityId: data.cities.find((c) => c.id === query.ciudad)?.id ?? null } : undefined;
  return <AdEditor action={saveAd.bind(null, merchantId, null)} {...(again && { featuredAgain: again })} {...data} />;
}
