import { redirect } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/m/[merchantId]/profile">;

/** Mercado Pago, los mails y los avisos de la API traen acá para conectar la cuenta: eso está en «Medios de pago». */
export default function Page({ params, searchParams }: Props) {
  return (
    <Suspense fallback={null}>
      <ToPayments params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ToPayments({ params, searchParams }: Pick<Props, "params" | "searchParams">): Promise<null> {
  const { merchantId } = await params;
  const { mp } = await searchParams;
  redirect(`/m/${merchantId}/cobros${typeof mp === "string" ? `?mp=${encodeURIComponent(mp)}` : ""}`);
}
