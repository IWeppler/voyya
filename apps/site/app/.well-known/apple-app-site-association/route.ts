/** Universal Links de iPhone (ADR 0108): un link a un comercio abre la app instalada. */
export function GET() {
  const team = process.env.APPLE_TEAM_ID?.trim();
  if (!team) return new Response(null, { status: 404 });
  return Response.json({ applinks: { details: [{ appIDs: [`${team}.ar.voyya.customer`], components: [{ "/": "/tostado/*" }] }] } });
}
