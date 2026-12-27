"use client";

import { type CourierPerson, toArgentineMobile } from "@pedilo/domain";
import { MoreH as Ellipsis, Loader as LoaderCircle, Phone } from "reicon-react";
import { useState, useTransition } from "react";
import { FaWhatsapp } from "react-icons/fa";

import { Button, buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import { useRunAction } from "../order-alerts";

import { AccountSheet } from "./account-sheet";
import { type BoardResult, removeTeamCourier } from "./actions";
import { balanceText, balanceTone } from "./balance";
import { SettleForm } from "./settle-form";

/** Una fila por persona: qué está haciendo, cómo está la cuenta y lo que se hace todos los días. */
export function People({ merchantId, people, owner }: { merchantId: string; people: CourierPerson[]; owner: boolean }) {
  const [opened, setOpened] = useState<CourierPerson | null>(null);
  // De afuera, al día y sin nada encima: ya no hay nada que hacer con ellos.
  const past = people.filter((p) => !p.team && p.balanceMinor === 0 && p.carrying.length === 0);
  const current = people.filter((p) => !past.includes(p));
  const team = people.filter((p) => p.team);
  const available = team.filter((p) => p.available).length;
  const row = (p: CourierPerson) => <PersonRow key={p.id} merchantId={merchantId} person={p} owner={owner} onOpen={() => setOpened(p)} />;

  return (
    <section className="grid gap-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        Equipo y cuentas
        {team.length > 0 && (
          <span className="font-normal text-muted-foreground tabular-nums">
            {available} de {team.length} {available === 1 ? "disponible" : "disponibles"}
          </span>
        )}
      </h2>
      {current.length > 0 ? (
        <ul className="divide-y rounded-xl border bg-card">{current.map(row)}</ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {owner ? "Todavía no hay nadie en tu equipo. Tocá «Sumar» y cargá su teléfono." : "Todavía no hay nadie en el equipo."}
        </p>
      )}
      {past.length > 0 && (
        <details>
          <summary className="w-fit cursor-pointer py-1 text-sm text-muted-foreground hover:text-foreground">Anteriores, al día ({past.length})</summary>
          <ul className="mt-2 divide-y rounded-xl border bg-card">{past.map(row)}</ul>
        </details>
      )}
      <AccountSheet merchantId={merchantId} person={opened} onClose={() => setOpened(null)} />
    </section>
  );
}

function statusOf(p: CourierPerson): { text: string; dot: string } {
  if (p.carrying.length > 0) return { text: `Lleva ${p.carrying.join(", ")}`, dot: "bg-violet-500" };
  if (!p.team) return { text: "De Voyya", dot: "bg-transparent ring-1 ring-muted-foreground/50" };
  return p.available ? { text: "Disponible", dot: "bg-emerald-500" } : { text: "Desconectado", dot: "bg-muted-foreground/40" };
}

function PersonRow({ merchantId, person: p, owner, onOpen }: { merchantId: string; person: CourierPerson; owner: boolean; onOpen: () => void }) {
  const status = statusOf(p);
  const mobile = toArgentineMobile(p.phone);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 text-sm md:px-4">
      <div className="flex min-w-32 flex-1 items-center gap-3">
        <span className={cn("size-2 shrink-0 rounded-full", status.dot)} aria-hidden />
        <div className="min-w-0">
          <p className="truncate font-medium">{p.name}</p>
          <p className="text-muted-foreground">{status.text}</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span className={cn("tabular-nums", balanceTone(p.balanceMinor))}>{balanceText(p.balanceMinor)}</span>
        {p.balanceMinor !== 0 && <SettleButton merchantId={merchantId} person={p} />}
      </div>

      <div className="flex items-center gap-1 max-sm:w-full">
        <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className={cn(buttonVariants({ variant: "ghost" }))} aria-label={`Llamar a ${p.name}: ${p.phone}`}>
          <Phone aria-hidden /> <span className="tabular-nums">{p.phone}</span>
        </a>
        {mobile && (
          <a
            href={`https://wa.me/${mobile.slice(1)}`}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }))}
            aria-label={`WhatsApp a ${p.name}`}
            title="WhatsApp"
          >
            <FaWhatsapp aria-hidden />
          </a>
        )}
        <MoreMenu merchantId={merchantId} person={p} owner={owner} onOpen={onOpen} />
      </div>
    </li>
  );
}

/** Saldar en dos toques: el monto y el sentido ya salen de la cuenta. */
function SettleButton({ merchantId, person: p }: { merchantId: string; person: CourierPerson }) {
  const [open, setOpen] = useState(false);
  const owes = p.balanceMinor > 0;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button type="button" variant="outline" aria-label={owes ? `Pagar a ${p.name}` : `Recibí efectivo de ${p.name}`} />}>
        {owes ? "Pagar" : "Recibí"}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3">
        <SettleForm merchantId={merchantId} courierId={p.id} name={p.name} balanceMinor={p.balanceMinor} onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

const ITEM = "rounded-lg px-3 py-2 text-left text-sm hover:bg-muted pointer-coarse:py-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";

function MoreMenu({ merchantId, person: p, owner, onOpen }: { merchantId: string; person: CourierPerson; owner: boolean; onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const runAction = useRunAction();
  const canRemove = owner && p.team;
  if (!p.hasAccount && !canRemove) return null;

  const remove = () =>
    start(async () => {
      const { message } = await runAction<BoardResult>(() => removeTeamCourier(merchantId, p.id));
      if (message) setError(message);
      else setOpen(false);
    });

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setConfirm(false);
        setError(null);
      }}
    >
      <PopoverTrigger render={<Button type="button" variant="ghost" size="icon" className="max-sm:ml-auto" aria-label={`Más acciones de ${p.name}`} />}>
        <Ellipsis aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 gap-0.5 p-1">
        {p.hasAccount && (
          <button
            type="button"
            className={ITEM}
            onClick={() => {
              setOpen(false);
              onOpen();
            }}
          >
            Movimientos y pagos
          </button>
        )}
        {canRemove && (
          <button type="button" disabled={pending} className={cn(ITEM, "flex items-center gap-2 text-destructive")} onClick={() => (confirm ? remove() : setConfirm(true))}>
            {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            {confirm ? "Tocá de nuevo para sacar" : "Sacar del equipo"}
          </button>
        )}
        {error && <p role="alert" className="px-3 py-2 text-xs text-destructive">{error}</p>}
      </PopoverContent>
    </Popover>
  );
}
