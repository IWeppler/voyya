/**
 * Android App Links (ADR 0108): con esto, un link a un comercio abre la app instalada. La huella sale
 * de Play Console → Integridad de la app → Firma de apps (SHA-256); varias, separadas por coma.
 */
export function GET() {
  const prints = (process.env.ANDROID_CERT_SHA256 ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (prints.length === 0) return new Response(null, { status: 404 });
  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: "ar.voyya.customer", sha256_cert_fingerprints: prints },
    },
  ]);
}
