import type { MerchantDetail } from "@pedilo/api-client";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSetupSteps, setupPath } from "@/lib/setup";

/** En el panel, mientras no se envió a revisión: qué falta y volver al alta guiada (ADR 0121). */
export async function SetupCard({ merchant }: { merchant: MerchantDetail }) {
  const missing = (await getSetupSteps(merchant)).filter((s) => s.required && !s.done);
  const ready = missing.length === 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{ready ? "Ya podés enviarlo a revisión" : "Terminá de armar tu comercio"}</CardTitle>
        <CardDescription>
          {ready ? "Está todo lo necesario. Dale una última mirada y envialo." : `Falta: ${missing.map((s) => s.title.toLowerCase()).join(", ")}.`}
        </CardDescription>
        <CardAction>
          <Link href={setupPath(merchant.id, ready ? "revisar" : missing[0]!.slug)} className={buttonVariants()}>
            {ready ? "Revisar y enviar" : "Seguir"}
          </Link>
        </CardAction>
      </CardHeader>
    </Card>
  );
}
