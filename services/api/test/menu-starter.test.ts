import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { aiUsage, merchants } from "../src/db/schema";
import { type MasterCatalog, MasterCatalogError, type MasterItem } from "../src/modules/master-catalog/client";
import { MenuReaderError } from "../src/modules/menu-photo/reader";
import { pickStarterItems, starterResults } from "../src/modules/menu-starter/catalog";
import { DRINK_GROUPS, KIOSK_GROUPS, MARKET_GROUPS } from "../src/modules/menu-starter/groups";
import { createOpenAiMenuWriter } from "../src/modules/menu-starter/openai-writer";
import { type Dish, type MenuWriter, type MenuWriterInput, toStarterDishes } from "../src/modules/menu-starter/writer";
import { bearer, createTestContext, type TestContext } from "./helpers";

let code = 7790000000000;
const ficha = (name: string, over: Partial<MasterItem> = {}): MasterItem => {
  const barcode = String(++code);
  return { gtin14: `0${barcode}`, barcode, name, brand: null, presentation: null, category: null, imageUrl: "https://cadena.example/x.jpg", ...over };
};
const group = (key: string) => [...KIOSK_GROUPS, ...MARKET_GROUPS].find((g) => g.key === key)!;
const names = (rows: Array<{ name: string }>) => rows.map((r) => r.name);

describe("productos de un grupo del catálogo maestro", () => {
  it("se queda con lo que es de ese tipo y saca los packs y las promos", () => {
    const items = pickStarterItems(
      [[ficha("Cerveza Quilmes 1 L"), ficha("Vaso cerveza 500 ml"), ficha("Cerveza Quilmes 473 ml pack 6"), ficha("Cerveza Andes + Vaso"), ficha("Maní cervecero"), ficha("Cerveza Quilmes sin alcohol 473 ml")]],
      group("cervezas"),
    );
    expect(items.map((i) => [i.name, i.ageRestricted])).toEqual([
      ["Cerveza Quilmes 1 L", true],
      ["Cerveza Quilmes sin alcohol 473 ml", false],
    ]);
  });
  it("mezcla las marcas, no repite el mismo producto y pone primero los que tienen foto", () => {
    const items = pickStarterItems(
      [
        [ficha("Gaseosa Coca Cola 1,5 L", { imageUrl: null }), ficha("Gaseosa Coca-Cola botella 1,5 Lt"), ficha("Gaseosa Coca Cola 500 ml")],
        [ficha("Gaseosa Sprite 1,5 L")],
      ],
      group("gaseosas"),
    );
    expect(names(items)).toEqual(["Gaseosa Coca-Cola botella 1,5 Lt", "Gaseosa Sprite 1,5 L", "Gaseosa Coca Cola 500 ml"]);
  });
  it("pone primero los que tienen precio de referencia y saltea los que ya tiene", () => {
    const [a, b, c] = [ficha("Gaseosa Sprite 1,5 L"), ficha("Gaseosa Fanta 1,5 L", { imageUrl: null }), ficha("Gaseosa Pepsi 1,5 L")];
    const items = pickStarterItems([[a, b, c]], group("gaseosas"), { prices: new Map([[b.barcode, 240000]]), loaded: new Set([a.barcode]) });
    expect(items.map((i) => [i.name, i.referencePriceMinor])).toEqual([
      ["Gaseosa Fanta 1,5 L", 240000],
      ["Gaseosa Pepsi 1,5 L", null],
    ]);
  });
  it("guarda el resultado, pero no uno vacío ni uno con el catálogo caído", async () => {
    let calls = 0;
    let mode: "down" | "empty" | "ok" = "down";
    const catalog = {
      search: async () => {
        calls++;
        if (mode === "down") throw new MasterCatalogError("caído");
        return mode === "ok" ? [ficha("Energizante Speed 250 ml")] : [];
      },
    } as unknown as MasterCatalog;
    const g = group("energizantes");
    const starterItems = async () => (await starterResults(catalog, g)).flat();
    await expect(starterItems()).rejects.toBeInstanceOf(MasterCatalogError);
    mode = "empty";
    expect(await starterItems()).toEqual([]);
    mode = "ok";
    const found = (await starterItems()).length;
    expect(found).toBeGreaterThan(0);
    const before = calls;
    expect(await starterItems()).toHaveLength(found);
    expect(calls).toBe(before);
  });
});

const TYPES = [
  { slug: "pizzas", name: "Pizzas" },
  { slug: "hamburguesas", name: "Hamburguesas" },
];
const dish = (type: string, name: string, description: string | null = null): Dish => ({ type, name, description });

describe("platos propuestos por la IA", () => {
  it("descarta tipos inventados, repetidos, lo que ya tiene, lo prohibido y lo que pasa la cantidad", () => {
    const rows = toStarterDishes(
      [
        dish("pizzas", "Pizza muzzarella"),
        dish("hamburguesas", "Hamburguesa  simple", " Carne y queso "),
        dish("hamburguesas", "HAMBURGUESA SIMPLE"),
        dish("hamburguesas", "Hamburguesa doble"),
        dish("hamburguesas", "Hamburguesa completa"),
        dish("hamburguesas", "Hamburguesa de más"),
        dish("naves", "Cohete"),
        dish("pizzas", "Cigarrillos"),
      ],
      { types: TYPES, wanted: [TYPES[1]!], existing: ["Pizza Muzzarella"], perType: 3 },
    );
    expect(rows).toEqual([
      { name: "Hamburguesa simple", description: "Carne y queso", section: "Hamburguesas", type: "hamburguesas" },
      { name: "Hamburguesa doble", description: null, section: "Hamburguesas", type: "hamburguesas" },
      { name: "Hamburguesa completa", description: null, section: "Hamburguesas", type: "hamburguesas" },
    ]);
  });

  const reply = (body: unknown, status = 200) => {
    const sent: Array<Record<string, any>> = [];
    const writer = createOpenAiMenuWriter({
      apiKey: "sk-test",
      maxRetries: 0,
      fetch: async (_url, init) => {
        sent.push(JSON.parse(String(init?.body)));
        return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      },
    });
    return { writer, sent };
  };
  const input: MenuWriterInput = { business: "Comida", wanted: [TYPES[0]!], notes: null, perType: 5, types: TYPES, existing: [] };

  it("usa el modelo barato, sin guardar el pedido, y calcula el costo", async () => {
    const { writer, sent } = reply({
      id: "r", object: "response", status: "completed",
      output: [{ id: "m", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: JSON.stringify({ items: [dish("pizzas", "Pizza napolitana")] }), annotations: [] }] }],
      usage: { input_tokens: 1000, input_tokens_details: { cached_tokens: 0 }, output_tokens: 2000, total_tokens: 3000 },
    });
    const res = await writer.write(input);
    expect(res).toEqual({ items: [dish("pizzas", "Pizza napolitana")], usage: { model: "gpt-6-luna", inputTokens: 1000, outputTokens: 2000, costMicros: 1100 } });
    expect(sent[0]).toMatchObject({ model: "gpt-6-luna", store: false, text: { format: { type: "json_schema", strict: true } } });
    expect(JSON.parse(sent[0]!.input)).toMatchObject({ rubro: "Comida", quiere: ["pizzas"], cantidad_por_tipo: 5 });
  });
  it("si OpenAI falla, no hubo consumo", async () => {
    await expect(reply({ error: { message: "caído" } }, 500).writer.write(input)).rejects.toMatchObject({ reason: "UPSTREAM", usage: null });
  });
});

describe("armar el catálogo inicial (ADR 0133)", () => {
  let ctx: TestContext;
  let owner: string;
  let stranger: string;
  let food: string;
  let kiosk: string;
  let typeIds: Record<string, string>;
  let asked: MenuWriterInput[] = [];
  let write: () => Dish[] = () => [];
  const items = [ficha("Gaseosa Coca-Cola 1,5 L"), ficha("Cerveza Quilmes 1 L"), ficha("Alfajor Jorgito 50 g"), ficha("Caramelos Sugus 150 g"), ficha("Shampoo Dove 400 ml")];
  const catalog = { search: async () => items, byCode: async (c: string) => items.find((i) => i.barcode === c) ?? null, fetchImage: async () => Buffer.alloc(0) } satisfies MasterCatalog;
  const usage = { model: "gpt-6-luna", inputTokens: 1000, outputTokens: 2000, costMicros: 1100 };
  const menuWriter: MenuWriter = { write: async (input) => (asked.push(input), { items: write(), usage }) };

  const req = (method: "GET" | "POST" | "PUT" | "PATCH", url: string, payload?: object, token = owner) => ctx.app.inject({ method, url, headers: bearer(token), ...(payload && { payload }) });
  const menuOf = async (id: string) => (await req("GET", `/v1/merchants/${id}/menu`)).json().products as Array<Record<string, any>>;
  const load = (id: string, rows: object[], extra: object = {}) => req("POST", `/v1/merchants/${id}/menu/import`, { dryRun: false, pauseWithoutPrice: true, rows, ...extra });

  beforeAll(async () => {
    ctx = await createTestContext({}, { masterCatalog: catalog, menuWriter });
    const admin = await ctx.adminToken();
    owner = (await ctx.tokenFor()).token;
    stranger = (await ctx.tokenFor()).token;
    const category = async (body: object) => (await req("POST", "/v1/admin/categories", body, admin)).json().id as string;
    typeIds = {};
    for (const [parent, children] of [["Comidas", ["Pizzas", "Hamburguesas"]], ["Bebidas", ["Gaseosas y aguas", "Cervezas"]], ["Kiosco", ["Golosinas"]]] as const) {
      const parentId = await category({ kind: "PRODUCT", name: parent });
      for (const name of children) typeIds[name] = await category({ kind: "PRODUCT", name, parentId });
    }
    const create = async (displayName: string, rubro: string, commissionCategory: string) =>
      (await req("POST", "/v1/merchants", { displayName, legalName: "Ana López", taxId: "20-12345678-6", categoryId: await category({ kind: "MERCHANT", name: rubro, commissionCategory }), contactPhone: "3491 123456" })).json().id as string;
    food = await create("Rotisería", "Comida", "GASTRONOMY");
    kiosk = await create("Kiosquito", "Kiosco", "KIOSK");
  });
  afterAll(() => ctx.close());
  beforeEach(async () => {
    asked = [];
    await ctx.db.delete(aiUsage);
  });

  it("a la comida le ofrece platos y solo bebidas; al kiosco, todo el catálogo y nada de IA", async () => {
    const forFood = (await req("GET", `/v1/merchants/${food}/menu/starter`)).json();
    expect(forFood.packaged).toBe(false);
    expect(forFood.groups.map((g: { key: string }) => g.key)).toEqual(DRINK_GROUPS.map((g) => g.key));
    expect(forFood.ideas).toMatchObject({ left: 10, types: [{ slug: "hamburguesas" }, { slug: "pizzas" }].map((t) => expect.objectContaining(t)) });
    const forKiosk = (await req("GET", `/v1/merchants/${kiosk}/menu/starter`)).json();
    expect(forKiosk).toMatchObject({ packaged: true, ideas: null });
    expect(forKiosk.groups.find((g: { key: string }) => g.key === "golosinas").suggested).toBe(true);
    expect((await req("GET", `/v1/merchants/${kiosk}/menu/starter`, undefined, stranger)).statusCode).not.toBe(200);
  });

  it("propone los platos con su tipo, sin precio, y descuenta del cupo", async () => {
    write = () => [dish("hamburguesas", "Hamburguesa completa", "Carne, jamón, queso y huevo")];
    const res = await req("POST", `/v1/merchants/${food}/menu/starter/ideas`, { types: ["hamburguesas"], notes: " con opción veggie ", perType: 5 });
    expect(res.json()).toEqual({
      rows: [{ name: "Hamburguesa completa", description: "Carne, jamón, queso y huevo", section: "Hamburguesas", categoryId: typeIds.Hamburguesas, ageRestricted: false, referencePriceMinor: null, catalog: null }],
      left: 9,
    });
    expect(asked[0]).toMatchObject({ business: "Comida", notes: "con opción veggie", perType: 5, wanted: [{ slug: "hamburguesas", name: "Hamburguesas" }] });
    expect(await menuOf(food)).toEqual([]);
  });

  it("rechaza un pedido vacío o un tipo que no existe, y no lo cobra", async () => {
    const ideas = (body: object) => req("POST", `/v1/merchants/${food}/menu/starter/ideas`, { types: [], notes: null, perType: 5, ...body });
    expect((await ideas({})).statusCode).toBe(400);
    expect((await ideas({ types: ["gaseosas-y-aguas"] })).statusCode).toBe(400);
    expect((await req("POST", `/v1/merchants/${food}/menu/starter/ideas`, { types: ["pizzas"], notes: null, perType: 5 }, stranger)).statusCode).not.toBe(200);
    expect(await ctx.db.select().from(aiUsage)).toEqual([]);
  });

  it("si la IA no responde devuelve la propuesta, y al llegar al tope del día avisa", async () => {
    write = () => {
      throw new MenuReaderError("UPSTREAM", "caído", null);
    };
    const ideas = () => req("POST", `/v1/merchants/${food}/menu/starter/ideas`, { types: ["pizzas"], notes: null, perType: 5 });
    expect((await ideas()).statusCode).toBe(503);
    expect((await req("GET", `/v1/merchants/${food}/menu/starter`)).json().ideas.left).toBe(10);
    await ctx.db.insert(aiUsage).values({ merchantId: food, feature: "menu.starter", units: 10 });
    const full = await ideas();
    expect(full.statusCode).toBe(429);
    expect(full.json().error.message).toBe("Ya usaste todas las propuestas de hoy. Mañana se renuevan.");
  });

  it("en comida el buscador trae solo bebidas, con su tipo y su +18; un código escaneado, lo que sea", async () => {
    const search = async (id: string, q: string) => (await req("GET", `/v1/merchants/${id}/master-catalog/search?q=${q}`)).json().items as Array<Record<string, any>>;
    expect((await search(food, "lo que sea")).map((i) => [i.name, i.categoryId, i.ageRestricted])).toEqual([
      ["Gaseosa Coca-Cola 1,5 L", typeIds["Gaseosas y aguas"], false],
      ["Cerveza Quilmes 1 L", typeIds.Cervezas, true],
    ]);
    expect(names((await search(food, items[4]!.barcode)) as Array<{ name: string }>)).toEqual(["Shampoo Dove 400 ml"]);
    expect(await search(kiosk, "lo que sea")).toHaveLength(items.length);
  });

  it("carga lo del catálogo pausado hasta que tenga precio: no se ve, no se puede vender, y al ponérselo sale", async () => {
    const { rows } = (await req("GET", `/v1/merchants/${kiosk}/menu/starter/catalog?group=cervezas`)).json();
    expect(names(rows)).toEqual(["Cerveza Quilmes 1 L"]);
    const toRow = (r: Record<string, any>, priceMinor: number | null) => ({ name: r.name, priceMinor, barcode: r.catalog?.barcode ?? null, section: r.section, categoryId: r.categoryId });
    const candy = (await req("GET", `/v1/merchants/${kiosk}/menu/starter/catalog?group=golosinas`)).json().rows[0];
    expect((await load(kiosk, [toRow(rows[0], null), toRow(candy, 90000)])).json().summary).toMatchObject({ create: 2, error: 0 });

    const beer = (await menuOf(kiosk)).find((p) => p.name === "Cerveza Quilmes 1 L")!;
    expect(beer).toMatchObject({ priceMinor: 0, available: false, ageRestricted: true, categoryId: typeIds.Cervezas });
    expect((await menuOf(kiosk)).find((p) => p.name === candy.name)).toMatchObject({ priceMinor: 90000, available: true, ageRestricted: false });
    expect((await req("GET", `/v1/merchants/${kiosk}/menu/starter/catalog?group=cervezas`)).json().rows).toEqual([]);

    await ctx.db.update(merchants).set({ status: "APPROVED" }).where(eq(merchants.id, kiosk));
    const slug = (await req("GET", `/v1/merchants/${kiosk}`)).json().slug;
    const shown = async () => (await ctx.app.inject({ url: `/v1/public/merchants/${slug}` })).json().sections.flatMap((s: { products: Array<{ name: string }> }) => names(s.products));
    expect(await shown()).toEqual([candy.name]);

    const url = `/v1/merchants/${kiosk}/menu/products`;
    expect((await req("PATCH", `${url}/${beer.id}/availability`, { available: true })).json().error.message).toBe("Ponele un precio para sacarlo a la venta.");
    expect((await req("POST", `${url}/bulk`, { productIds: [beer.id], action: "resume" })).statusCode).toBe(400);
    // Cargarlo otra vez sin precio no le cambia nada.
    expect((await load(kiosk, [toRow(rows[0], null)])).json().summary).toMatchObject({ unchanged: 1 });

    expect((await req("PATCH", `${url}/${beer.id}/price`, { priceMinor: 250000 })).json()).toMatchObject({ priceMinor: 250000, available: true });
    expect((await load(kiosk, [toRow(rows[0], null)])).json().summary).toMatchObject({ unchanged: 1 });
    // Uno que el comercio pausó a propósito sigue pausado aunque le cambie el precio.
    await req("PATCH", `${url}/${beer.id}/availability`, { available: false });
    expect((await req("PATCH", `${url}/${beer.id}/price`, { priceMinor: 260000 })).json().available).toBe(false);
  });

  it("sin pedirlo, una fila sin precio sigue siendo un error; y un $0 con opciones se puede vender", async () => {
    expect((await load(food, [{ name: "Tarta", priceMinor: null }], { pauseWithoutPrice: false })).json().rows[0].problems).toEqual(["Precio inválido"]);
    const salad = (
      await req("POST", `/v1/merchants/${food}/menu/products`, {
        name: "Armá tu ensalada", priceMinor: 0, available: false, variants: [],
        modifierGroups: [{ name: "Base", minSelect: 1, maxSelect: 1, modifiers: [{ name: "Lechuga", priceDeltaMinor: 500000, maxQuantity: 1 }] }],
      })
    ).json();
    expect((await req("POST", `/v1/merchants/${food}/menu/products/bulk`, { productIds: [salad.id], action: "resume" })).json()).toEqual({ updated: 1 });
  });
});
