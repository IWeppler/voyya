/**
 * Cómo se cuenta una oferta (ADR 0073): el descuento grande una sola vez y, abajo, a qué aplica con
 * nombres reales. El título que escribió el comercio solo se muestra si agrega algo.
 */

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * El título del comercio repite el descuento («10% off», «10% off en helados») o agrega algo
 * («Martes de pizza»). Si trae el mismo número o el mismo descuento, no se muestra.
 */
export function offerTitleAddsInfo(title: string, label: string): boolean {
  const t = plain(title);
  const l = plain(label);
  if (!t || t === l || t.includes(l)) return false;
  const figure = l.match(/\d[\d.]*\s*(%|x\d+)?/)?.[0]?.replace(/\s/g, "");
  return !(figure && t.replace(/\s/g, "").includes(figure));
}
