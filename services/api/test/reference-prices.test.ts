import { deflateRawSync } from "node:zlib";

import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { catalogPhotoQueue, products } from "../src/db/schema";
import type { MasterCatalog } from "../src/modules/master-catalog/client";
import { fillCatalogPhotos } from "../src/modules/menu/catalog-photos";
import { readSepa } from "../src/modules/reference-prices/sepa";
import { referencePricesFor, referencePricesUpdatedAt, replaceReferencePrices } from "../src/modules/reference-prices/service";
import { bearer, createTestContext, type TestContext } from "./helpers";

/** ZIP mínimo, con el índice al final como los de verdad. */
function zip(files: Record<string, Buffer>): Buffer {
  const parts: Buffer[] = [];
  const index: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(files)) {
    const body = deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    parts.push(local, Buffer.from(name), body);
    index.push(central, Buffer.from(name));
    offset += 30 + name.length + body.length;
  }
  const end = Buffer.alloc(22);
  const directory = Buffer.concat(index);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}
const HEADER =
  "\uFEFFid_comercio|id_bandera|id_sucursal|id_producto|productos_ean|productos_descripcion|productos_cantidad_presentacion|productos_unidad_medida_presentacion|productos_marca|productos_precio_lista|productos_precio_referencia";
const chain = (rows: Array<[company: number, code: string, ean: 0 | 1, price: string]>) =>
  zip({
    "comercio.csv": Buffer.from("x"),
    "productos.csv": Buffer.from([HEADER, ...rows.map(([c, code, ean, price]) => `${c}|1|1|${code}|${ean}|PRODUCTO|1.00|unidad||${price}|${price}`), " ", "Ultima actualizacion: 2026-12-30"].join("\r\n")),
  });

describe("leer el archivo de Precios Claros", () => {
  const COLA = "7790895000997";
  it("cuenta una vez por empresa, descarta precios absurdos y pide que coincidan dos", () => {
    const prices = readSepa(
      zip({
        "2026/a.zip": chain([[1, COLA, 1, "2400.00"], [1, COLA, 1, "2400.00"], [1, COLA, 1, "9.00"], [1, "7790000000019", 1, "500.00"], [1, "0000000023897", 0, "820.00"], [1, "7790000000026", 1, "100.00"]]),
        "2026/b.zip": chain([[2, COLA, 1, "2612.30"], [2, "7790000000026", 1, "900.00"]]),
        "2026/c.zip": chain([[3, COLA, 1, "237.00"]]),
      }),
    );
    // La única que coincide en dos empresas; $237 es de una lista vieja.
    expect(prices).toEqual([{ barcode: COLA, priceMinor: 240000, chains: 2 }]);
  });
  it("avisa si cambió el formato o el archivo está cortado", () => {
    expect(() => readSepa(zip({ "a.zip": zip({ "productos.csv": Buffer.from("otra|cosa\n1|2\n") }) }))).toThrow("Cambió el formato");
    expect(() => readSepa(Buffer.alloc(100))).toThrow("ZIP");
  });
});

describe("precios de referencia (ADR 0134)", () => {
  let ctx: TestContext;
  let owner: string;
  let merchant: string;
  const CODE = "7790895000997";
  const OTHER = "7790895000980";
  const req = (method: "GET" | "POST" | "PATCH", url: string, payload?: object, token = owner) =>
    ctx.app.inject({ method, url: `/v1/merchants/${merchant}/menu${url}`, headers: bearer(token), ...(payload && { payload }) });
  const menu = async () => (await req("GET", "")).json().products as Array<Record<string, any>>;
  const load = (rows: object[]) => req("POST", "/import", { dryRun: false, pauseWithoutPrice: true, catalogPhotos: true, rows });

  beforeAll(async () => {
    ctx = await createTestContext();
    owner = (await ctx.tokenFor()).token;
    const admin = await ctx.adminToken();
    const post = async (url: string, payload: object, token: string) => (await ctx.app.inject({ method: "POST", url, headers: bearer(token), payload })).json().id as string;
    const categoryId = await post("/v1/admin/categories", { kind: "MERCHANT", name: "Kiosco", commissionCategory: "KIOSK" }, admin);
    merchant = await post("/v1/merchants", { displayName: "Kiosquito", legalName: "Ana López", taxId: "20-12345678-6", categoryId, contactPhone: "3491 123456" }, owner);
  });
  afterAll(() => ctx.close());

  it("los viejos no se usan, y actualizar reemplaza la lista entera", async () => {
    await replaceReferencePrices(ctx.db, [{ barcode: OTHER, priceMinor: 1000, chains: 2 }], new Date(Date.now() - 50 * 864e5));
    expect(await referencePricesUpdatedAt(ctx.db)).toBeNull();
    expect((await referencePricesFor(ctx.db, [OTHER])).size).toBe(0);
    await replaceReferencePrices(ctx.db, [{ barcode: CODE, priceMinor: 240000, chains: 3 }], new Date());
    expect(await referencePricesFor(ctx.db, [CODE, OTHER])).toEqual(new Map([[CODE, 240000]]));
    expect(await referencePricesUpdatedAt(ctx.db)).toBeInstanceOf(Date);
  });

  it("les pone precio solo a los que no tienen, y salen a la venta", async () => {
    await load([
      { name: "Coca", priceMinor: null, barcode: CODE },
      { name: "Sin referencia", priceMinor: null, barcode: OTHER },
      { name: "Mío", priceMinor: 5000, barcode: null },
    ]);
    const stranger = (await ctx.tokenFor()).token;
    expect((await req("POST", "/reference-prices", undefined, stranger)).statusCode).toBeGreaterThanOrEqual(403);
    expect((await req("GET", "/starter")).json().priceable).toBe(1);
    expect((await req("POST", "/reference-prices")).json()).toEqual({ updated: 1, left: 1 });
    expect((await req("GET", "/starter")).json().priceable).toBe(0);
    expect((await menu()).map((p) => [p.name, p.priceMinor, p.available]).sort()).toEqual([
      ["Coca", 240000, true],
      ["Mío", 5000, true],
      ["Sin referencia", 0, false],
    ]);
    expect((await req("POST", "/reference-prices")).json()).toEqual({ updated: 0, left: 1 });
  });

  it("la foto se baja sola cuando el producto está a la venta, y no pisa la del comercio", async () => {
    const jpg = await sharp({ create: { width: 900, height: 900, channels: 3, background: "#c33" } }).jpeg().toBuffer();
    let mode: "down" | "ok" = "down";
    const asked: string[] = [];
    const catalog = {
      search: async () => [],
      byCode: async (code: string) => (asked.push(code), { barcode: code, imageUrl: "https://cadena.example/x.jpg" }),
      fetchImage: async () => {
        if (mode === "down") throw new Error("caído");
        // Mientras se bajaba, el comercio subió la suya a este.
        if (asked.at(-1) === OTHER) await ctx.db.update(products).set({ imagePath: "mia.webp" }).where(eq(products.barcode, OTHER));
        return jpg;
      },
    } as unknown as MasterCatalog;
    // «Sin referencia» espera, pero está pausado: no se le baja nada.
    expect(await fillCatalogPhotos(ctx.db, catalog)).toBe(0);
    expect(asked).toEqual([CODE]);
    mode = "ok";
    expect(await fillCatalogPhotos(ctx.db, catalog)).toBe(1);
    expect((await menu()).find((p) => p.name === "Coca")!.imageUrl).toBeTruthy();

    const other = (await menu()).find((p) => p.barcode === OTHER)!;
    await req("PATCH", `/products/${other.id}/price`, { priceMinor: 9900 });
    expect(await fillCatalogPhotos(ctx.db, catalog)).toBe(1);
    const [kept] = await ctx.db.select({ imagePath: products.imagePath }).from(products).where(eq(products.id, other.id));
    expect(kept!.imagePath).toBe("mia.webp");
    expect(await ctx.db.select().from(catalogPhotoQueue)).toEqual([]);
  });
});
