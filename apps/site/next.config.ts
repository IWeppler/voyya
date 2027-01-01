import type { NextConfig } from "next";

/** La app de clientes ocupa voyya.ar (ADR 0139): esta web queda para la encuesta y las altas. */
const CUSTOMER_URL = "https://voyya.ar";

const nextConfig: NextConfig = {
  redirects: async () => [
    // La encuesta ya pide lo mismo y termina en el registro del negocio.
    { source: "/comercios", destination: "/encuesta/comercios", permanent: false },
    { source: "/tostado/:path*", destination: `${CUSTOMER_URL}/tostado/:path*`, permanent: false },
  ],
  // Fotos en almacenamiento local (ADR 0017): la API devuelve `/media/...`, como en los paneles.
  rewrites: async () => [{ source: "/media/:path*", destination: `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/media/:path*` }],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};

export default nextConfig;
