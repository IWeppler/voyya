import { z } from "zod";

/** De dónde salió una vista o un toque de publicidad (ADR 0108). La app no lo manda: es la de siempre. */
export const eventChannelSchema = z.enum(["APP", "WEB"]).default("APP").describe("WEB: la web pública (ADR 0108)");
export type EventChannel = z.infer<typeof eventChannelSchema>;
