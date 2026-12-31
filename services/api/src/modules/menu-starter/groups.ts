import type { PackagedKind } from "@pedilo/domain";

/**
 * Qué se busca en el catálogo maestro para armar el catálogo inicial (ADR 0133). La búsqueda devuelve
 * como mucho 50 fichas y no tiene categorías: cada grupo pregunta por las marcas que se venden acá y
 * se queda con lo que de verdad es de ese tipo (`packagedKind`).
 */
export interface StarterGroup {
  key: string;
  /** También es el nombre de la sección que se crea. */
  name: string;
  /** Slug de la categoría de producto (ADR 0027). */
  kinds: readonly PackagedKind[];
  queries: readonly string[];
}

const GROUPS = {
  golosinas: {
    name: "Golosinas",
    kinds: ["golosinas"],
    queries: [
      "chocolate milka", "chocolate cofler", "chocolate aguila", "chocolate block", "bon o bon", "rocklets", "kinder", "ferrero rocher", "chocolate shot", "mantecol", "tita rhodesia", "turron arcor", "turron",
      "chicle beldent", "chicle topline", "chicles", "pastillas halls", "mentos", "tic tac", "menthoplus", "caramelos sugus", "caramelos arcor", "caramelos flynn paff", "caramelos butter toffees", "chupetin pico dulce", "chupetin",
      "gomitas mogul", "gomitas", "barra de cereal", "garrapinada", "marroc", "bombones",
    ],
  },
  alfajores: {
    name: "Alfajores",
    kinds: ["alfajores-y-budines"],
    queries: ["alfajor jorgito", "alfajor guaymallen", "alfajor milka", "alfajor aguila", "alfajor tofi", "alfajor bon o bon", "alfajor terrabusi", "alfajor fantoche", "alfajor oreo", "alfajor havanna", "alfajor cofler", "alfajor vauquita", "alfajor triple", "alfajor", "budin"],
  },
  galletitas: {
    name: "Galletitas",
    kinds: ["galletitas"],
    queries: [
      "galletitas oreo", "galletitas pepitos", "galletitas chocolinas", "galletitas sonrisas", "galletitas rumba", "galletitas melba", "galletitas opera", "galletitas surtido bagley", "galletitas traviata", "galletitas criollitas", "galletitas rex",
      "galletitas club social", "galletitas cerealitas", "galletitas don satur", "bizcochos don satur", "galletitas merengadas", "galletitas amor", "galletitas diversion", "galletitas express", "obleas", "galletitas dulces", "galletitas saladas",
    ],
  },
  snacks: {
    name: "Snacks",
    kinds: ["snacks"],
    queries: ["papas fritas lays", "papas fritas pringles", "papas fritas pehuamar", "papas fritas krachitos", "papas fritas", "doritos", "cheetos", "3d queso", "palitos salados", "chizitos", "mani pelado", "mani japones", "mani", "saladix", "twistos", "nachos", "conitos", "pochoclo", "mix frutos secos"],
  },
  gaseosas: {
    name: "Gaseosas y aguas",
    kinds: ["gaseosas-y-aguas"],
    queries: [
      "gaseosa coca cola", "coca cola zero", "gaseosa sprite", "gaseosa fanta", "gaseosa pepsi", "gaseosa seven up", "gaseosa mirinda", "gaseosa paso de los toros", "gaseosa schweppes", "gaseosa manaos", "gaseosa cunnington", "agua mineral villavicencio",
      "agua mineral eco de los andes", "agua mineral villa del sur", "agua mineral", "agua saborizada levite", "agua saborizada aquarius", "agua saborizada ser", "agua saborizada awafrut", "soda", "agua tonica", "gatorade", "powerade",
    ],
  },
  jugos: { name: "Jugos", kinds: ["jugos"], queries: ["jugo cepita", "jugo baggio", "jugo citric", "jugo ades", "jugo tropicana", "jugo multifruta", "jugo naranja", "jugo en polvo tang", "jugo en polvo clight", "te helado"] },
  energizantes: { name: "Energizantes", kinds: ["energizantes"], queries: ["energizante speed", "energizante monster", "energizante red bull", "energizante rockstar", "energizante"] },
  cervezas: {
    name: "Cervezas",
    kinds: ["cervezas"],
    queries: ["cerveza quilmes", "cerveza brahma", "cerveza stella artois", "cerveza heineken", "cerveza andes", "cerveza patagonia", "cerveza imperial", "cerveza schneider", "cerveza santa fe", "cerveza budweiser", "cerveza corona", "cerveza miller", "cerveza amstel", "cerveza salta", "cerveza lata", "cerveza"],
  },
  vinos: {
    name: "Vinos y espumantes",
    kinds: ["vinos"],
    queries: ["vino toro", "vino termidor", "vino uvita", "vino michel torino", "vino santa julia", "vino trumpeter", "vino alma mora", "vino novecento", "vino trapiche", "vino norton", "vino malbec", "vino cabernet", "vino blanco dulce", "champagne chandon", "champagne", "espumante", "sidra"],
  },
  destilados: {
    name: "Aperitivos y destilados",
    kinds: ["espirituosas"],
    queries: ["fernet branca", "fernet 1882", "fernet", "gancia", "campari", "aperol", "cinzano", "vodka smirnoff", "vodka skyy", "vodka absolut", "gin gordons", "gin beefeater", "gin", "whisky", "ron", "tequila", "licor", "dr lemon"],
  },
  helados: { name: "Helados envasados", kinds: ["helados-envasados"], queries: ["helado palito", "helado bombon", "helado frigor", "helado arcor", "helado pote", "helado"] },
  almacen: {
    name: "Almacén",
    kinds: ["almacen"],
    queries: [
      "yerba playadito", "yerba taragui", "yerba", "azucar", "cafe la virginia", "cafe nescafe", "te en saquitos", "mate cocido", "cacao nesquik", "fideos matarazzo", "fideos lucchetti", "fideos", "arroz gallo", "arroz", "harina", "polenta", "aceite girasol", "aceite oliva", "sal fina", "vinagre",
      "mayonesa hellmanns", "ketchup", "mostaza", "savora", "pure de tomate", "tomate triturado", "salsa lista", "arvejas", "choclo", "lentejas", "atun", "caldo", "sopa", "mermelada", "dulce de leche", "dulce de batata", "miel", "edulcorante", "gelatina", "flan", "premezcla", "pan rallado", "avena", "cereales",
    ],
  },
  lacteos: { name: "Lácteos y fiambres", kinds: ["lacteos-y-fiambres"], queries: ["leche entera", "leche descremada", "leche chocolatada", "yogur la serenisima", "yogur ser", "yogur", "queso crema", "queso rallado", "queso cremoso", "manteca", "crema de leche", "ricota", "postre serenito", "salchichas", "jamon cocido", "salame", "tapas empanadas", "tapas tarta"] },
  higiene: {
    name: "Higiene y cuidado personal",
    kinds: ["perfumeria"],
    queries: ["shampoo", "acondicionador", "jabon de tocador", "desodorante rexona", "desodorante axe", "desodorante dove", "crema dental colgate", "cepillo dental", "toallitas femeninas", "protectores diarios", "tampones", "preservativos", "maquina de afeitar", "panuelos descartables", "alcohol en gel", "crema de manos"],
  },
  limpieza: {
    name: "Limpieza",
    kinds: ["limpieza"],
    queries: ["lavandina ayudin", "lavandina", "detergente magistral", "detergente", "jabon liquido ropa", "jabon en polvo", "suavizante", "limpiador cif", "limpiador procenex", "desodorante de ambiente", "desodorante de piso", "insecticida raid", "papel higienico", "rollo de cocina", "servilletas", "esponja", "bolsas de residuos", "fosforos", "encendedor", "pilas"],
  },
  bebes: { name: "Bebés", kinds: ["bebes"], queries: ["pañales pampers", "pañales huggies", "pañales babysec", "pañales", "toallitas humedas bebe", "leche infantil"] },
  mascotas: { name: "Mascotas", kinds: ["mascotas"], queries: ["alimento perro", "alimento gato", "dog chow", "pedigree", "whiskas", "piedras sanitarias"] },
} satisfies Record<string, Omit<StarterGroup, "key">>;

export type StarterGroupKey = keyof typeof GROUPS;

const pick = (...keys: StarterGroupKey[]): StarterGroup[] => keys.map((key) => ({ key, ...GROUPS[key] }));

const SOFT = ["gaseosas", "jugos", "energizantes"] as const;
const ALCOHOL = ["cervezas", "vinos", "destilados"] as const;

/** En comida y emprendimientos solo las bebidas son envasadas: el resto lo hace cada comercio. */
export const DRINK_GROUPS = pick(...SOFT, ...ALCOHOL);
export const KIOSK_GROUPS = pick("golosinas", "alfajores", "galletitas", "snacks", ...SOFT, ...ALCOHOL, "helados", "almacen", "higiene", "limpieza");
export const MARKET_GROUPS = pick("almacen", "lacteos", "galletitas", "golosinas", "alfajores", "snacks", ...SOFT, ...ALCOHOL, "limpieza", "higiene", "bebes", "mascotas", "helados");

/** Vienen tildados en un kiosco: lo que todos tienen. */
export const KIOSK_DEFAULTS: ReadonlySet<string> = new Set<StarterGroupKey>(["golosinas", "alfajores", "galletitas", "snacks", "gaseosas", "jugos", "energizantes"]);
