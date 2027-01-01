import { AD_ISSUES, type AdReviewKind } from "@pedilo/domain";
import { z } from "zod";

import type { AiConsumption } from "../ai/service";

/** Mirar una imagen de publicidad (ADR 0105). El proveedor queda detrás de `AdReviewer`. */

export const adVerdictSchema = z.object({
  /** Qué se lee en la imagen: obliga a leerla antes de opinar. */
  text: z.string(),
  issues: z.array(z.enum(AD_ISSUES)),
  /** Una oración para el admin. */
  note: z.string(),
});
export type AdVerdict = z.infer<typeof adVerdictSchema>;

export interface AdToReview {
  kind: AdReviewKind;
  image: Buffer;
  merchantName: string;
  category: string;
  /** Solo en una oferta: lo que la app escribe encima («20% menos»). */
  label: string | null;
}

export interface AdReviewer {
  review(ad: AdToReview): Promise<{ verdict: AdVerdict; usage: AiConsumption | null }>;
}

export class AdReviewerError extends Error {
  constructor(
    message: string,
    /** Lo que se gastó igual, o null si no llegó a responder. */
    readonly usage: AiConsumption | null,
  ) {
    super(message);
    this.name = "AdReviewerError";
  }
}
