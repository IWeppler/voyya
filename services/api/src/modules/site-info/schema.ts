import { sql } from "drizzle-orm";
import { boolean, check, integer, pgTable, smallint, text, timestamp } from "drizzle-orm/pg-core";

/** Contacto y tiendas que muestra la web (ADR 0108). Una sola fila, editable en el superadmin. */
export const siteInfo = pgTable(
  "site_info",
  {
    id: smallint("id").primaryKey().default(1),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    playStoreUrl: text("play_store_url"),
    appStoreUrl: text("app_store_url"),
    /** La web muestra el catálogo. En false, «Muy pronto» (ADR 0136). */
    open: boolean("open").notNull().default(false),
    /** Número de build de Android desde el que cada app sigue andando (ADR 0114). Null: todas. */
    minCustomerBuild: integer("min_customer_build"),
    minCourierBuild: integer("min_courier_build"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("site_info_single_row", sql`${t.id} = 1`)],
);
