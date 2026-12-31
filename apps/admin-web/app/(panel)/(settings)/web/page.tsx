import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { adminCall } from "@/lib/api";

import { AppVersionsForm } from "./app-versions-form";
import { SiteInfoForm } from "./site-info-form";
import { SiteOpening } from "./site-opening";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://voyya.vercel.app";

export default function WebSettingsPage() {
  return (
    <>
      <PageHeader title="Web" description="La apertura, el contacto del pie de la web y los links para bajar la app. Los cambios se ven en un par de minutos." />
      <Card>
        <CardHeader>
          <CardTitle>Apertura</CardTitle>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<TableSkeleton rows={2} />}>
            <Opening />
          </Suspense>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <Suspense fallback={<TableSkeleton rows={4} />}>
            <Current />
          </Suspense>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Actualización obligatoria</CardTitle>
          <CardDescription>
            Quien tenga en Android un build más viejo que el mínimo ve «Actualizá Voyya» y no puede usar la app. Poné un número que ya esté
            publicado para todos en Google Play (es el «código de versión»). Para deshacerlo, dejá el campo vacío.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<TableSkeleton rows={2} />}>
            <Versions />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function Opening() {
  const { open } = await adminCall((api) => api.GET("/v1/admin/site-info"));
  return <SiteOpening open={open} siteUrl={SITE_URL} />;
}

async function Versions() {
  const versions = await adminCall((api) => api.GET("/v1/admin/app-versions"));
  return <AppVersionsForm versions={versions} />;
}

async function Current() {
  const info = await adminCall((api) => api.GET("/v1/admin/site-info"));
  return <SiteInfoForm info={info} />;
}
