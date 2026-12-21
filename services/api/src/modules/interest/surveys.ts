import {
  checkSurvey,
  cleanSource,
  contactRequired,
  CUSTOMER_COUNT_FROM,
  FREE_MERCHANT_SPOTS,
  freeSpotsLeft,
  signupAnswers,
  type SurveyAnswers,
  type SurveyAudience,
} from "@pedilo/domain";
import { and, asc, count, eq, isNotNull, isNull, lte } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { badRequest } from "../../lib/errors";
import { type CustomerAnswers, interestSignups, type MerchantAnswers, surveyResponses } from "./schema";
import { upsertSignup } from "./service";

/** Cuestionarios para clientes y comercios (ADR 0089). Se pueden contestar sin dejar datos. */
export interface SurveyInput {
  audience: SurveyAudience;
  answers: SurveyAnswers;
  /** Celular, o email si es un cliente. */
  contact?: string | null | undefined;
  source?: string | null | undefined;
  /** Campo que una persona no ve: si viene con algo, lo llenó un bot. */
  trap?: string | undefined;
}

/** Lo que se le muestra al terminar (ADR 0107). */
export interface SurveyOutcome {
  /** Qué número de vecino es. Solo desde el vecino 20. */
  position: number | null;
  /** Si el comercio entró entre los lugares sin cuota. */
  freeSpot: boolean;
}

export async function saveSurvey(db: Db, input: SurveyInput, now = new Date()): Promise<SurveyOutcome> {
  if (input.trap) return { position: null, freeSpot: false };
  const checked = checkSurvey(input.audience, input.answers);
  if (!checked.ok) throw badRequest("Revisá las respuestas marcadas.", { reason: "INVALID_ANSWERS", fields: checked.errors });
  const { answers } = checked;
  const contact = input.contact?.trim() || null;
  if (!contact && contactRequired(input.audience, answers)) {
    throw badRequest(input.audience === "MERCHANT" ? "Dejanos tu celular para escribirte." : "Dejanos tu celular o email para avisarte.", { reason: "CONTACT_REQUIRED" });
  }
  return db.transaction(async (tx) => {
    const signupId = contact
      ? await upsertSignup(
          tx,
          {
            contact,
            name: text(answers.personName) ?? undefined,
            source: input.source,
            audience: input.audience,
            answers: signupAnswers(input.audience, answers) as unknown as CustomerAnswers | MerchantAnswers,
          },
          { keepAnswers: true, now },
        )
      : null;
    const values = { answers, signupId, audience: input.audience };
    const [saved] = await tx
      .insert(surveyResponses)
      .values({ ...values, source: cleanSource(input.source) })
      .onConflictDoUpdate({ target: surveyResponses.signupId, set: { ...values, updatedAt: now } })
      .returning({ createdAt: surveyResponses.createdAt });
    if (input.audience === "CUSTOMER") {
      const position = await customersSoFar(tx);
      return { position: position >= CUSTOMER_COUNT_FROM ? position : null, freeSpot: false };
    }
    // Quien contesta de nuevo conserva su lugar: se cuenta por la primera vez que dejó el celular.
    const ahead = signupId ? await merchantsWithContact(tx, saved!.createdAt) : Infinity;
    return { position: null, freeSpot: ahead <= FREE_MERCHANT_SPOTS };
  });
}

/** Clientes que contestaron: el cuestionario, más quien dejó solo el formulario corto. */
async function customersSoFar(db: DbOrTx): Promise<number> {
  const [surveys, shortOnly] = await Promise.all([
    db.select({ n: count() }).from(surveyResponses).where(eq(surveyResponses.audience, "CUSTOMER")),
    db
      .select({ n: count() })
      .from(interestSignups)
      .leftJoin(surveyResponses, eq(surveyResponses.signupId, interestSignups.id))
      .where(and(eq(interestSignups.audience, "CUSTOMER"), isNull(surveyResponses.id))),
  ]);
  return surveys[0]!.n + shortOnly[0]!.n;
}

/** Comercios que completaron el cuestionario y dejaron celular, hasta `until` si se pasa. */
async function merchantsWithContact(db: DbOrTx, until?: Date): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(surveyResponses)
    .where(and(eq(surveyResponses.audience, "MERCHANT"), isNotNull(surveyResponses.signupId), until && lte(surveyResponses.createdAt, until)));
  return row!.n;
}

/**
 * Los celulares de los comercios que no pagan la cuota: los primeros que completaron el cuestionario y dejaron celular,
 * con el mismo orden que usa `saveSurvey` (ADR 0107).
 */
export async function freeSpotPhones(db: DbOrTx): Promise<Set<string>> {
  const rows = await db
    .select({ phone: interestSignups.phone })
    .from(surveyResponses)
    .innerJoin(interestSignups, eq(interestSignups.id, surveyResponses.signupId))
    .where(eq(surveyResponses.audience, "MERCHANT"))
    .orderBy(asc(surveyResponses.createdAt))
    .limit(FREE_MERCHANT_SPOTS);
  return new Set(rows.flatMap((r) => (r.phone ? [r.phone] : [])));
}

/** Vecinos anotados, para la web antes de abrir (ADR 0108). Solo el total. */
export const customerCount = (db: Db): Promise<number> => customersSoFar(db);

/** Cuántos lugares sin cuota quedan para mostrarle a un comercio antes de contestar. */
export async function freeSpots(db: Db): Promise<number> {
  return freeSpotsLeft(await merchantsWithContact(db));
}

const text = (value: SurveyAnswers[string]) => (typeof value === "string" ? value : null);
