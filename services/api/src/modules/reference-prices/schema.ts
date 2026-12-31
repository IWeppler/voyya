import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Precio de referencia por código de barras (ADR 0134): el típico en los supermercados según Precios
 * Claros (SEPA). Lo reemplaza entero `npm run prices:update`.
 */
export const referencePrices = pgTable("reference_prices", {
  /** Como lo imprime el envase, igual que `products.barcode`. */
  barcode: text("barcode").primaryKey(),
  priceMinor: integer("price_minor").notNull(),
  /** En cuántas cadenas estaba. */
  chains: integer("chains").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});
