import type { ResponseUsage } from "openai/resources/responses/responses";

import type { AiConsumption } from "./service";

/**
 * Modelos fijos en el código (ADR 0075): cambiarlos es una decisión de producto, con su medición.
 * Precios en US$ por millón de tokens, que es lo mismo que micro-dólares por token (2026-12-15).
 */
export const STANDARD = { model: "gpt-6-luna", input: 0.1, cached: 0.01, cacheWrite: 0.125, output: 0.5 };
export const DETAILED = { model: "gpt-6-sol", input: 2, cached: 0.2, cacheWrite: 2.5, output: 10 };

/** Lo que gastó una llamada, para `ai_usage`. */
export function consumption(m: typeof STANDARD, u: ResponseUsage | undefined): AiConsumption | null {
  if (!u) return null;
  const cached = u.input_tokens_details?.cached_tokens ?? 0;
  const written = u.input_tokens_details?.cache_write_tokens ?? 0;
  const plain = Math.max(0, u.input_tokens - cached - written);
  const cost = plain * m.input + cached * m.cached + written * m.cacheWrite + u.output_tokens * m.output;
  return { model: m.model, inputTokens: u.input_tokens, outputTokens: u.output_tokens, costMicros: Math.round(cost) };
}
