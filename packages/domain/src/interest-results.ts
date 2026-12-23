import { AVAILABILITY_LABELS, INTEREST_CATEGORY_LABELS, type InterestAudience, ORDER_FREQUENCY_LABELS } from "./interest";
import { VEHICLE_LABELS } from "./deliveries";
import { type ChoiceQuestion, signupAnswers, surveyQuestions, type SurveyRecord } from "./surveys";

/**
 * Resultados de lo que se preguntó en la web (ADR 0090). Junta el formulario corto y el cuestionario:
 * lo que preguntan los dos se cuenta una sola vez por persona.
 */
export interface ResultQuestion {
  key: string;
  title: string;
  options: Record<string, string>;
  multiple: boolean;
  /** Las opciones son una escala (nunca → siempre): no se ordenan por cantidad. */
  scale: boolean;
}

const SCALES = new Set(["nextOrder", "weeklyOrders", "priceQuestions", "commissionRate", "saleFee", "monthlyFee"]);

function fromSurvey(audience: "CUSTOMER" | "MERCHANT", ...keys: string[]): ResultQuestion[] {
  const questions = surveyQuestions(audience);
  return keys.map((key) => {
    const q = questions.find((x): x is ChoiceQuestion => x.key === key && x.type === "choice")!;
    return { key, title: q.title ?? q.label, options: q.options, multiple: q.max > 1, scale: SCALES.has(key) };
  });
}

/** Primero lo que más sirve para decidir. */
export const RESULT_QUESTIONS: Record<InterestAudience, ResultQuestion[]> = {
  CUSTOMER: [
    ...fromSurvey("CUSTOMER", "nextOrder", "notify"),
    { key: "categories", title: "Qué pedirían", options: INTEREST_CATEGORY_LABELS, multiple: true, scale: false },
    ...fromSurvey("CUSTOMER", "problems"),
    // Junta «¿cada cuánto pedís?» del formulario corto con los pedidos de los últimos 30 días del cuestionario.
    { key: "orderFrequency", title: "Cada cuánto piden a domicilio", options: ORDER_FREQUENCY_LABELS, multiple: false, scale: true },
    ...fromSurvey("CUSTOMER", "feeStyle", "searchedIn", "outcome", "knewMerchant", "phoneOs"),
  ],
  MERCHANT: [
    // Farmacia ya no se ofrece (SPEC); sigue acá para contar a quien la haya elegido antes.
    { key: "category", title: "Rubros", options: INTEREST_CATEGORY_LABELS, multiple: false, scale: false },
    ...fromSurvey("MERCHANT", "slowReply", "busyMessages", "buyersOfTen", "priceQuestions", "menuPlace", "pricesUpdated", "weeklyOrders", "delivery", "priceStyle", "commissionRate", "saleFee", "monthlyFee", "nextStep"),
  ],
  COURIER: [
    { key: "vehicle", title: "Con qué se mueven", options: VEHICLE_LABELS, multiple: false, scale: false },
    { key: "availability", title: "Cuándo podrían repartir", options: AVAILABILITY_LABELS, multiple: true, scale: false },
  ],
};

/** Todo lo que contestó una persona. Si respondió lo mismo en los dos, vale el cuestionario. */
export function resultAnswers(audience: InterestAudience, short: object | null, survey: SurveyRecord | null): SurveyRecord {
  const answers = { ...short } as SurveyRecord;
  if (audience === "CUSTOMER") {
    if (answers.wouldUse !== undefined) answers.nextOrder = answers.wouldUse;
    const frequency = survey && signupAnswers("CUSTOMER", survey).orderFrequency;
    if (frequency) answers.orderFrequency = frequency;
  }
  // A quien no tiene pedidos a domicilio, el cuestionario no le pregunta si hace envíos.
  if (audience === "MERCHANT" && survey) answers.delivery = "NONE";
  return { ...answers, ...survey };
}

/** Cuántos eligieron cada opción. Solo cuenta a quien contestó esa pregunta. */
export function countAnswers(audience: InterestAudience, people: SurveyRecord[]) {
  return RESULT_QUESTIONS[audience].map(({ key, options }) => {
    const picked = people.flatMap((a) => {
      const chosen = [a[key] ?? []].flat();
      return chosen.length > 0 ? [new Set<string | number>(chosen)] : [];
    });
    return { key, answered: picked.length, counts: Object.keys(options).map((option) => ({ option, count: picked.filter((p) => p.has(option)).length })) };
  });
}

/** «Pizzería Luis», «pizzeria luis.» y «PIZZERIA  LUIS» son el mismo comercio. */
export const merchantNameKey = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Los comercios que nombraron los clientes, del más pedido al menos (ADR 0107). Cada uno se muestra como lo escribió la
 * mayoría. Sirve para decirle a un comercio cuántos vecinos lo quieren en Voyya.
 */
export function wantedMerchants(names: string[], limit = 30): { name: string; count: number }[] {
  const groups = new Map<string, Map<string, number>>();
  for (const raw of names) {
    const key = merchantNameKey(raw);
    if (!key) continue;
    const spellings = groups.get(key) ?? new Map<string, number>();
    const shown = raw.trim().replace(/\s+/g, " ");
    spellings.set(shown, (spellings.get(shown) ?? 0) + 1);
    groups.set(key, spellings);
  }
  return [...groups.values()]
    .map((spellings) => {
      // A igual cantidad, la escrita con más cuidado: con mayúsculas y tildes.
      const care = (name: string) => [...name].filter((ch) => /\p{L}/u.test(ch) && ch !== merchantNameKey(ch)).length;
      const sorted = [...spellings].sort((a, b) => b[1] - a[1] || care(b[0]) - care(a[0]));
      return { name: sorted[0]![0], count: sorted.reduce((sum, [, n]) => sum + n, 0) };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es"))
    .slice(0, limit);
}
