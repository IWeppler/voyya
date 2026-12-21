import type { MetadataRoute } from "next";

import { getCategories, getMerchants } from "@/lib/catalog";
import { SITE_URL } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [merchants, categories] = await Promise.all([getMerchants(), getCategories()]);
  const paths = [
    "",
    "/comercios",
    "/repartidores",
    ...(merchants ?? []).map((m) => `/tostado/${m.slug}`),
    ...(categories ?? []).filter((c) => c.featuredOrder !== null).map((c) => `/tostado/rubro/${c.slug}`),
  ];
  return paths.map((path) => ({ url: `${SITE_URL}${path}` }));
}
