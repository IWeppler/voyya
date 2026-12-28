import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { MerchantStatusBadge } from "@/components/merchant-status-badge";
import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { merchantCall } from "@/lib/api";

export default function HomePage() {
  return (
    <Suspense fallback={<TableSkeleton rows={3} />}>
      <MyMerchants />
    </Suspense>
  );
}

const merchantHref = (m: { id: string; status: string }) =>
  m.status === "APPROVED" ? `/m/${m.id}/orders` : m.status === "DRAFT" ? `/alta/${m.id}` : `/m/${m.id}`;

async function MyMerchants() {
  const merchants = await merchantCall((api) => api.GET("/v1/me/merchants"));

  // Con un solo comercio se va directo: a Pedidos si está aprobado, o a seguir el alta donde la dejó.
  if (merchants.length === 1) {
    const only = merchants[0]!;
    redirect(merchantHref(only));
  }

  if (merchants.length === 0) {
    return (
      <Card className="mx-auto w-full max-w-lg">
        <CardHeader>
          <CardTitle>Vendé con Voyya</CardTitle>
          <CardDescription>
            Te guiamos paso a paso.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid justify-items-start gap-5">
          <div className="grid gap-2">
            <p className="font-medium">Tené a mano</p>
            <ul className="grid list-disc gap-1 pl-5 text-muted-foreground">
              <li>Tu CUIT o DNI</li>
              <li>Tu logo y una foto para la portada</li>
              <li>Tus productos con precio y, si tenés, foto</li>
              <li>Tu cuenta de Mercado Pago, para cobrar con tarjeta</li>
            </ul>
          </div>
          <Link href="/onboarding" className={buttonVariants({ size: "lg" })}>
            Empezar
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <PageHeader
        title="Tus comercios"
        actions={
          <Link href="/onboarding" className={buttonVariants({ variant: "outline" })}>
            Registrar otro
          </Link>
        }
      />
      <div className="grid gap-3">
        {merchants.map((m) => (
          <Link key={m.id} href={merchantHref(m)} className="rounded-xl border p-4 transition-colors hover:bg-muted">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">{m.displayName}</span>
              <MerchantStatusBadge status={m.status} />
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
