/** Dirección de la web pública (`apps/site`): ahí están los formularios y el informe. */
export const SITE_URL = (process.env.PUBLIC_SITE_URL || "https://voyya.vercel.app").replace(/\/+$/, "");

/** Panel de comercios (`apps/merchant-web`): a dónde llevan los mensajes al comercio. */
export const MERCHANT_PANEL_URL = (process.env.MERCHANT_PANEL_URL || "https://comercios-voyya.vercel.app").replace(/\/+$/, "");
