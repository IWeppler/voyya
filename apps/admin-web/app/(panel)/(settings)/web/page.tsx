import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { adminCall } from "@/lib/api";

import { SiteInfoForm } from "./site-info-form";

export default function WebSettingsPage() {
  return (
    <>
      <PageHeader title="Web" description="El contacto del pie de la web y los links para bajar la app. Los cambios se ven en un minuto." />
      <Card>
        <CardContent>
          <Suspense fallback={<TableSkeleton rows={4} />}>
            <Current />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function Current() {
  const info = await adminCall((api) => api.GET("/v1/admin/site-info"));
  return <SiteInfoForm info={info} />;
}
