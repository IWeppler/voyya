import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/config";

/** El catálogo está en voyya.ar (ADR 0139). */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/encuesta/comercios", "/repartidores", "/encuesta"].map((path) => ({ url: `${SITE_URL}${path}` }));
}
