import type { MetadataRoute } from "next";

/** El panel se instala como app en el celular y en la compu. El ícono es oscuro para no confundirlo con la app de clientes. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Voyya Admin",
    short_name: "Voyya Admin",
    description: "Lo que espera una decisión y los pedidos en vivo.",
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
    // Manteniendo apretado el ícono.
    shortcuts: [
      { name: "En vivo", url: "/live" },
      { name: "Pedidos", url: "/orders" },
      { name: "Comercios", url: "/merchants" },
    ],
  };
}
