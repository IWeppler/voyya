import type { MetadataRoute } from "next";

/** El panel se instala como app. El ícono es blanco para no confundirlo con la app de clientes. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Voyya Comercios",
    short_name: "Comercios",
    description: "Los pedidos, el catálogo y los datos de tu comercio.",
    lang: "es-AR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
