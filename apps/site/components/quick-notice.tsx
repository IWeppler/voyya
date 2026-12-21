"use client";

import { parseContact } from "@pedilo/domain";
import { type SubmitEvent, useEffect, useId, useState } from "react";

import { LAUNCH_CITY } from "@/lib/config";
import { sendInterest, visitSource } from "@/lib/interest";

import { Trap } from "./form-fields";

/** El aviso de un solo campo: celular o email (ADR 0108). */
export function QuickNotice({ label, id }: { label: string; id?: string }) {
  // Puede haber más de un formulario en la página: cada campo necesita su id.
  const own = useId();
  const field = id ?? own;
  const help = `${field}-ayuda`;
  const error = `${field}-error`;
  const [state, setState] = useState<{ sending?: boolean; done?: boolean; problem?: string }>({});

  // Recuerda el origen aunque después pase a otra página de la web.
  useEffect(() => void visitSource(), []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.sending) return;
    const data = new FormData(event.currentTarget);
    const contact = String(data.get("contact") ?? "").trim();
    if (!parseContact(contact)) return setState({ problem: "Escribí un celular con característica, sin 0 ni 15, o un email." });
    setState({ sending: true });
    const problem = await sendInterest({
      audience: "CUSTOMER",
      contact,
      city: LAUNCH_CITY,
      source: visitSource(),
      trap: String(data.get("trap") ?? "") || undefined,
    });
    setState(problem ? { problem } : { done: true });
  }

  if (state.done)
    return (
      <p className="notice-done" role="status">
        Listo. Te avisamos el día que abramos.
      </p>
    );

  return (
    <form className="notice" method="post" noValidate onSubmit={submit}>
      <label htmlFor={field}>{label}</label>
      <input
        id={field}
        name="contact"
        placeholder="Tu celular o email"
        autoCapitalize="none"
        maxLength={254}
        aria-invalid={Boolean(state.problem) || undefined}
        aria-describedby={state.problem ? `${help} ${error}` : help}
      />
      <button className="button" type="submit" disabled={state.sending}>
        {state.sending ? "Enviando…" : "Avisame"}
      </button>
      <p className="hint" id={help}>
        Celular con característica (por ejemplo, 3491 555123) o email.
      </p>
      <Trap />
      {state.problem && (
        <p className="error" id={error} role="alert">
          {state.problem}
        </p>
      )}
    </form>
  );
}
