import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
