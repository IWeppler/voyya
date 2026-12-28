import { INTEREST_CATEGORY_LABELS, MERCHANT_DELIVERY_LABELS, WEEKLY_ORDERS_LABELS, WOULD_USE_LABELS } from "./interest";

/**
 * Cuestionarios para clientes y comercios (ADR 0089). Las preguntas se definen una sola vez acá: la
 * web las muestra, la API las valida y el admin las cuenta.
 */
export type SurveyAudience = "CUSTOMER" | "MERCHANT";
export type SurveyAnswers = Record<string, string | string[] | number | undefined>;
/** Ya validadas: solo las que contestó. */
export type SurveyRecord = Record<string, string | string[] | number>;

interface BaseQuestion {
  key: string;
  label: string;
  /** Cómo se nombra en los resultados, donde la pregunta sola no se entiende. */
  title?: string;
  hint?: string;
  optional?: boolean;
  /** Solo se pregunta si se cumple. */
  when?: (a: SurveyAnswers) => boolean;
}
export interface ChoiceQuestion extends BaseQuestion {
  type: "choice";
  options: Record<string, string>;
  /** Cuántas se pueden elegir. 1 = una sola. */
  max: number;
}
export interface NumberQuestion extends BaseQuestion {
  type: "number" | "money";
  max: number;
  /** Cómo se dice que no lo sabe, si se puede. Se guarda `UNSURE`. */
  unsure?: string;
}
export interface TextQuestion extends BaseQuestion {
  type: "text";
  max: number;
}
export type SurveyQuestion = ChoiceQuestion | NumberQuestion | TextQuestion;

export interface SurveyScreen {
  id: string;
  /** Si falta, el título es la primera pregunta. */
  title?: string;
  /** Lo que se cuenta de Voyya antes de preguntar. */
  intro?: string[];
  questions: SurveyQuestion[];
  when?: (a: SurveyAnswers) => boolean;
}

/** Opción que no se combina con otras. */
const NONE = "NONE";
/** Respuesta a una pregunta de número cuando no lo sabe. */
export const UNSURE = "UNSURE";
/** La pantalla del nombre y el celular: va primera, así se puede llamar a quien no termina (ADR 0119). */
export const CONTACT_SCREEN = "contact";
const ordered = (a: SurveyAnswers) => a.orders30d !== NONE;
const sells = (a: SurveyAnswers) => a.weeklyOrders !== NONE;

/** Rangos de cuota mensual para el comercio (ADR 0107): se suman en un gráfico; el texto libre, no. */
export const MONTHLY_FEE_LABELS = {
  NONE: "No pagaría",
  UP_TO_10: "Hasta $10.000",
  FROM_10_TO_20: "Entre $10.000 y $20.000",
  FROM_20_TO_40: "Entre $20.000 y $40.000",
  OVER_40: "Más de $40.000",
} as const;

/** Los rangos por venta son, más o menos, los mismos porcentajes sobre un pedido de $12.000 (ADR 0115). */
export const COMMISSION_RATE_LABELS = {
  NONE: "No pagaría",
  UP_TO_3: "Hasta 3%",
  FROM_3_TO_5: "Entre 3% y 5%",
  FROM_5_TO_10: "Entre 5% y 10%",
  OVER_10: "Más de 10%",
} as const;
export const SALE_FEE_LABELS = {
  NONE: "No pagaría",
  UP_TO_300: "Hasta $300",
  FROM_300_TO_600: "Entre $300 y $600",
  FROM_600_TO_1200: "Entre $600 y $1.200",
  OVER_1200: "Más de $1.200",
} as const;

const PERSON_NAME: TextQuestion = { type: "text", key: "personName", label: "Tu nombre", max: 80 };
/** Farmacias no sumamos por ahora: quien tenga una la escribe en «Otra cosa». */
const { PHARMACY: _, ...withoutPharmacy } = INTEREST_CATEGORY_LABELS;
export const SURVEY_CATEGORIES = withoutPharmacy;

// Pocas pantallas, aunque alguna tenga dos preguntas: ver muchos pasos hace abandonar.
export const SURVEYS: Record<SurveyAudience, SurveyScreen[]> = {
  CUSTOMER: [
    { id: CONTACT_SCREEN, title: "¿Quién sos?", questions: [PERSON_NAME] },
    {
      id: "frequency",
      questions: [
        {
          type: "choice",
          key: "orders30d",
          label: "En los últimos 30 días, ¿cuántas veces pediste algo a domicilio?",
          options: { NONE: "Ninguna", ONE_TO_THREE: "Entre 1 y 3", FOUR_TO_TEN: "Entre 4 y 10", MORE_THAN_TEN: "Más de 10" },
          max: 1,
        },
      ],
    },
    {
      id: "last-order",
      when: ordered,
      questions: [
        {
          type: "choice",
          key: "knewMerchant",
          label: "La última vez, ¿ya sabías a quién pedirle?",
          title: "La última vez, ¿ya sabían a quién pedirle?",
          options: { YES: "Sí", BETWEEN_SOME: "Dudaba", NO: "No" },
          max: 1,
        },
        {
          type: "choice",
          key: "searchedIn",
          label: "¿Dónde buscaste el catálogo o el precio?",
          title: "Dónde buscaron el catálogo o el precio",
          options: {
            WHATSAPP: "Por WhatsApp",
            INSTAGRAM: "En Instagram o Facebook",
            GOOGLE: "En Google",
            ASKED: "Le pregunté a alguien",
            KNEW: "Ya lo sabía",
            OTHER: "En otro lado",
          },
          max: 1,
        },
      ],
    },
    {
      id: "problems",
      when: ordered,
      questions: [
        {
          type: "choice",
          key: "problems",
          label: "¿Qué te pasó con ese pedido?",
          title: "Qué les pasó con el último pedido",
          hint: "Podés elegir todas las que quieras",
          options: {
            SLOW_REPLY: "Tardaron en contestar",
            NO_PRICES: "No encontré el catálogo o los precios",
            DELIVERY_COST: "No sabía cuánto salía el envío",
            CLOSED: "Estaba cerrado",
            NO_DELIVERY: "No hacían envíos",
            LATE: "Tardó más de lo que dijeron",
            NONE: "Nada, salió todo bien",
          },
          max: 7,
        },
        {
          type: "choice",
          key: "outcome",
          label: "¿Cómo terminó ese pedido?",
          title: "Cómo terminó ese pedido",
          options: { ORDERED: "Les pedí a ellos", OTHER_MERCHANT: "Le pedí a otro comercio", PICKED_UP: "Lo fui a buscar", GAVE_UP: "No pedí nada" },
          max: 1,
        },
      ],
    },
    {
      id: "voyya",
      title: "Con Voyya pedís sin preguntar",
      intro: ["Ves qué comercios de Tostado están abiertos, el catálogo con precios y cuánto sale el envío. Pagás desde el celular y seguís el pedido hasta tu puerta."],
      questions: [
        { type: "choice", key: "nextOrder", label: "¿Harías tu próximo pedido por Voyya?", title: "¿Harían el próximo pedido por Voyya?", options: WOULD_USE_LABELS, max: 1 },
        {
          type: "text",
          key: "dependsOn",
          label: "¿De qué dependería?",
          title: "De qué dependería",
          when: (a) => a.nextOrder === "MAYBE" || a.nextOrder === "NO",
          max: 300,
          optional: true,
        },
        // Texto libre: el admin junta los que nombran al mismo comercio, para contárselo cuando lo visite.
        { type: "text", key: "wantedMerchant", label: "¿Qué comercio te gustaría encontrar en Voyya?", title: "Qué comercios quieren encontrar", max: 80, optional: true },
      ],
    },
    {
      id: "price",
      questions: [
        {
          type: "choice",
          key: "feeStyle",
          label: "¿Cómo te parecería mejor pagar por usar la app?",
          title: "Cómo preferirían pagar la app",
          hint: "Aparte del envío. Lo estamos definiendo",
          options: {
            PER_ORDER: "Un monto por pedido",
            PERCENT: "Un porcentaje del pedido",
            MONTHLY: "Un abono por mes",
            MERCHANT_PAYS: "Que pague el comercio",
            UNSURE: "No sé, depende",
          },
          max: 1,
        },
        { type: "text", key: "fairPrice", label: "¿Cuánto te parecería justo?", title: "Cuánto les parecería justo", max: 300, optional: true },
      ],
    },
    {
      id: "notify",
      questions: [
        { type: "choice", key: "phoneOs", label: "¿Qué celular tenés?", title: "Qué celular tienen", options: { ANDROID: "Android", IPHONE: "iPhone", UNSURE: "No sé" }, max: 1 },
        {
          type: "choice",
          key: "notify",
          label: "¿Te avisamos cuando Voyya abra en Tostado?",
          title: "Quieren que les avisemos cuando abra",
          options: { YES: "Sí, avisame", NO: "No, gracias" },
          max: 1,
        },
      ],
    },
  ],
  // Primero qué hacen hoy, qué falla y cuánto les cuesta; recién después se cuenta qué es Voyya (ADR 0115).
  MERCHANT: [
    {
      id: CONTACT_SCREEN,
      questions: [{ type: "text", key: "businessName", label: "¿Cómo se llama tu negocio?", max: 80 }, PERSON_NAME],
    },
    {
      id: "orders",
      questions: [
        { type: "choice", key: "category", label: "¿Qué vendés?", title: "Rubro", options: SURVEY_CATEGORIES, max: 1 },
        { type: "text", key: "categoryOther", label: "¿Qué cosa?", max: 80, when: (a) => a.category === "OTHER" },
        { type: "choice", key: "weeklyOrders", label: "¿Cuántos pedidos a domicilio hacés por semana?", title: "Pedidos a domicilio por semana", options: WEEKLY_ORDERS_LABELS, max: 1 },
        { type: "choice", key: "delivery", label: "¿Hoy hacés envíos?", title: "Si hacen envíos", options: MERCHANT_DELIVERY_LABELS, max: 1, when: sells },
      ],
    },
    {
      id: "catalog",
      questions: [
        {
          type: "choice",
          key: "menuPlace",
          label: "Si alguien quiere saber qué vendés y a cuánto, ¿dónde lo ve?",
          title: "Dónde se ve qué venden y a cuánto",
          options: {
            ON_REQUEST: "Me lo tiene que preguntar",
            SOCIAL: "En Instagram, Facebook o Marketplace",
            WHATSAPP: "En el catálogo de WhatsApp",
            WEB: "En una web o una app",
            COUNTER: "Solo en el local",
          },
          max: 1,
        },
        {
          type: "choice",
          key: "pricesUpdated",
          label: "¿Cuándo actualizaste por última vez los precios que tenés publicados?",
          title: "Última vez que actualizaron los precios publicados",
          options: { THIS_WEEK: "Esta semana", THIS_MONTH: "Este mes", OLDER: "Hace más de un mes", UNSURE: "No me acuerdo", NOT_PUBLISHED: "No publico precios" },
          max: 1,
        },
      ],
    },
    {
      id: "messages",
      questions: [
        {
          type: "choice",
          key: "priceQuestions",
          label: "¿Cuántas veces por día te preguntan «¿precio?» o «¿tenés?»?",
          title: "Cuántas veces por día les preguntan precio o si tienen algo",
          options: { RARELY: "Casi nunca", UNDER_5: "Menos de 5", FROM_5_TO_20: "Entre 5 y 20", OVER_20: "Más de 20" },
          max: 1,
        },
        {
          type: "choice",
          key: "busyMessages",
          label: "Cuando estás atendiendo a full, ¿qué pasa con los mensajes que entran?",
          title: "Qué pasa con los mensajes cuando están a full",
          options: { RIGHT_AWAY: "Los contesto enseguida", LATER: "Los contesto cuando me libero", SOME_LOST: "Algunos quedan sin contestar" },
          max: 1,
        },
      ],
    },
    {
      id: "slow-reply",
      questions: [
        {
          type: "choice",
          key: "slowReply",
          label: "Si tardás media hora en contestarle a alguien, ¿qué hace esa persona?",
          title: "Qué hace el cliente si tardan media hora en contestar",
          options: { WAITS: "Me espera", BUYS_ELSEWHERE: "Le compra a otro", GONE: "No vuelve a escribir", UNSURE: "No sé" },
          max: 1,
        },
      ],
    },
    {
      id: "lost",
      questions: [
        {
          type: "choice",
          key: "buyersOfTen",
          label: "De cada 10 que preguntan el precio, ¿cuántos terminan comprando?",
          title: "De cada 10 que preguntan el precio, cuántos compran",
          options: { UP_TO_1: "Ninguno o 1", FROM_2_TO_4: "Entre 2 y 4", FROM_5_TO_7: "Entre 5 y 7", OVER_8: "8 o más", UNSURE: "No sé" },
          max: 1,
        },
        { type: "number", key: "lostOrders", label: "La semana pasada, ¿cuántas ventas se te fueron por no contestar a tiempo?", hint: "Más o menos. Si no perdiste ninguna, poné 0", max: 500, unsure: "No sé" },
        { type: "money", key: "ticketMinor", label: "¿De cuánto es una venta tuya?", hint: "Más o menos, en pesos", max: 100_000_000 },
      ],
    },
    {
      id: "voyya",
      title: "Qué es Voyya",
      intro: ["Tu catálogo con precios al día, en una app para todo Tostado. El cliente elige solo, el pedido te llega armado y lo repartís con tu propio delivery o con el que te ofrecemos. ¡Te podemos ayudar a cargar el catálogo!"],
      questions: [
        {
          type: "choice",
          key: "priceStyle",
          label: "¿Cómo preferirías pagar Voyya?",
          title: "Cómo preferirían pagar Voyya",
          hint: "Todavía estamos definiendo el precio y queremos que te cierre",
          options: {
            COMMISSION: "Un porcentaje de cada venta",
            PER_ORDER: "Un monto fijo por cada venta",
            FIXED: "Un monto fijo por mes",
            MIX: "Un fijo bajo por mes más comisión",
            UNSURE: "No sé, depende",
          },
          max: 1,
        },
        // Solo se pregunta cuánto por la forma que eligió (ADR 0115).
        {
          type: "choice",
          key: "commissionRate",
          label: "¿Qué porcentaje de cada venta te parecería justo?",
          title: "Qué porcentaje de cada venta pagarían",
          when: (a) => a.priceStyle === "COMMISSION",
          options: COMMISSION_RATE_LABELS,
          max: 1,
        },
        {
          type: "choice",
          key: "saleFee",
          label: "¿Cuánto te parecería justo pagar por cada venta?",
          title: "Cuánto pagarían por cada venta",
          when: (a) => a.priceStyle === "PER_ORDER",
          options: SALE_FEE_LABELS,
          max: 1,
        },
        {
          type: "choice",
          key: "monthlyFee",
          label: "¿Cuánto te parecería justo pagar por mes?",
          title: "Cuánto pagarían por mes",
          when: (a) => a.priceStyle === "FIXED",
          options: MONTHLY_FEE_LABELS,
          max: 1,
        },
      ],
    },
    {
      id: "launch",
      intro: ["Fecha estimada: jueves 4 de febrero, en Tostado.", "No te preocupes por nada, te ayudamos con todo: cargamos tu catálogo, te mostramos cómo recibir los pedidos y te acompañamos desde el primer día. No hace falta que sepas de tecnología."],
      questions: [
        {
          type: "choice",
          key: "launch",
          label: "¿Contamos con vos para el lanzamiento de la app?",
          title: "Si contamos con ellos para el lanzamiento",
          options: { YES: "Sí, cuenten conmigo", SEE_FIRST: "Primero quiero verla funcionando", NO: "Por ahora no" },
          max: 1,
        },
      ],
    },
  ],
};

/** Desde cuántos clientes se les dice qué número de vecino son: con pocos, el número juega en contra. */
export const CUSTOMER_COUNT_FROM = 20;
/** Los primeros comercios que completan y dejan celular tienen grandes descuentos por un mes (ADR 0115). */
export const DISCOUNT_SPOTS = 5;
export const discountSpotsLeft = (taken: number) => Math.max(0, DISCOUNT_SPOTS - taken);

/** Las pantallas y preguntas que corresponden según lo contestado hasta ahora. */
export const surveyScreens = (audience: SurveyAudience, answers: SurveyAnswers): SurveyScreen[] =>
  SURVEYS[audience]
    .filter((s) => !s.when || s.when(answers))
    .map((s) => ({ ...s, questions: s.questions.filter((q) => !q.when || q.when(answers)) }));

export const surveyQuestions = (audience: SurveyAudience): SurveyQuestion[] => SURVEYS[audience].flatMap((s) => s.questions);

/** Qué tiene de malo una respuesta, o null si está bien. */
export function surveyError(q: SurveyQuestion, value: SurveyAnswers[string]): string | null {
  if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0) || (typeof value === "string" && !value.trim())) {
    return q.optional ? null : q.type === "choice" ? "Elegí una opción." : "Completá este dato.";
  }
  if (q.type === "choice") {
    const picked = Array.isArray(value) ? value : [value];
    if ((q.max === 1) === Array.isArray(value) || !picked.every((v) => typeof v === "string" && Object.hasOwn(q.options, v))) return "Elegí una opción.";
    if (picked.length > 1 && picked.includes(NONE)) return `«${q.options[NONE]}» va sola.`;
    return new Set(picked).size > q.max || picked.length > q.max ? `Elegí hasta ${q.max}.` : null;
  }
  if (q.type === "text") return typeof value !== "string" || value.trim().length > q.max ? `Hasta ${q.max} letras.` : null;
  if (q.unsure && value === UNSURE) return null;
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= q.max ? null : "Escribí un número, sin letras.";
}

/** Valida y deja solo las respuestas de las preguntas que le tocaban. */
export function checkSurvey(
  audience: SurveyAudience,
  answers: SurveyAnswers,
): { ok: true; answers: SurveyRecord } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const clean: SurveyRecord = {};
  for (const q of surveyScreens(audience, answers).flatMap((s) => s.questions)) {
    const value = answers[q.key];
    const error = surveyError(q, value);
    if (error) errors[q.key] = error;
    else if (value !== undefined && value !== "" && !(Array.isArray(value) && value.length === 0)) clean[q.key] = typeof value === "string" ? value.trim() : value;
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, answers: clean };
}

/** Lo que ya se puede guardar de un cuestionario sin terminar: solo las respuestas que están bien (ADR 0119). */
export function partialSurvey(audience: SurveyAudience, answers: SurveyAnswers): SurveyRecord {
  const questions = surveyScreens(audience, answers).flatMap((s) => s.questions);
  return Object.fromEntries(
    questions.flatMap((q) => {
      const value = answers[q.key];
      if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0) || surveyError(q, value)) return [];
      return [[q.key, typeof value === "string" ? value.trim() : value]];
    }),
  );
}

/** En qué pantalla quedó quien no terminó: la primera a la que le falta algo. Desde 1. */
export function surveyStep(audience: SurveyAudience, answers: SurveyAnswers): { step: number; total: number; title: string } {
  const screens = surveyScreens(audience, answers);
  const found = screens.findIndex((s) => s.questions.some((q) => surveyError(q, answers[q.key]) !== null));
  const index = found === -1 ? screens.length - 1 : found;
  const screen = screens[index]!;
  return { step: index + 1, total: screens.length, title: screen.title ?? screen.questions[0]!.label };
}

const ROUND_MINOR = 500_000;

/** Lo que un comercio deja de vender por mes según sus propios números. Para abajo, a $5.000. */
export function lostPerMonthMinor(lostPerWeek: unknown, ticketMinor: unknown): number | null {
  if (typeof lostPerWeek !== "number" || typeof ticketMinor !== "number") return null;
  const total = Math.floor((lostPerWeek * ticketMinor * 52) / 12 / ROUND_MINOR) * ROUND_MINOR;
  return total > 0 ? total : null;
}

const FREQUENCY: Record<string, "WEEKLY" | "MONTHLY" | "RARELY"> = { NONE: "RARELY", ONE_TO_THREE: "MONTHLY", FOUR_TO_TEN: "WEEKLY", MORE_THAN_TEN: "WEEKLY" };

/** Las respuestas del cuestionario con la forma del formulario corto (ADR 0085). */
export function signupAnswers(audience: SurveyAudience, a: SurveyAnswers) {
  return audience === "MERCHANT"
    ? { businessName: a.businessName, category: a.category, delivery: a.delivery ?? NONE, weeklyOrders: a.weeklyOrders }
    : { wouldUse: a.nextOrder, orderFrequency: FREQUENCY[String(a.orders30d)], categories: [] };
}
