import { normalizeSearch } from "./search";

/**
 * Productos que no se pueden vender en Voyya (ADR 0123): tabaco, vapeadores y todo lo que lleve
 * nicotina. Apple no admite apps que faciliten su venta y Google la restringe.
 */
export const PROHIBITED_PRODUCT_MESSAGE = "No se pueden vender cigarrillos, tabaco ni vapeadores en Voyya.";

const TOBACCO = new RegExp(
  "\\b(" +
    [
      "cigarr(o|os|illo|illos)",
      "tabacos?",
      "habanos",
      "nicotina",
      "snus",
      "vape(s|r|rs|o|ador|adores)?",
      "e ?(cig|liquid|liquido)s?",
      "shisha",
      "hookah",
      "narguiles?",
      "marlboro",
      "philip morris",
      "lucky strike",
      "chesterfield",
      "elf ?bar",
      "iqos",
    ].join("|") +
    ")\\b",
);
/** Golosinas con forma de cigarrillo y perfumes con esa nota: no son tabaco. */
const NOT_TOBACCO = /\b(chocolate|dulce de leche|masa|hojaldre|queso|perfume|fragancia|aroma|vela|difusor)\b/;

/** ¿Alguno de estos textos (nombre, variantes, sección) nombra un producto prohibido? */
export function isProhibitedProduct(...texts: Array<string | null | undefined>): boolean {
  return texts.some((text) => {
    const clean = normalizeSearch(text ?? "");
    return TOBACCO.test(clean) && !NOT_TOBACCO.test(clean);
  });
}
