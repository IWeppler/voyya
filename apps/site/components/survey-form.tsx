"use client";

import type { SurveyBody } from "@pedilo/api-client";
import {
  CONTACT_SCREEN,
  CUSTOMER_COUNT_FROM,
  DISCOUNT_SPOTS,
  formatARSWhole,
  lostPerMonthMinor,
  parseContact,
  type SurveyAnswers,
  type SurveyAudience,
  surveyError,
  type SurveyQuestion,
  surveyScreens,
  UNSURE,
} from "@pedilo/domain";
import { type ReactNode, type SubmitEvent, useEffect, useRef, useState } from "react";

import { MERCHANT_SIGNUP_URL, PRIVACY_URL } from "@/lib/config";
import { type FieldErrors, freeSpotsLeft, saveProgress, sendSurvey, type SurveyOutcome, visitSource } from "@/lib/interest";

import { Choices, Errors, Field, LongField, Trap, UnsureOption } from "./form-fields";
import { ShareSurvey } from "./share-survey";
import { ADVANCE_MS, Progress, StepActions, StepTitle } from "./step";

/** Lo contestado se guarda mientras dure la visita: volver atrás en el celular no borra nada. */
const storageKey = (audience: SurveyAudience) => `voyya-cuestionario-6-${audience}`;
interface Draft {
  step: number;
  answers: SurveyAnswers;
  numbers: Record<string, string>;
  contact: string;
}
const EMPTY: Draft = { step: 0, answers: {}, numbers: {}, contact: "" };

function readDraft(audience: SurveyAudience): Draft | null {
  try {
    const saved = window.sessionStorage.getItem(storageKey(audience));
    return saved ? { ...EMPTY, ...(JSON.parse(saved) as Partial<Draft>) } : null;
  } catch {
    return null;
  }
}
function writeDraft(audience: SurveyAudience, draft: Draft | null) {
  try {
    if (draft) window.sessionStorage.setItem(storageKey(audience), JSON.stringify(draft));
    else window.sessionStorage.removeItem(storageKey(audience));
  } catch {
    // Navegador con el almacenamiento bloqueado.
  }
}

/** «$ 12.000» → 12000. Lo que no es un número entero queda como NaN y se marca al avanzar. */
function parseWhole(text: string): number | undefined {
  const digits = text.replace(/[\s$.]/g, "");
  if (!digits) return undefined;
  return /^\d+$/.test(digits) ? Number(digits) : NaN;
}

/** `opening`: el título de la página, que solo va en la primera pantalla. */
export function SurveyForm({ audience, opening }: { audience: SurveyAudience; opening: ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const advance = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [sent, setSent] = useState<({ name: string } & SurveyOutcome) | null>(null);
  /** Lugares con descuento que quedan, solo para comercios. null: no se sabe o no corresponde. */
  const [spots, setSpots] = useState<number | null>(null);

  const { answers, numbers, contact } = draft;
  const screens = surveyScreens(audience, answers);
  const step = Math.min(draft.step, screens.length - 1);
  const screen = screens[step]!;
  const last = step === screens.length - 1;
  const loss = lostPerMonthMinor(answers.lostOrders, answers.ticketMinor);

  useEffect(() => {
    visitSource();
    const saved = readDraft(audience);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage no existe en el servidor
    if (saved) setDraft(saved);
    if (audience === "MERCHANT") void freeSpotsLeft().then(setSpots);
  }, [audience]);
  useEffect(() => {
    if (sent) title.current?.focus();
  }, [sent]);

  /** Al corregir un dato, su aviso se va. */
  const clearError = (key: string) => setErrors((all) => (key in all ? Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)) : all));

  function change(next: Draft) {
    setDraft(next);
    writeDraft(audience, next);
  }
  const answer = (key: string, value: SurveyAnswers[string]) => {
    clearError(key);
    change({ ...draft, step, answers: { ...answers, [key]: value } });
  };
  /** Al tocar la última opción única de la pantalla, pasa sola a la siguiente. */
  const answerAndAdvance = (key: string, value: string) => {
    answer(key, value);
    clearTimeout(advance.current);
    const given = { ...answers, [key]: value };
    // Si en la pantalla queda algo por contestar o para escribir, espera.
    const { questions } = surveyScreens(audience, given)[step]!;
    if (questions.every((q) => q.type === "choice" && given[q.key] !== undefined)) advance.current = setTimeout(() => goTo(step + 1, given), ADVANCE_MS);
  };

  /** Lo que se manda, tanto en cada avance como al final. */
  function body(given: SurveyAnswers): SurveyBody {
    const trap = form.current?.querySelector<HTMLInputElement>("input[name=trap]")?.value;
    // Sin las respuestas vacías, que no viajan en JSON.
    const filled = Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined)) as SurveyBody["answers"];
    return { audience, answers: filled, contact: contact.trim(), source: visitSource(), ...(trap && { trap }) };
  }

  function goTo(next: number, given = answers) {
    clearTimeout(advance.current);
    // Si no termina, igual queda lo que contestó (ADR 0119).
    if (next > step) saveProgress(body(given));
    change({ ...draft, answers: given, step: next });
    setErrors({});
    setFailed(null);
    // Quien usa lector de pantalla o teclado sigue desde el título nuevo.
    requestAnimationFrame(() => title.current?.focus());
  }

  function contactErrors(): FieldErrors {
    if (screen.id !== CONTACT_SCREEN) return {};
    if (parseContact(contact)?.phone) return {};
    return {
      contact: contact.trim() ? "Revisá el celular: le faltan o le sobran números. Por ejemplo: 3491 555123." : "Dejanos tu celular.",
    };
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const found: FieldErrors = contactErrors();
    for (const q of screen.questions) {
      const error = surveyError(q, answers[q.key]);
      if (error) found[q.key] = error;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) {
      const fields = form.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea");
      [...(fields ?? [])].find((f) => f.name in found)?.focus();
      return;
    }
    if (!last) return goTo(step + 1);

    setFailed(null);
    setSending(true);
    const result = await sendSurvey(body(answers));
    setSending(false);
    if ("problem" in result) return setFailed(result.problem);
    writeDraft(audience, null);
    setSent({ name: typeof answers.personName === "string" ? answers.personName.trim() : "", ...result.outcome });
  }

  if (sent) {
    // A quien dijo «Por ahora no» no se lo empuja a registrarse.
    const signup = audience === "MERCHANT" && (answers.launch === "YES" || answers.launch === "SEE_FIRST");
    return (
      <div className="steps">
        <Progress step={1} total={1} />
        <div className="step-body sent">
          <StepTitle id="pregunta" ref={title}>
            {sent.name ? `Listo, ${sent.name}` : "Gracias por contestar"}
          </StepTitle>
          {sent.position !== null && sent.position >= CUSTOMER_COUNT_FROM && (
            <p className="loss">
              <strong>Sos el vecino N.º {sent.position}</strong>
              en sumarse a Voyya en Tostado.
            </p>
          )}
          {sent.freeSpot && (
            <p className="loss">
              <strong>Te tocó un lugar con descuento</strong>
              Tenés grandes descuentos en Voyya por un mes.
            </p>
          )}
          <p>{thanks(audience, answers)}</p>
          {signup && (
            <div className="share">
              <p>Si querés ir adelantando, ya podés cargar tu comercio. Usá el mismo celular que nos dejaste.</p>
              <div className="share-actions">
                <a className="button" href={MERCHANT_SIGNUP_URL}>
                  Registrar mi comercio
                </a>
              </div>
            </div>
          )}
          <ShareSurvey audience={audience} quiet={signup} />
        </div>
      </div>
    );
  }

  const heading = screen.title ? undefined : screen.questions[0];
  return (
    <Errors value={errors}>
      {/* method="post": si alguien envía antes de que cargue la página, los datos no quedan en la dirección. */}
      <form ref={form} className="steps" method="post" noValidate onSubmit={submit} aria-busy={sending}>
        <Progress step={step} total={screens.length} />
        <div className="step-body" key={screen.id}>
          {step === 0 && opening}
          <StepTitle id="pregunta" ref={title}>
            {screen.title ?? heading?.label}
          </StepTitle>
          {screen.intro?.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {spots !== null && spots > 0 && (screen.id === "voyya" || last) && <FreeSpots left={spots} />}
          {screen.questions.map((q) => (
            <Question
              key={q.key}
              question={q}
              labelledBy={q === heading ? "pregunta" : undefined}
              value={answers[q.key]}
              typed={numbers[q.key]}
              onAnswer={(value) => answer(q.key, value)}
              onTap={last ? undefined : (value) => answerAndAdvance(q.key, value)}
              onType={(text, value) => {
                clearError(q.key);
                change({ ...draft, step, answers: { ...answers, [q.key]: value }, numbers: { ...numbers, [q.key]: text } });
              }}
            />
          ))}
          {screen.id === "lost" && (
            <p role="status" className="loss">
              {loss && (
                <>
                  Dejás de vender unos <strong>{formatARSWhole(loss).replace(/\s/g, "")} por mes</strong>
                </>
              )}
            </p>
          )}
          {screen.id === CONTACT_SCREEN && (
            <>
              <Field
                name="contact"
                label="Tu celular"
                placeholder="3491 555123"
                type="tel"
                autoComplete="tel"
                maxLength={30}
                value={contact}
                onChange={(e) => {
                  clearError("contact");
                  change({ ...draft, step, contact: e.target.value });
                }}
              />
              <p className="small">
                Guardamos tus respuestas a medida que avanzás. Son solo para contactarte y las borramos si lo pedís.{" "}
                <a href={PRIVACY_URL}>Política de privacidad</a>
              </p>
            </>
          )}
          <Trap />
          {failed && (
            <p className="problem" role="alert">
              {failed}
            </p>
          )}
          <noscript>
            <p className="problem">Para contestar, activá JavaScript en tu navegador.</p>
          </noscript>
        </div>
        <StepActions first={step === 0} busy={sending} label={sending ? "Enviando…" : last ? "Enviar" : "Siguiente"} onBack={() => goTo(step - 1)} />
      </form>
    </Errors>
  );
}

interface QuestionProps {
  question: SurveyQuestion;
  labelledBy: string | undefined;
  value: SurveyAnswers[string];
  /** El número tal como lo escribió. */
  typed: string | undefined;
  onAnswer: (value: SurveyAnswers[string]) => void;
  /** Al tocar una opción única. */
  onTap: ((value: string) => void) | undefined;
  onType: (text: string, value: number | typeof UNSURE | undefined) => void;
}

function Question({ question: q, value, labelledBy, typed, onAnswer, onTap, onType }: QuestionProps) {
  const label = q.optional ? `${q.label} (opcional)` : q.label;
  const common = { name: q.key, label, labelledBy, hint: q.hint };
  if (q.type === "choice") {
    const picked = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
    const toggle = (option: string) => {
      if (q.max === 1) return onAnswer(option);
      if (picked.includes(option)) return onAnswer(picked.filter((p) => p !== option));
      // «Nada de esto» va sola: elegirla saca las otras, y al revés.
      onAnswer(option === "NONE" ? [option] : [...picked.filter((p) => p !== "NONE"), option]);
    };
    return <Choices {...common} options={q.options} multiple={q.max > 1} picked={picked} onPick={toggle} onTap={q.max === 1 ? onTap : undefined} />;
  }
  if (q.type === "text") {
    const props = { ...common, maxLength: q.max, value: typeof value === "string" ? value : "" };
    return q.max > 80 ? <LongField {...props} onChange={(e) => onAnswer(e.target.value)} /> : <Field {...props} onChange={(e) => onAnswer(e.target.value)} />;
  }
  return (
    <>
      <Field
        {...common}
        inputMode="numeric"
        autoComplete="off"
        maxLength={14}
        value={typed ?? ""}
        onChange={(e) => {
          const whole = parseWhole(e.target.value);
          onType(e.target.value, whole !== undefined && q.type === "money" ? whole * 100 : whole);
        }}
      />
      {q.unsure && <UnsureOption name={q.key} label={q.unsure} picked={value === UNSURE} onPick={(picked) => onType("", picked ? UNSURE : undefined)} />}
    </>
  );
}

/** Los lugares con descuento que quedan (ADR 0115). Con 0 no se muestra. */
function FreeSpots({ left }: { left: number }) {
  return (
    <p className="spots">
      Los primeros {DISCOUNT_SPOTS} comercios tienen grandes descuentos en Voyya por un mes.{" "}
      <strong>
        {left === 1 ? "Queda 1 lugar" : `Quedan ${left} lugares`}
      </strong>
    </p>
  );
}

function thanks(audience: SurveyAudience, a: SurveyAnswers): string {
  if (audience === "CUSTOMER" && a.notify === "YES") return "Te avisamos cuando puedas hacer tu primer pedido.";
  if (audience === "MERCHANT" && a.launch === "YES") return "¡Contamos con vos para el lanzamiento! Te escribimos para coordinar y te ayudamos con todo.";
  if (audience === "MERCHANT" && a.launch === "SEE_FIRST") return "Te escribimos para coordinar. Vamos con tus respuestas, así no te hacemos repetir nada.";
  return "Tus respuestas nos ayudan a armar Voyya como la necesitás.";
}
