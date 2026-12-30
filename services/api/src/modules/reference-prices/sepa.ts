import { inflateRawSync } from "node:zlib";

import { displayBarcode } from "../master-catalog/client";

/**
 * Archivo diario de Precios Claros (SEPA): un ZIP con un ZIP por cadena, y adentro `productos.csv`
 * separado por «|», con una fila por producto y sucursal (unos 12 millones).
 */
export interface ReferencePrice {
  barcode: string;
  priceMinor: number;
  chains: number;
}

/** Archivos de un ZIP, sin descomprimirlos. */
export function zipEntries(zip: Buffer): Array<{ name: string; data: () => Buffer }> {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("No es un ZIP válido (¿se cortó la descarga?)");
  const entries: Array<{ name: string; data: () => Buffer }> = [];
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    entries.push({
      name,
      data: () => {
        const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
        const bytes = zip.subarray(start, start + size);
        return method === 0 ? bytes : inflateRawSync(bytes);
      },
    });
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return entries;
}

/** código → empresa → precio en centavos → en cuántas sucursales. */
export type PriceCounts = Map<string, Map<string, Map<number, number>>>;

const PIPE = 124;
const NEWLINE = 10;
const HEADER = ["id_comercio", "id_bandera", "id_sucursal", "id_producto", "productos_ean", "productos_descripcion", "productos_cantidad_presentacion", "productos_unidad_medida_presentacion", "productos_marca", "productos_precio_lista"];

/** Suma las filas de un `productos.csv`. Trabaja sobre los bytes: el más grande pasa de 1 GB. */
export function addPrices(csv: Buffer, counts: PriceCounts): number {
  let line = csv.indexOf(NEWLINE) + 1;
  const header = csv.toString("utf8", 0, line).replace("\uFEFF", "").trim().split("|");
  if (HEADER.some((name, i) => header[i] !== name)) throw new Error(`Cambió el formato del archivo: ${header.join("|").slice(0, 200)}`);
  let rows = 0;
  const cut = new Array<number>(HEADER.length + 1);
  while (line > 0 && line < csv.length) {
    const next = csv.indexOf(NEWLINE, line);
    const end = next === -1 ? csv.length : next;
    let fields = 0;
    cut[0] = line;
    for (let i = line; i < end && fields < HEADER.length; i++) if (csv[i] === PIPE) cut[++fields] = i + 1;
    if (fields >= HEADER.length) {
      const field = (i: number) => csv.toString("latin1", cut[i], cut[i + 1]! - 1);
      const code = field(3);
      const price = Math.round(Number(field(9)) * 100);
      // `productos_ean` = 1: es un código de barras de verdad y no uno interno de la cadena.
      if (field(4) === "1" && /^\d{8,14}$/.test(code) && Number.isSafeInteger(price) && price > 0) {
        const barcode = displayBarcode(code);
        let chains = counts.get(barcode);
        if (!chains) counts.set(barcode, (chains = new Map()));
        // Por empresa y no por bandera: Changomás informa la misma lista tres veces.
        const chain = field(0);
        let prices = chains.get(chain);
        if (!prices) chains.set(chain, (prices = new Map()));
        prices.set(price, (prices.get(price) ?? 0) + 1);
        rows++;
      }
    }
    line = next === -1 ? 0 : next + 1;
  }
  return rows;
}

const median = (sorted: number[]) => sorted[Math.floor((sorted.length - 1) / 2)]!;

/** Más lejos que esto de la mediana es un precio viejo o de otro tamaño: algunas cadenas no limpian su lista. */
const MAX_GAP = 1.5;

/** Precio de góndola: de a $10, y desde $1000 de a $50. */
const round = (minor: number) => {
  const step = minor >= 100_000 ? 5000 : 1000;
  return Math.max(step, Math.round(minor / step) * step);
};

/**
 * El precio más común de cada empresa, y la mediana entre las que coinciden: una con muchas sucursales
 * no pesa más. Si no coinciden al menos dos, y son mayoría, no hay referencia: mejor nada que un precio absurdo.
 */
export function typicalPrices(counts: PriceCounts): ReferencePrice[] {
  return [...counts].flatMap(([barcode, chains]) => {
    const common = [...chains.values()].map((prices) => [...prices].reduce((best, p) => (p[1] > best[1] ? p : best))[0]).sort((a, b) => a - b);
    const middle = median(common);
    const agree = common.filter((p) => p <= middle * MAX_GAP && p >= middle / MAX_GAP);
    if (agree.length < 2 || agree.length * 2 <= common.length) return [];
    return [{ barcode, priceMinor: round(median(agree)), chains: agree.length }];
  });
}

/** Lee el archivo del día entero. */
export function readSepa(zip: Buffer): ReferencePrice[] {
  const counts: PriceCounts = new Map();
  for (const chain of zipEntries(zip)) {
    if (!chain.name.endsWith(".zip")) continue;
    for (const file of zipEntries(chain.data())) if (file.name.endsWith("productos.csv")) addPrices(file.data(), counts);
  }
  return typicalPrices(counts);
}
