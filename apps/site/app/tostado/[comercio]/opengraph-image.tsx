import { getCategories, getMerchant } from "@/lib/catalog";
import { merchantImage } from "@/lib/og";

export const alt = "Menú y precios en Voyya";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ comercio: string }> }) {
  const [page, categories] = await Promise.all([getMerchant((await params).comercio), getCategories()]);
  const found = page && page !== "missing" ? page.merchant : null;
  return merchantImage({
    name: found?.displayName ?? "Voyya",
    rubro: categories?.find((c) => c.id === found?.categoryId)?.name ?? "Comercios de Tostado",
    photoUrl: found?.coverUrl ?? found?.logoUrl ?? null,
  });
}
