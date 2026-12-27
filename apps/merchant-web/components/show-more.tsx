"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Muestra los primeros y suma de a tandas: `shown` es cuántos mostrar y `button` va debajo de la lista. */
export function useShowMore(total: number, initial = 5, step = 10) {
  const [count, setCount] = useState(initial);
  const shown = Math.min(count, total);
  const left = total - shown;
  const button =
    total <= initial ? null : (
      <Button type="button" variant="ghost" className="w-full text-muted-foreground" onClick={() => setCount(left > 0 ? count + step : initial)}>
        {left > 0 ? "Ver más" : "Ver menos"}
        {left > 0 && <span className="font-normal tabular-nums">({left})</span>}
      </Button>
    );
  return { shown, button };
}
