"use client";

import type { ComponentProps } from "react";

import { Input } from "@/components/ui/input";

/** Pesos enteros: solo deja escribir números. Si se pega «$ 8.500,50», queda 8500. */
export function MoneyInput(props: Omit<ComponentProps<typeof Input>, "type" | "inputMode" | "onInput">) {
  return (
    <Input
      autoComplete="off"
      maxLength={12}
      {...props}
      inputMode="numeric"
      onInput={(e) => {
        const input = e.currentTarget;
        const typed = (e.nativeEvent as InputEvent).inputType !== "insertFromPaste";
        const clean = (typed ? input.value : input.value.replace(/[.,]\d{1,2}\s*$/, "")).replace(/\D/g, "");
        if (clean === input.value) return;
        // El cursor queda donde estaba, no al final.
        const at = input.value.slice(0, input.selectionStart ?? undefined).replace(/\D/g, "").length;
        input.value = clean;
        input.setSelectionRange(at, at);
      }}
    />
  );
}
