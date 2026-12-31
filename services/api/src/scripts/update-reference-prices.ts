/**
 * Actualiza los precios de referencia (ADR 0134) con el archivo del día de Precios Claros (SEPA).
 *
 *   npm run prices:update -w @pedilo/api              # baja ~330 MB y reemplaza la tabla
 *   npm run prices:update -w @pedilo/api -- --dry-run # solo muestra qué cargaría
 *
 * Tarda unos minutos y usa ~1,5 GB de memoria: se corre en una computadora, no en el servidor de la
 * API. Escribe en la base de DATABASE_URL. Conviene una vez por semana: a los 45 días dejan de usarse.
 */
import { readFile } from "node:fs/promises";

import { createDb } from "../db/client";
import { loadConfig } from "../config";
import { readSepa } from "../modules/reference-prices/sepa";
import { replaceReferencePrices } from "../modules/reference-prices/service";

const DATASET = "https://datos.produccion.gob.ar/api/3/action/package_show?id=sepa-precios";
/** Un día normal deja unos 18.000: con muchos menos, el archivo vino roto y es mejor quedarse con lo anterior. */
const MIN_PRICES = 10_000;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const local = args.find((a) => !a.startsWith("--"));

async function latest(): Promise<{ zip: Buffer; at: Date }> {
  const res = await fetch(DATASET, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`El portal de datos respondió ${res.status}`);
  const { result } = (await res.json()) as { result: { resources: Array<{ name: string; format: string; url: string; last_modified: string | null }> } };
  const [newest] = result.resources.filter((r) => r.format === "ZIP" && r.last_modified).sort((a, b) => b.last_modified!.localeCompare(a.last_modified!));
  if (!newest) throw new Error("El portal de datos no tiene archivos de precios");
  console.log(`Bajando ${newest.name} (${newest.last_modified!.slice(0, 10)})…`);
  const file = await fetch(newest.url, { signal: AbortSignal.timeout(15 * 60_000) });
  if (!file.ok) throw new Error(`La descarga respondió ${file.status}`);
  return { zip: Buffer.from(await file.arrayBuffer()), at: new Date(`${newest.last_modified!.slice(0, 19)}Z`) };
}

const { zip, at } = local ? { zip: await readFile(local), at: new Date() } : await latest();
console.log("Calculando precios…");
const prices = readSepa(zip);
console.log(`${prices.length} productos con precio de referencia.`);
if (prices.length < MIN_PRICES) throw new Error("Son muy pocos: el archivo parece incompleto. No se cambió nada.");
if (dryRun) {
  for (const p of prices.slice(0, 10)) console.log(`  ${p.barcode}  $${p.priceMinor / 100}  (${p.chains} cadenas)`);
} else {
  const { db, close } = createDb(loadConfig().databaseUrl);
  try {
    await replaceReferencePrices(db, prices, at);
    console.log("Listo: precios actualizados.");
  } finally {
    await close();
  }
}
