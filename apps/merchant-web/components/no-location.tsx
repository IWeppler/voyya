import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

/** En las páginas de «Mi comercio» que dependen de la dirección, cuando todavía no está cargada. */
export function NoLocation({ merchantId }: { merchantId: string }) {
  return (
    <div className="grid justify-items-start gap-3 text-sm">
      <p className="text-muted-foreground">Primero cargá la dirección de tu local.</p>
      <Link href={`/m/${merchantId}/local`} className={buttonVariants()}>
        Cargar dirección
      </Link>
    </div>
  );
}
