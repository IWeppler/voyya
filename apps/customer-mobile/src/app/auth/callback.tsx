import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { AuthHeading, AuthScreen, PrimaryButton } from "@/components/auth-ui";
import { Loading } from "@/components/ui";
import { completeSignInFromUrl } from "@/lib/auth";
import { loadDraft, restoreDraft, SIGN_IN_DRAFT } from "@/lib/checkout-draft";
import { takeReturn } from "@/lib/return-to";

/** La app arrancó de nuevo (en la web, Google ocupa la pestaña): abre la pantalla de donde salió. */
async function goBackToStart(router: ReturnType<typeof useRouter>) {
  const path = await takeReturn();
  if (path === "/cart") {
    const draft = await loadDraft(SIGN_IN_DRAFT);
    if (draft) restoreDraft(draft);
  }
  router.replace((path ?? "/") as never);
}

/**
 * Vuelta de un link de ingreso (`pedilo://auth/callback?code=…`, ADR 0026): Google o Apple por
 * navegador, confirmación del email o «¿Olvidaste tu contraseña?». Canjea el código y `_layout`
 * lleva a donde corresponde. En web, Supabase lo canjea solo al cargar.
 *
 * Si el link no sirve (venció, ya se usó o se abrió en otro dispositivo), lo dice y vuelve al
 * ingreso en vez de quedarse cargando.
 */
export default function AuthCallback() {
  const router = useRouter();
  const { code, error_description: providerError } = useLocalSearchParams<{ code?: string; error_description?: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void completeSignInFromUrl(providerError ? undefined : code).then((ok) => {
      if (cancelled) return;
      // Vuelve a donde estaba (por ejemplo, al carrito) en vez de empezar de cero (ADR 0072).
      if (!ok) setFailed(true);
      else if (router.canGoBack()) router.back();
      else void goBackToStart(router);
    });
    return () => {
      cancelled = true;
    };
  }, [code, providerError, router]);

  if (!failed) return <Loading />;
  return (
    <AuthScreen>
      <AuthHeading
        title="Este link ya no sirve"
        lede="Puede que haya vencido, que ya lo hayas usado o que lo abriste en otro dispositivo. Pedí uno nuevo desde este celular."
      />
      <PrimaryButton label="Volver a ingresar" onPress={() => void goBackToStart(router)} />
    </AuthScreen>
  );
}
