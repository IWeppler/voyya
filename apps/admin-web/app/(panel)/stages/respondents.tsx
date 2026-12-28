"use client";

import { localArgentinePhone } from "@pedilo/domain";
import { useState } from "react";

import { ContactButton } from "@/components/contacts/contact-button";
import { leftAt, names, type Person } from "@/components/contacts/person";
import { PersonPanel } from "@/components/contacts/person-panel";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { shortDay } from "@/lib/day";
import { rowTarget } from "@/lib/row-target";

/** Nombre y celular de cada uno, y si ya contestó el cuestionario (ADR 0109). Al tocar, sus respuestas. */
export function Respondents({ people, hasSurvey }: { people: Person[]; hasSurvey: boolean }) {
  const [open, setOpen] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const person = people.find((p) => p.id === id);
  return (
    <div className="overflow-hidden rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Nombre y celular</TableHead>
            {hasSurvey && <TableHead className="max-sm:hidden">Cuestionario</TableHead>}
            <TableHead className="text-right max-sm:hidden">Se anotó</TableHead>
            <TableHead className="pr-4">
              <span className="sr-only">Escribirle</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {people.map((p) => {
            const { title, owner } = names(p);
            const reach = localArgentinePhone(p.phone) || p.email || "";
            const left = leftAt(p);
            const status = hasSurvey && (
              <Badge variant={p.survey && !left ? "secondary" : "outline"}>{left ? `Quedó en el paso ${left.step} de ${left.total}` : p.survey ? "Contestó" : "Le falta"}</Badge>
            );
            return (
              <TableRow key={p.id} className="relative">
                <TableCell className="w-full max-w-0 py-2 pl-4">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    className={rowTarget}
                    onClick={() => {
                      setId(p.id);
                      setOpen(true);
                    }}
                  >
                    {title}
                  </button>
                  <p className="truncate text-xs text-muted-foreground tabular-nums">{[owner, reach !== title && reach].filter(Boolean).join(", ")}</p>
                  <div className="mt-1 sm:hidden">{status}</div>
                </TableCell>
                {hasSurvey && <TableCell className="max-sm:hidden">{status}</TableCell>}
                <TableCell className="text-right text-muted-foreground tabular-nums max-sm:hidden">{shortDay(p.createdAt)}</TableCell>
                <TableCell className="pr-4">
                  <ContactButton name={title} phone={p.phone} email={p.email} compact className="relative z-10 w-full" />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {person && <PersonPanel person={person} open={open} onOpenChange={setOpen} />}
    </div>
  );
}
