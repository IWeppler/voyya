/**
 * Segunda tanda de la demo: más comercios, promociones, anuncios y calificaciones, para ver el
 * inicio de la app con contenido en todas las secciones. Los comercios abren todos los días con
 * horario largo: un comercio cerrado no muestra sus promociones.
 *
 * Se suma a `demo-data.ts`, que es de donde lo leen el seed y los tests.
 */
import type { DemoHistoryOrder, DemoMerchant, DemoProduct, DemoPromotion } from "./demo-data";

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

type Extra = Pick<DemoMerchant, "name" | "rubro" | "owner" | "prep" | "homemade" | "recent" | "photos" | "sections"> & {
  n: number;
  address: string;
  /** Costo del envío en pesos (0 = gratis); sin esto, solo retiro. */
  fee?: number;
  hours?: [string, string];
};

function merchant({ n, address, fee, hours = ["10:00", "01:00"], ...m }: Extra): DemoMerchant {
  return {
    ...m,
    legalName: `${m.name} (demo)`,
    taxBase: String(3071000100 + n * 10),
    city: "tostado",
    status: "APPROVED",
    phone: `3491 555 ${600 + n}`,
    branch: {
      name: m.name,
      address,
      pickup: true,
      delivery: fee !== undefined,
      hours: [[EVERY_DAY, ...hours]],
      ...(fee !== undefined && { zones: [["Toda la ciudad", "Dentro del casco urbano", fee, 6000]] as Array<[string, string, number, number]> }),
    },
  };
}

const p = (name: string, price: number, photo: string, description?: string): DemoProduct => ({ name, price, photo, ...(description && { description }) });

export const EXTRA_MERCHANTS: DemoMerchant[] = [
  merchant({
    n: 1, owner: "nonna", name: "Pizzería La Nonna", rubro: "gastronomia", address: "Alvear 710", fee: 1600, prep: 35,
    photos: ["pizza slice cheese", "wood fired pizza"],
    sections: [
      { name: "Pizzas", category: "pizzas", products: [
        p("Pizza especial", 13800, "pizza ham olives", "Muzzarella, jamón, morrones y aceitunas."),
        p("Pizza cuatro quesos", 15900, "four cheese pizza", "Muzzarella, roquefort, provolone y parmesano."),
        p("Pizza de rúcula y crudo", 17200, "pizza arugula prosciutto", "Con jamón crudo y lascas de parmesano."),
        p("Fainá", 2800, "chickpea flatbread"),
      ] },
      { name: "Empanadas", category: "empanadas", products: [p("Docena de empanadas mixtas", 15500, "empanadas", "Carne, pollo, jamón y queso y verdura.")] },
    ],
  }),
  merchant({
    n: 2, owner: "lomoteca", name: "La Lomoteca", rubro: "gastronomia", address: "Balcarce 345", fee: 0, prep: 25,
    photos: ["steak sandwich", "sandwich fries"],
    sections: [
      { name: "Lomitos", category: "lomitos-y-sandwiches", products: [
        p("Lomito completo", 14500, "steak sandwich egg", "Lomo, jamón, queso, huevo, lechuga y tomate. Con papas."),
        p("Lomito de pollo", 12800, "chicken sandwich", "Pechuga grillada, queso y mayonesa casera."),
        p("Sándwich de milanesa", 11900, "schnitzel sandwich", "Milanesa de ternera en pan casero."),
      ] },
      { name: "Para compartir", category: "guarniciones", products: [
        p("Papas con cheddar y panceta", 8900, "loaded fries bacon"),
        p("Bastones de muzzarella", 7200, "mozzarella sticks"),
      ] },
    ],
  }),
  merchant({
    n: 3, owner: "brasas", name: "Brasas del Norte", rubro: "gastronomia", address: "Ruta 2 y Moreno", fee: 2000, prep: 45,
    photos: ["grilled steak", "barbecue grill meat"],
    sections: [
      { name: "Parrilla", category: "parrilla", products: [
        p("Parrillada para dos", 32000, "mixed grill meat", "Vacío, costilla, chorizo y morcilla, con ensalada."),
        p("Choripán", 5200, "chorizo sandwich", "Con chimichurri de la casa."),
        p("Costilla a la parrilla", 19800, "grilled ribs"),
        p("Provoleta", 8400, "grilled cheese provolone", "Con orégano y aceite de oliva."),
      ] },
      { name: "Guarniciones", category: "guarniciones", products: [p("Ensalada mixta", 5600, "mixed salad"), p("Papas al plomo", 4900, "baked potato")] },
    ],
  }),
  merchant({
    n: 4, owner: "umi", name: "Umi Sushi", rubro: "gastronomia", address: "San Martín 1120", fee: 1800, prep: 40, recent: true,
    photos: ["sushi roll", "sushi platter"],
    sections: [
      { name: "Rolls", category: "sushi", products: [
        p("Roll de salmón y palta", 12600, "salmon avocado roll", "8 piezas, con queso crema."),
        p("Roll crocante de langostino", 13900, "shrimp tempura roll", "8 piezas."),
        p("Combinado de 24 piezas", 33500, "sushi platter", "Elección del sushiman."),
      ] },
      { name: "Entradas", category: "sushi", products: [p("Gyozas de cerdo", 9200, "gyoza dumplings", "6 unidades, con salsa de soja.")] },
    ],
  }),
  merchant({
    n: 5, owner: "raizverde", name: "Raíz Verde", rubro: "gastronomia", address: "Güemes 520", fee: 0, prep: 20, recent: true,
    photos: ["salad bowl", "healthy food bowl"],
    sections: [
      { name: "Bowls", category: "saludable", products: [
        p("Bowl de quinoa y palta", 11200, "quinoa avocado bowl", "Con garbanzos, tomate y semillas."),
        p("Bowl de pollo", 12400, "chicken rice bowl", "Arroz integral, pollo, zanahoria y brócoli."),
      ] },
      { name: "Ensaladas y tartas", category: "ensaladas", products: [
        p("Ensalada César", 10800, "caesar salad"),
        p("Tarta de verdura", 8900, "spinach quiche"),
        p("Licuado de frutilla", 4800, "strawberry smoothie"),
      ] },
    ],
  }),
  merchant({
    n: 6, owner: "pastasnona", name: "Pastas Doña Emilia", rubro: "gastronomia", address: "Laprida 88", fee: 1500, prep: 30, homemade: true,
    photos: ["fresh pasta", "homemade pasta flour"],
    sections: [
      { name: "Pastas", category: "pastas", products: [
        p("Ravioles de ricota", 11800, "ravioli", "Con salsa fileto o crema."),
        p("Ñoquis de papa", 9900, "gnocchi", "Con bolognesa."),
        p("Tallarines con estofado", 12300, "tagliatelle ragu"),
        p("Lasaña", 13600, "lasagna", "De carne y verdura, con salsa blanca."),
      ] },
    ],
  }),
  merchant({
    n: 7, owner: "viandas", name: "Viandas de Claudia", rubro: "emprendedores", address: "Pasaje Las Rosas 40", fee: 1200, prep: 30, homemade: true,
    photos: ["meal prep", "lunch box food"],
    sections: [
      { name: "Viandas", category: "viandas", products: [
        p("Vianda del día", 8200, "home cooked meal plate", "Plato principal con guarnición."),
        p("Pastel de papa", 8900, "shepherd pie"),
        p("Milanesa con puré", 9800, "schnitzel mashed potatoes"),
        p("Guiso de lentejas", 8600, "lentil stew"),
      ] },
    ],
  }),
  merchant({
    n: 8, owner: "dulcemaria", name: "Dulce María", rubro: "emprendedores", address: "Sarmiento 975", fee: 1300, prep: 20, homemade: true, recent: true,
    photos: ["cupcake", "pastry dessert table"],
    sections: [
      { name: "Tortas y postres", category: "pasteleria", products: [
        p("Cheesecake de frutos rojos", 6900, "berry cheesecake", "Porción."),
        p("Tiramisú", 6400, "tiramisu", "Porción."),
        p("Caja de cupcakes", 14800, "cupcakes box", "6 unidades surtidas."),
      ] },
      { name: "Alfajores", category: "alfajores-y-budines", products: [p("Alfajores de maicena", 7800, "alfajor cookies", "Media docena."), p("Budín de limón", 7200, "lemon pound cake")] },
    ],
  }),
  merchant({
    n: 9, owner: "copos", name: "Heladería Copos", rubro: "heladerias", address: "9 de Julio 815", fee: 0, prep: 15,
    photos: ["ice cream scoops", "ice cream parlor"],
    sections: [
      { name: "Helados", category: "helados", products: [
        p("Pote de 1/2 kg", 10500, "ice cream bowl", "Hasta 3 gustos, los anotás en el pedido."),
        p("Pote de 1 kg", 18900, "gelato", "Hasta 4 gustos."),
        p("Copa de brownie", 8800, "brownie ice cream", "Con helado de crema americana."),
        p("Milkshake de chocolate", 6700, "chocolate milkshake"),
      ] },
    ],
  }),
  merchant({
    n: 10, owner: "migas", name: "Panadería Migas", rubro: "panaderias", address: "Rivadavia 430", fee: 1000, prep: 15, hours: ["07:00", "23:00"],
    photos: ["croissant", "bakery"],
    sections: [
      { name: "Facturas", category: "panaderia", products: [p("Docena de medialunas", 9200, "croissants"), p("Docena de facturas", 9800, "danish pastries")] },
      { name: "Salados", category: "pan", products: [p("Sándwiches de miga", 12500, "tea sandwiches", "Docena surtida."), p("Pan de campo", 3900, "country bread")] },
    ],
  }),
  merchant({
    n: 11, owner: "labodega", name: "La Bodega Bebidas", rubro: "bebidas", address: "Belgrano 1500", fee: 1500, prep: 10,
    photos: ["soda bottles", "beverage store shelves"],
    sections: [
      { name: "Gaseosas y jugos", category: "gaseosas-y-aguas", products: [
        p("Pack de gaseosas 6 x 1,5 L", 18900, "soda bottles"),
        p("Agua con gas 2 L", 1900, "sparkling water bottle"),
        p("Jugo de naranja 1 L", 4300, "orange juice"),
      ] },
      { name: "Hielo", category: "hielo", products: [p("Bolsa de hielo 4 kg", 3500, "ice cubes")] },
    ],
  }),
  merchant({
    n: 12, owner: "almacen", name: "Almacén El Trébol", rubro: "supermercados", address: "Italia 660", fee: 1400, prep: 20, hours: ["08:00", "23:30"],
    photos: ["grocery", "grocery store"],
    sections: [
      { name: "Fiambres y quesos", category: "lacteos-y-fiambres", products: [p("Picada para dos", 16800, "charcuterie board"), p("Queso sardo 500 g", 9700, "hard cheese")] },
      { name: "Almacén", category: "almacen", products: [p("Dulce de leche 400 g", 3600, "caramel spread jar"), p("Galletitas surtidas", 2700, "assorted cookies"), p("Café molido 500 g", 9900, "ground coffee")] },
    ],
  }),
  merchant({
    n: 13, owner: "medianoche", name: "Kiosco Medianoche", rubro: "kioscos", address: "Mitre 1010", fee: 0, prep: 10, hours: ["00:00", "24:00"],
    photos: ["candy", "snacks shelf"],
    sections: [
      { name: "Golosinas", category: "golosinas", products: [p("Gomitas 200 g", 2600, "gummy bears"), p("Bombones surtidos", 7900, "chocolate pralines")] },
      { name: "Snacks", category: "snacks", products: [p("Nachos 200 g", 3400, "nachos"), p("Pochoclos dulces", 2300, "popcorn")] },
    ],
  }),
];

export const EXTRA_PROMOTIONS: DemoPromotion[] = [
  { merchant: "Pizzería La Nonna", kind: "OFFER", title: "2x1 en especiales", discountType: "NXM", value: 2, pay: 1, products: ["Pizza especial"] },
  { merchant: "La Lomoteca", kind: "OFFER", title: "Noche de lomitos", discountType: "PERCENT", value: 20, products: ["Lomito completo", "Lomito de pollo"] },
  { merchant: "Brasas del Norte", kind: "OFFER", title: "Finde de brasas", discountType: "FIXED", value: 4000, products: ["Parrillada para dos"] },
  { merchant: "Umi Sushi", kind: "OFFER", title: "Estamos de estreno", discountType: "PERCENT", value: 25, maxDiscount: 8000 },
  { merchant: "Raíz Verde", kind: "OFFER", title: "Semana verde", discountType: "PERCENT", value: 15, products: ["Bowl de quinoa y palta", "Bowl de pollo", "Ensalada César"] },
  { merchant: "Pastas Doña Emilia", kind: "OFFER", title: "Envío bonificado", discountType: "FREE_DELIVERY", value: 0, minSubtotal: 15000 },
  { merchant: "Dulce María", kind: "OFFER", title: "Merienda dulce", discountType: "NXM", value: 3, pay: 2, products: ["Cheesecake de frutos rojos", "Tiramisú"] },
  { merchant: "Heladería Copos", kind: "OFFER", title: "Más helado", discountType: "PERCENT", value: 30, products: ["Pote de 1 kg"] },
  { merchant: "Panadería Migas", kind: "OFFER", title: "Tarde de facturas", discountType: "FIXED", value: 1500, products: ["Docena de facturas", "Docena de medialunas"] },
  { merchant: "La Bodega Bebidas", kind: "OFFER", title: "Para la juntada", discountType: "PERCENT", value: 10, minSubtotal: 15000 },
  { merchant: "Viandas de Claudia", kind: "COUPON", code: "VIANDA10", title: "10% en tu primera vianda", discountType: "PERCENT", value: 10, perCustomerLimit: 1 },
];

/** Seis pedidos retirados por comercio: con cinco calificaciones ya se muestra el promedio. */
const CUSTOMERS = ["ana", "jorge", "sofia", "lucas", "valen"];
const COMMENTS = ["Muy rico todo.", "Volvería a pedir.", "Buena porción y bien presentado.", "Llegué y ya estaba listo.", "Excelente atención."];
export const EXTRA_HISTORY: DemoHistoryOrder[] = EXTRA_MERCHANTS.filter((m) => !m.recent).flatMap((m, mi) => {
  const names = m.sections!.flatMap((s) => s.products.map((x) => x.name));
  return Array.from({ length: 6 }, (_, i): DemoHistoryOrder => ({
    key: `extra-${m.owner}-${i + 1}`,
    merchant: m.name,
    customer: CUSTOMERS[(i + mi) % CUSTOMERS.length]!,
    daysAgo: 2 + i * 2 + (mi % 2),
    at: "20:15",
    // El primero se repite: arma «Lo más pedido».
    items: [{ product: names[i % 3 === 0 ? 0 : i % names.length]!, quantity: 1 + (i % 2) }],
    end: "COMPLETED",
    ...(i < 5 && { rating: [(i + mi) % 4 === 0 ? 4 : 5, COMMENTS[(i + mi) % COMMENTS.length]!] as [number, string] }),
  }));
});

/** Anuncios del inicio, con la foto del producto o la portada. */
export const DEMO_BANNERS: Array<{ merchant: string; product?: string }> = [
  { merchant: "Umi Sushi", product: "Combinado de 24 piezas" },
  { merchant: "Brasas del Norte", product: "Parrillada para dos" },
  { merchant: "Heladería Copos" },
];

/** Comercios destacados en la lista. */
export const DEMO_FEATURED = ["Pizzería La Nonna", "La Lomoteca"];
