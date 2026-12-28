"use client";

import { Loader as LoaderCircle, Plus } from "reicon-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";

import { useBoardAction } from "../order-alerts";

import { addTeamCourier } from "./actions";

/** Sumar a alguien al equipo por su teléfono (ADR 0052). */
export function AddCourier({ merchantId }: { merchantId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button type="button" />}>
        <Plus aria-hidden /> Sumar
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3">
        <AddForm merchantId={merchantId} onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function AddForm({ merchantId, onDone }: { merchantId: string; onDone: () => void }) {
  const [phone, setPhone] = useState("");
  const [state, action, pending] = useBoardAction(async (prev, formData) => {
    const result = await addTeamCourier(merchantId, prev, formData);
    if (result.saved) onDone();
    return result;
  });
  return (
    <form action={action} className="grid gap-2" aria-busy={pending}>
      <PopoverTitle>Sumar por teléfono</PopoverTitle>
      <div className="flex gap-2">
        <Input
          name="phone"
          type="tel"
          autoComplete="off"
          required
          placeholder="3491 555000"
          aria-label="Teléfono del repartidor"
          aria-describedby="add-courier-hint"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <Button type="submit" disabled={pending}>
          {pending && <LoaderCircle className="animate-spin" aria-hidden />}
          Sumar
        </Button>
      </div>
      {state.message ? (
        <p id="add-courier-hint" role="alert" className="text-xs text-destructive">{state.message}</p>
      ) : (
        <p id="add-courier-hint" className="text-xs text-muted-foreground">Tiene que estar aprobado en la app de repartidores.</p>
      )}
    </form>
  );
}
