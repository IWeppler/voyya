"use client";

import { Dialog } from "@base-ui/react/dialog";
import { type CourierPerson, formatARS, withRunningBalance } from "@pedilo/domain";
import { formatDateTime, withConnection } from "@pedilo/web-utils";
import { X } from "reicon-react";
import { useCallback, useEffect, useState } from "react";

import { TableSkeleton } from "@/components/table-skeleton";
import { Button } from "@/components/ui/button";

import { type CourierAccount, getCourierAccount } from "./actions";
import { balanceText } from "./balance";
import { SettleForm } from "./settle-form";

/** Movimientos con un repartidor y registrar cualquier pago, al costado y sin salir de la página. */
export function AccountSheet({ merchantId, person, onClose }: { merchantId: string; person: CourierPerson | null; onClose: () => void }) {
  // Al cerrarse sigue mostrando a la misma persona mientras sale.
  const [last, setLast] = useState(person);
  if (person && person !== last) setLast(person);
  return (
    <Dialog.Root open={person !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-background shadow-xl outline-none transition-[translate,opacity] duration-250 ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:translate-x-full data-ending-style:duration-200 data-starting-style:translate-x-full motion-reduce:data-ending-style:translate-x-0 motion-reduce:data-ending-style:opacity-0 motion-reduce:data-starting-style:translate-x-0 motion-reduce:data-starting-style:opacity-0">
          {last && (
            <>
              <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                <Dialog.Title className="truncate text-base font-semibold">{last.name}</Dialog.Title>
                <Dialog.Close render={<Button type="button" variant="ghost" size="icon" aria-label="Cerrar" />}>
                  <X aria-hidden />
                </Dialog.Close>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                <Account key={last.id} merchantId={merchantId} courierId={last.id} name={last.name} />
              </div>
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** La API manda los últimos 200. */
const ENTRIES_LIMIT = 200;

function Account({ merchantId, courierId, name }: { merchantId: string; courierId: string; name: string }) {
  const [result, setResult] = useState<{ account: CourierAccount } | { message: string } | null>(null);
  const [version, setVersion] = useState(0);
  // Afuera del formulario: si la cuenta cambió, el formulario se rehace y el aviso tiene que quedar.
  const [notice, setNotice] = useState<string | null>(null);
  const load = useCallback(() => withConnection(() => getCourierAccount(merchantId, courierId)), [merchantId, courierId]);

  useEffect(() => {
    let current = true;
    void load().then((r) => {
      if (current) setResult(r);
    });
    return () => {
      current = false;
    };
  }, [load, version]);

  if (!result) return <TableSkeleton rows={6} />;
  if (!("account" in result)) {
    return (
      <div className="grid justify-items-start gap-3 text-sm" role="alert">
        <p>{result.message}</p>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setResult(null);
            setVersion((v) => v + 1);
          }}
        >
          Reintentar
        </Button>
      </div>
    );
  }
  const { account } = result;
  return (
    <div className="grid gap-5">
      <p className="text-xl font-semibold tabular-nums" role="status">
        {balanceText(account.balanceMinor)}
      </p>
      {notice && (
        <p role="alert" className="text-sm text-destructive">
          {notice}
        </p>
      )}
      {/* Con un movimiento más, el formulario arranca de nuevo con el saldo que quedó. */}
      <SettleForm
        key={account.entries[0]?.id}
        full
        merchantId={merchantId}
        courierId={courierId}
        name={name}
        balanceMinor={account.balanceMinor}
        onDone={() => {
          setNotice(null);
          setVersion((v) => v + 1);
        }}
        onFailed={(message) => {
          setNotice(message);
          setVersion((v) => v + 1);
        }}
      />
      <ul className="divide-y text-sm">
        {withRunningBalance(account.balanceMinor, account.entries).map((e) => (
          <li key={e.id} className="flex items-start justify-between gap-4 py-2">
            <div className="min-w-0">
              <p className="break-words">{e.description}</p>
              <p className="text-xs text-muted-foreground">{formatDateTime(e.createdAt)}</p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className="font-medium">
                {e.amountMinor > 0 ? "+" : "−"}
                {formatARS(Math.abs(e.amountMinor))}
              </p>
              <p className="text-xs text-muted-foreground">{balanceText(e.balanceAfterMinor)}</p>
            </div>
          </li>
        ))}
      </ul>
      {account.entries.length >= ENTRIES_LIMIT && <p className="text-xs text-muted-foreground">Últimos {ENTRIES_LIMIT} movimientos.</p>}
    </div>
  );
}
