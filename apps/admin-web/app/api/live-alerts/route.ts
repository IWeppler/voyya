import { ApiError, unwrap } from "@pedilo/api-client";

import { apiClient } from "@/lib/api";
import { getToken } from "@/lib/session";

const NONE = { unseenOrders: 0, ads: 0, total: 0 };

/**
 * Lo que espera una decisión (ADR 0060 y 0105). Lo consulta el aviso del navbar desde cualquier
 * página del panel; el token queda del lado del servidor.
 */
export async function GET() {
  const token = await getToken();
  if (!token) return Response.json(NONE, { status: 401 });
  try {
    const { unseenOrders, ads, total } = await unwrap(apiClient(token).GET("/v1/admin/pending"));
    return Response.json({ unseenOrders, ads, total }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    const status = err instanceof ApiError && (err.isUnauthorized || err.isForbidden) ? 401 : 502;
    return Response.json(NONE, { status });
  }
}
