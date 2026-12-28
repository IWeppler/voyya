import {
  checkSurvey,
  cleanSource,
  CUSTOMER_COUNT_FROM,
  DISCOUNT_SPOTS,
  discountSpotsLeft,
  parseContact,
  partialSurvey,
  signupAnswers,
  type SurveyAnswers,
  type SurveyAudience,
} from "@pedilo/domain";
import { and, asc, count, eq, isNotNull, isNull, lte, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { badRequest } from "../../lib/errors";
import { type CustomerAnswers, interestSignups, type InterestSignupRow, type MerchantAnswers, surveyResponses } from "./schema";
import { upsertSignup } from "./service";

/** Cuestionarios para clientes y comercios (ADR 0089). Piden nombre y celular (ADR 0109). */
export interface SurveyInput {
  audience: SurveyAudience;
  answers: SurveyAnswers;
  /** Celular. */
  contact?: string | null | undefined;
  source?: string | null | undefined;
  /** Campo que una persona no ve: si viene con algo, lo llenó un bot. */
  trap?: string | undefined;
}

/** Lo que se le muestra al terminar (ADR 0107). */
export interface SurveyOutcome {
  /** Qué número de vecino es. Solo desde el vecino 20. */
  position: number | null;
  /** Si el comercio entró entre los lugares con descuento (ADR 0115). */
  freeSpot: boolean;
}

export async function saveSurvey(db: Db, input: SurveyInput, now = new Date()): Promise<SurveyOutcome> {
  if (input.trap) return { position: null, freeSpot: false };
  const checked = checkSurvey(input.audience, input.answers);
  if (!checked.ok) throw badRequest("Revisá las respuestas marcadas.", { reason: "INVALID_ANSWERS", fields: checked.errors });
  const { answers } = checked;
  const contact = input.contact?.trim() || null;
  if (!contact) throw badRequest("Dejanos tu celular.", { reason: "CONTACT_REQUIRED" });
  if (!parseContact(contact)?.phone) throw badRequest("Revisá el celular: le faltan o le sobran números.", { reason: "INVALID_CONTACT" });
  return db.transaction(async (tx) => {
    const signupId = await upsertSignup(
      tx,
      {
        contact,
        name: text(answers.personName) ?? undefined,
        source: input.source,
        audience: input.audience,
        answers: signupAnswers(input.audience, answers) as unknown as CustomerAnswers | MerchantAnswers,
      },
      { keepAnswers: true, now },
    );
    const values = { answers, signupId, audience: input.audience };
    const [saved] = await tx
      .insert(surveyResponses)
      .values({ ...values, source: cleanSource(input.source), completedAt: now })
      .onConflictDoUpdate({
        target: surveyResponses.signupId,
        set: { ...values, completedAt: sql`coalesce(${surveyResponses.completedAt}, excluded.completed_at)`, updatedAt: now },
      })
      .returning({ completedAt: surveyResponses.completedAt });
    if (input.audience === "CUSTOMER") {
      const position = await customersSoFar(tx);
      return { position: position >= CUSTOMER_COUNT_FROM ? position : null, freeSpot: false };
    }
    // Quien contesta de nuevo conserva su lugar: se cuenta por la primera vez que la terminó.
    const ahead = await merchantsWithContact(tx, saved!.completedAt!);
    return { position: null, freeSpot: ahead <= DISCOUNT_SPOTS };
  });
}

/**
 * Lo contestado hasta ahora, en cada pantalla (ADR 0119): si no termina, igual se la puede llamar. Nunca pisa un
 * cuestionario terminado, así que no importa si llega después del envío final.
 */
export async function saveSurveyProgress(db: Db, input: SurveyInput, now = new Date()): Promise<void> {
  if (input.trap) return;
  const answers = partialSurvey(input.audience, input.answers);
  const contact = input.contact?.trim() ?? "";
  if (!parseContact(contact)?.phone) throw badRequest("Revisá el celular: le faltan o le sobran números.", { reason: "INVALID_CONTACT" });
  const name = text(answers.personName);
  if (!name) throw badRequest("Dejanos tu nombre.", { reason: "INVALID_ANSWERS" });
  await db.transaction(async (tx) => {
    const signupId = await upsertSignup(
      tx,
      { contact, name, source: input.source, audience: input.audience, answers: {} as InterestSignupRow["answers"] },
      { keepAnswers: true, now },
    );
    await tx
      .insert(surveyResponses)
      .values({ answers, signupId, audience: input.audience, source: cleanSource(input.source), completedAt: null })
      .onConflictDoUpdate({ target: surveyResponses.signupId, set: { answers, updatedAt: now }, setWhere: isNull(surveyResponses.completedAt) });
  });
}

/** Clientes que contestaron: el cuestionario, más quien dejó solo el formulario corto. */
async function customersSoFar(db: DbOrTx): Promise<number> {
  const [surveys, shortOnly] = await Promise.all([
    db.select({ n: count() }).from(surveyResponses).where(and(eq(surveyResponses.audience, "CUSTOMER"), isNotNull(surveyResponses.completedAt))),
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
    .where(and(eq(surveyResponses.audience, "MERCHANT"), isNotNull(surveyResponses.signupId), isNotNull(surveyResponses.completedAt), until && lte(surveyResponses.completedAt, until)));
  return row!.n;
}

/**
 * Los celulares de los comercios con descuento: los primeros que completaron el cuestionario y dejaron celular,
 * con el mismo orden que usa `saveSurvey` (ADR 0107).
 */
export async function freeSpotPhones(db: DbOrTx): Promise<Set<string>> {
  const rows = await db
    .select({ phone: interestSignups.phone })
    .from(surveyResponses)
    .innerJoin(interestSignups, eq(interestSignups.id, surveyResponses.signupId))
    .where(and(eq(surveyResponses.audience, "MERCHANT"), isNotNull(surveyResponses.completedAt)))
    .orderBy(asc(surveyResponses.completedAt))
    .limit(DISCOUNT_SPOTS);
  return new Set(rows.flatMap((r) => (r.phone ? [r.phone] : [])));
}

/** Vecinos anotados, para la web antes de abrir (ADR 0108). Solo el total. */
export const customerCount = (db: Db): Promise<number> => customersSoFar(db);

/** Cuántos lugares con descuento quedan para mostrarle a un comercio antes de contestar. */
export async function freeSpots(db: Db): Promise<number> {
  return discountSpotsLeft(await merchantsWithContact(db));
}

const text = (value: SurveyAnswers[string]) => (typeof value === "string" ? value : null);
