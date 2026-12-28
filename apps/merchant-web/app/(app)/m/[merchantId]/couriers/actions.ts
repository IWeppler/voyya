"use server";

import { errorToFormState, type FormState, formValues, optionalText, parsePesosToMinor, text } from "@pedilo/web-utils";
import { revalidatePath } from "next/cache";

import { merchantCall } from "@/lib/api";

/** Como los formularios del tablero (`useRunAction`), que además pueden traer la versión del pulso. */
export type BoardResult = FormState & { version?: string };

const refresh = (merchantId: string): FormState => {
  revalidatePath(`/m/${merchantId}/couriers`);
  revalidatePath(`/m/${merchantId}/orders`); // saldar la cuenta cobra sus pedidos (ADR 0118)
  return { saved: true };
};

/** `expectedBalanceMinor`: el saldo que se veía. Si ya cambió, no se registra: un reintento no lo anota dos veces. */
export async function recordCourierPayment(merchantId: string, courierId: string, expectedBalanceMinor: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const direction = text(formData, "direction");
  // Sin sentido claro no se registra: un pago al revés duplica la deuda y no se puede editar.
  if (direction !== "FROM_COURIER" && direction !== "TO_COURIER") return { message: "Elegí si le pagaste o te entregó efectivo", values };
  const amountMinor = parsePesosToMinor(text(formData, "amount"));
  if (amountMinor === undefined || !Number.isSafeInteger(amountMinor) || amountMinor <= 0) return { message: "Monto inválido", values };
  try {
    await merchantCall((api) =>
      api.POST("/v1/merchants/{merchantId}/courier-balances/{courierId}/payments", {
        params: { path: { merchantId, courierId } },
        body: { direction, amountMinor, note: optionalText(formData, "note") ?? null, expectedBalanceMinor },
      }),
    );
  } catch (err) {
    revalidatePath(`/m/${merchantId}/couriers`); // si la cuenta cambió, que se vea cómo quedó
    return errorToFormState(err, values);
  }
  return refresh(merchantId);
}

export type CourierAccount = Awaited<ReturnType<typeof readAccount>>;
const readAccount = (merchantId: string, courierId: string) =>
  merchantCall((api) => api.GET("/v1/merchants/{merchantId}/courier-balances/{courierId}", { params: { path: { merchantId, courierId } } }));

/** Movimientos con un repartidor: se piden al abrirlos. */
export async function getCourierAccount(merchantId: string, courierId: string): Promise<{ account: CourierAccount } | { message: string }> {
  try {
    return { account: await readAccount(merchantId, courierId) };
  } catch (err) {
    return { message: errorToFormState(err, {}).message ?? "No pudimos cargar los movimientos" };
  }
}

/** Suma un repartidor al equipo por su teléfono (ADR 0052). Solo el dueño. */
export async function addTeamCourier(merchantId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  try {
    await merchantCall((api) =>
      api.POST("/v1/merchants/{merchantId}/couriers", { params: { path: { merchantId } }, body: { phone: text(formData, "phone") } }),
    );
  } catch (err) {
    return errorToFormState(err, values);
  }
  return refresh(merchantId);
}

/** Solo el dueño. */
export async function removeTeamCourier(merchantId: string, courierId: string): Promise<FormState> {
  try {
    await merchantCall((api) =>
      api.DELETE("/v1/merchants/{merchantId}/couriers/{courierId}", { params: { path: { merchantId, courierId } } }),
    );
  } catch (err) {
    return errorToFormState(err, {});
  }
  return refresh(merchantId);
}
