import { needsPrice, offerConditions } from "@pedilo/domain";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { PromotionForm } from "@/components/promotion-form";
import { PromotionImageCard } from "@/components/promotion-image-card";
import { TableSkeleton } from "@/components/table-skeleton";
import { getMyMerchant, merchantCall } from "@/lib/api";

import { removePromotionImage, savePromotion, savePromotionImage } from "../actions";

type Props = PageProps<"/m/[merchantId]/promotions/[promotionId]">;

export default function EditPromotionPage({ params }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={8} />}>
      <EditPromotion params={params} />
    </Suspense>
  );
}

async function EditPromotion({ params }: { params: Props["params"] }) {
  const { merchantId, promotionId } = await params;
  const [list, menu, merchant] = await Promise.all([
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/promotions", { params: { path: { merchantId } } }), { notFoundOn404: true }),
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/menu", { params: { path: { merchantId } } })),
    getMyMerchant(merchantId),
  ]);
  const promotion = list.find((p) => p.id === promotionId);
  if (!promotion) notFound();
  const products = menu.products.filter((p) => (p.active && !needsPrice(p)) || promotion.productIds?.includes(p.id)).map((p) => ({ id: p.id, name: p.name, priceMinor: p.fromPriceMinor, imageUrl: p.imageUrl }));
  return (
    <>
      <PageHeader
        title={promotion.kind === "COUPON" ? "Editar cupón" : "Editar oferta"}
        back={{ href: `/m/${merchantId}/promotions`, label: "Volver a Promociones" }}
        description={`Se usó ${promotion.redemptionsCount} ${promotion.redemptionsCount === 1 ? "vez" : "veces"}${promotion.maxRedemptions !== null ? ` de ${promotion.maxRedemptions}` : ""}. Los pedidos ya hechos no cambian.`}
      />
      <PromotionForm
        action={savePromotion.bind(null, merchantId, promotion.id)}
        kind={promotion.kind}
        promotion={promotion}
        products={products}
        merchantName={merchant.displayName}
        merchantImageUrl={merchant.coverUrl}
        cancelHref={`/m/${merchantId}/promotions`}
      />
      {/* Solo las ofertas salen en el inicio de la app; los cupones no tienen tarjeta. */}
      {promotion.kind === "OFFER" && (
        <PromotionImageCard
          image={promotion.image}
          label={promotion.label}
          conditions={offerConditions({ ...promotion, productNames: promotion.productIds && products.filter((p) => promotion.productIds!.includes(p.id)).map((p) => p.name) })}
          merchantName={merchant.displayName}
          upload={savePromotionImage.bind(null, merchantId, promotion.id)}
          remove={removePromotionImage.bind(null, merchantId, promotion.id)}
        />
      )}
    </>
  );
}
