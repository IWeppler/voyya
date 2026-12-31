import Link from "next/link";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { getMenuPhotoStatus, getMyMerchant, getProductTypes, getStarterStatus, merchantCall } from "@/lib/api";
import { inSetup, setupPath } from "@/lib/setup";

import { CatalogTable } from "./catalog-table";
import { ImportButtons } from "./import-dialogs";
import { SectionsPanel } from "./sections-panel";

type Props = PageProps<"/m/[merchantId]/menu">;

// Leer una carta larga puede tardar más de un minuto (vale para las Server Actions de la página).
export const maxDuration = 120;

export default function MenuPage({ params }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={8} />}>
      <Menu params={params} />
    </Suspense>
  );
}

async function Menu({ params }: { params: Props["params"] }) {
  const { merchantId } = await params;
  const [merchant, menu, productTypes, photoStatus, starter] = await Promise.all([
    getMyMerchant(merchantId),
    merchantCall((api) =>
      api.GET("/v1/merchants/{merchantId}/menu", {
        params: { path: { merchantId } },
      }),
    ),
    getProductTypes(),
    getMenuPhotoStatus(merchantId),
    getStarterStatus(merchantId),
  ]);
  const empty = menu.products.length === 0;
  const base = `/m/${merchantId}/menu`;
  const suspended = merchant.status === "SUSPENDED";
  const countBySection = new Map<string, number>();
  for (const p of menu.products) {
    if (p.active && p.sectionId) countBySection.set(p.sectionId, (countBySection.get(p.sectionId) ?? 0) + 1);
  }

  return (
    <>
      <PageHeader
        title="Catálogo"
        description={merchant.displayName}
        actions={
          !suspended && (
            <>
              {starter && !empty && (
                <Link href={`/m/${merchantId}/menu/starter`} className={buttonVariants({ variant: "outline" })}>
                  Armar mi catálogo
                </Link>
              )}
              <ImportButtons merchantId={merchantId} photoStatus={photoStatus} />
              <Link href={`${base}/products/new`} className={buttonVariants({ variant: empty && starter ? "outline" : "default" })}>
                Nuevo producto
              </Link>
            </>
          )
        }
      />

      {suspended ? (
        <Alert variant="destructive">
          <AlertDescription>
            Tu comercio está suspendido: el catálogo no se puede modificar.
          </AlertDescription>
        </Alert>
      ) : (
        merchant.status !== "APPROVED" && (
          <Alert>
            <AlertDescription>
              Podés ir armando el catálogo. Los clientes lo van a ver cuando tu
              comercio esté aprobado.
              {inSetup(merchant.status) && (
                <>
                  {" "}
                  <Link href={setupPath(merchantId)} className="font-medium text-foreground underline underline-offset-4">
                    Seguir con el alta
                  </Link>
                </>
              )}
            </AlertDescription>
          </Alert>
        )
      )}

      {starter && empty && !suspended && (
        <div className="grid justify-items-start gap-4 rounded-2xl border p-5 sm:p-6">
          <div className="grid max-w-prose gap-1">
            <h2 className="text-lg font-semibold tracking-tight">Empezá con el catálogo casi armado</h2>
            <p className="text-pretty text-muted-foreground">
              {starter.packaged
                ? "Elegí qué vendés y traemos los productos del catálogo de Voyya, con foto y código."
                : "Contanos qué vendés y te proponemos los platos. Las bebidas las traemos con foto."}
            </p>
          </div>
          <Link href={`/m/${merchantId}/menu/starter`} className={buttonVariants()}>
            Armar mi catálogo
          </Link>
        </div>
      )}

      <CatalogTable
        merchantId={merchantId}
        sections={menu.sections}
        products={menu.products}
        productTypes={productTypes}
        editable={!suspended}
        priceable={starter?.priceable ?? 0}
        sectionsButton={
          !suspended && (
            <SectionsPanel
              merchantId={merchantId}
              sections={menu.sections}
              counts={Object.fromEntries(countBySection)}
            />
          )
        }
      />
    </>
  );
}
