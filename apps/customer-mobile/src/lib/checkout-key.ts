import { checkoutKeys } from "@pedilo/domain";

import { kv } from "./storage";

/** Clave de cada pedido que se está confirmando, guardada en el teléfono (ADR 0114). */
export const pendingCheckout = checkoutKeys(kv, "pedilo.checkout-keys");
