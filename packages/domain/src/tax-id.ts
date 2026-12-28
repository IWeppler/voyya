import { formatCuit, isValidCuit, normalizeCuit } from "./cuit";

/**
 * Con qué se identifica el titular de un comercio: CUIT (11 dígitos con verificador) o DNI (7 u 8),
 * para quien todavía no tiene CUIT. Se guardan solo los dígitos: el largo dice cuál es.
 */
export const normalizeTaxId = normalizeCuit;

const isDni = (digits: string) => /^[1-9]\d{6,7}$/.test(digits);

export function isValidTaxId(value: string): boolean {
  return isDni(normalizeTaxId(value)) || isValidCuit(value);
}

export function taxIdLabel(value: string): "CUIT" | "DNI" {
  return isDni(normalizeTaxId(value)) ? "DNI" : "CUIT";
}

/** "20123456786" → "20-12345678-6"; "12345678" → "12.345.678". */
export function formatTaxId(value: string): string {
  const digits = normalizeTaxId(value);
  return isDni(digits) ? digits.replace(/\B(?=(\d{3})+$)/g, ".") : formatCuit(value);
}
