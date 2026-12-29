"use client";

import type { BranchScheduling } from "@pedilo/api-client";
import { useState } from "react";

import { FormField, fieldA11y } from "@/components/form-field";
import { FormSelect } from "@/components/form-select";
import { Input } from "@/components/ui/input";
import { leadOptions, maxDaysOptions, ORDER_MODES, type OrderMode, orderModeOf, suggestedLead } from "@/lib/order-mode";

/**
 * «¿Cómo recibís pedidos?» (ADR 0122): en el momento, por encargo o las dos cosas. Solo si hay encargos
 * se pregunta la anticipación; los límites van en «Local y entregas» (`limits`), no en el alta.
 */
export function OrderModeFields({
  scheduling,
  errors = {},
  limits = false,
  unanswered = false,
  disabled,
}: {
  scheduling: BranchScheduling;
  errors?: Record<string, string> | undefined;
  limits?: boolean;
  /** Primera vez en el alta: nada elegido, para que lo decida el comercio. */
  unanswered?: boolean;
  disabled?: boolean;
}) {
  const [mode, setMode] = useState<OrderMode | null>(unanswered ? null : orderModeOf(scheduling));
  const [lead, setLead] = useState(scheduling.leadMinutes);
  // Con qué arranca la lista: cambia al elegir otra forma, no con cada anticipación.
  const [initialLead, setInitialLead] = useState(scheduling.leadMinutes);
  const choose = (next: OrderMode) => {
    setMode(next);
    setLead(suggestedLead(next, scheduling));
    setInitialLead(suggestedLead(next, scheduling));
  };
  const days = maxDaysOptions(scheduling.maxDays, lead);
  const defaultDays = days.find((d) => d.value === String(scheduling.maxDays)) ?? days[0];

  return (
    <div className="grid gap-4">
      <fieldset disabled={disabled}>
        <legend className="mb-2 text-sm font-medium">¿Cómo recibís pedidos?</legend>
        <div className="divide-y rounded-xl border">
          {ORDER_MODES.map((m) => (
            <label key={m.id} className="flex cursor-pointer items-center gap-3 p-4 has-disabled:cursor-not-allowed">
              <input
                type="radio"
                name="orderMode"
                value={m.id}
                checked={mode === m.id}
                onChange={() => choose(m.id)}
                required
                className="size-4 shrink-0 accent-primary"
              />
              <span className="grid gap-0.5">
                <span className="font-medium">{m.label}</span>
                <span className="text-sm text-muted-foreground">{m.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {(mode === "MADE_TO_ORDER" || mode === "BOTH") && (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <FormField id="leadMinutes" label="¿Con cuánta anticipación, como mínimo?" error={errors["scheduling.leadMinutes"]}>
            <FormSelect
              key={mode}
              {...fieldA11y("leadMinutes", errors["scheduling.leadMinutes"])}
              options={leadOptions(initialLead)}
              defaultValue={String(initialLead)}
              onValueChange={(v) => setLead(Number(v))}
              disabled={disabled ?? false}
              required
            />
          </FormField>
          {limits && (
            <>
              <FormField id="maxDays" label="¿Hasta cuándo pueden encargar?" error={errors["scheduling.maxDays"]}>
                <FormSelect
                  key={lead}
                  {...fieldA11y("maxDays", errors["scheduling.maxDays"])}
                  options={days}
                  defaultValue={defaultDays?.value ?? "14"}
                  disabled={disabled ?? false}
                  required
                />
              </FormField>
              <FormField id="dayCapacity" label="Máximo por día" error={errors["scheduling.dayCapacity"]} hint="Vacío = sin límite.">
                <Input
                  {...fieldA11y("dayCapacity", errors["scheduling.dayCapacity"], true)}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={500}
                  defaultValue={scheduling.dayCapacity ?? ""}
                  disabled={disabled}
                />
              </FormField>
              <FormField id="slotCapacity" label="Máximo cada media hora" error={errors["scheduling.slotCapacity"]} hint="Vacío = sin límite.">
                <Input
                  {...fieldA11y("slotCapacity", errors["scheduling.slotCapacity"], true)}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={500}
                  defaultValue={scheduling.slotCapacity ?? ""}
                  disabled={disabled}
                />
              </FormField>
            </>
          )}
        </div>
      )}
    </div>
  );
}
