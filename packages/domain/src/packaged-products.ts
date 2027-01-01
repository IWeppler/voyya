import { normalizeSearch } from "./search";

/**
 * Qué es un producto envasado, por su nombre (ADR 0133). El catálogo maestro no trae categoría: con
 * esto se le pone el tipo (el slug de la categoría global, ADR 0027) y se separan las bebidas.
 */
export type PackagedKind =
  | "gaseosas-y-aguas"
  | "jugos"
  | "energizantes"
  | "cervezas"
  | "vinos"
  | "espirituosas"
  | "golosinas"
  | "alfajores-y-budines"
  | "galletitas"
  | "snacks"
  | "helados-envasados"
  | "almacen"
  | "lacteos-y-fiambres"
  | "limpieza"
  | "perfumeria"
  | "mascotas"
  | "bebes";

const re = (...words: string[]) => new RegExp(`\\b(${words.join("|")})\\b`);

/** Nombran una bebida o una golosina pero son otra cosa: «vinagre de vino», «jabón de coco». */
const HOUSEWARE = re(
  "vasos?", "copas?", "jarras?", "botella termica", "destapador(es)?", "sacacorchos", "enfriador", "conservadora", "hielera", "moldes?", "juguetes?", "munecos?", "remeras?",
  "libros?", "velas?", "difusor", "set de", "portavasos", "dispenser", "maquina", "cafetera", "exprimidor", "juguera", "mochilas?", "luncheras?", "disfraz", "globos?", "stickers?",
);
const PETS = re("perros?", "gatos?", "cachorros?", "mascotas?", "pedigree", "whiskas", "dog chow", "cat chow", "piedras? sanitarias?");
const BABIES = re("panal(es)?", "bebes?", "leche infantil", "mamadera", "chupete", "nutrilon", "vital infantil");
const CLEANING = re(
  "lavandina", "detergente", "limpiador(es)?", "desinfectante", "jabon (liquido )?(para )?(la )?ropa", "jabon en polvo", "suavizante", "lavavajillas", "lustramuebles", "insecticida", "repelente",
  "esponjas?", "trapos?", "rollo(s)? de cocina", "papel higienico", "servilletas?", "bolsas? (de )?(residuos?|consorcio)", "desodorante (de )?(ambientes?|pisos?)", "aromatizante", "quitamanchas", "limpiavidrios", "fosforos", "encendedor(es)?", "pilas?",
);
const HYGIENE = re(
  "shampoo", "champu", "acondicionador", "jabon", "desodorante", "antitranspirante", "crema (dental|corporal|de manos|facial|para peinar)", "pasta dental", "cepillo", "toallas? (femeninas?|humedas?|intimas?)", "toallitas", "tampones", "protector(es)? diarios?",
  "preservativos?", "afeitadoras?", "maquinas? de afeitar", "perfume", "colonia", "talco", "enjuague", "panuelos?", "algodon", "hisopos?", "gel intimo", "micelar", "termal", "oxigenada", "tonico", "locion", "body splash", "alcohol en gel",
);

// Comestibles que nombran una bebida o una golosina sin serlo.
const GROCERY = re(
  "vinagre", "aceto", "vinagreta", "salsa", "aderezo", "caldo", "arroz", "fideos?", "tallarines?", "harina", "polenta", "azucar", "edulcorante", "sal", "aceite", "yerba", "te", "mate cocido", "cafe", "atun", "caballa", "sardinas?",
  "tomate", "pure de", "arvejas?", "choclo", "lentejas?", "garbanzos?", "porotos?", "mermelada", "miel", "mayonesa", "ketchup", "mostaza", "sopa", "premezcla", "bizcochuelo", "gelatina", "flan", "postre", "levadura", "polvo", "pan rallado", "rebozador",
  "avena", "granola", "cereal(es)?", "dulce de (leche|batata|membrillo)", "especias?", "oregano", "pimenton", "condimento", "duraznos? (en|al)", "anana en", "coctel de frutas", "aceitunas?", "bano de", "cobertura", "esencia", "cacao", "leche en polvo", "leche condensada", "crema de coco", "coco rallado",
);
const DAIRY = re("yogur(t)?", "yogurisimo", "queso", "manteca", "margarina", "crema de leche", "leche", "jamon", "salame", "salamin", "mortadela", "salchichas?", "paleta", "postrecito", "danonino", "ricota", "ravioles", "tapas? (de|para)", "chocolatada", "actimel");

const SPIRITS = re(
  "fernet", "whisky", "whiskey", "whiskies", "gin", "vodka", "ron", "tequila", "licor(es)?", "cognac", "conac", "brandy", "grappa", "pisco", "cachaca", "aperitivo", "aperol", "campari", "vermut", "vermouth", "gancia", "cinzano", "martini", "cynar",
  "amargo obrero", "ginebra", "anis", "jagermeister", "baileys", "bitter", "hesperidina", "pineral", "branca", "absolut", "smirnoff", "skyy", "daikiri", "daiquiri", "mojito", "legui", "bols", "limoncello", "sambuca", "mezcal", "bourbon", "dr lemon", "hard seltzer",
);
const WINE = re("vinos?", "champagne", "champana", "champan", "espumantes?", "espumosos?", "malbec", "cabernet", "merlot", "syrah", "chardonnay", "sauvignon", "torrontes", "bonarda", "tempranillo", "pinot", "sidras?", "frizzante", "clerico", "sangria", "extra brut");
const BEER = re("cervezas?", "quilmes", "heineken", "stella artois", "patagonia (amber|bohemian|weisse|ipa|24 7|lager)", "imperial (lager|ipa|stout|amber|golden)", "budweiser", "andes origen", "schneider", "miller", "isenbeck", "amstel", "warsteiner", "grolsch");
const ENERGY = re("energizantes?", "bebida energetica", "energy drink", "red bull", "speed (unlimited|energy)", "monster( energy)?", "rockstar");
const SODA = re(
  "gaseosas?", "coca cola", "pepsi", "sprite", "fanta", "seven up", "7 ?up", "mirinda", "schweppes", "paso de los toros", "manaos", "cunnington", "tonica", "agua(s)? (mineral|mineralizada|saborizada|de mesa|sin gas|con gas|gasificada|finamente|tonica|potable|natural|baja|de manantial|purificada)",
  "soda", "sodas", "villavicencio", "villa del sur", "eco de los andes", "bonaqua", "glaciar", "ser", "levite", "aquarius", "awafrut", "gatorade", "powerade", "isotonica", "bebida deportiva", "h2oh", "dasani", "kin",
);
const JUICE = re("jugos?", "cepita", "baggio", "nectar", "citric", "ades", "tropicana", "limonada", "bebida (a base )?de (soja|almendras?|coco|avena)", "naranjada", "te helado", "ice tea");

const ALFAJOR = re("alfajor(es|cito|citos)?", "budin(es)?", "panettone", "pan dulce", "magdalenas?", "madalenas?", "muffins?", "bay biscuit");
const COOKIES = re("galletitas?", "galletas?", "galleta", "bizcochos?", "bizcochitos?", "obleas?", "crackers?", "vainillas", "oreo", "pepitos", "chocolinas", "melba", "sonrisas", "rumba", "merengadas", "criollitas", "surtido bagley", "opera", "tostadas", "grisines", "talitas", "don satur");
const CANDY = re(
  "caramelos?", "chicles?", "chupetin(es)?", "gomitas?", "chocolates?", "bombon(es)?", "turron(es)?", "pastillas?", "confites?", "malvaviscos?", "marshmallows?", "mantecol", "bocadito", "garrapinada", "mentitas?", "golosinas?", "tableta", "rocklets", "bon o bon", "bonobon", "cofler", "shot",
  "milka", "beldent", "topline", "tic tac", "halls", "mentos", "sugus", "mogul", "flynn paff", "palitos? de la selva", "billiken", "aguila", "kinder", "ferrero", "snickers", "twix", "m ?m s", "kit ?kat", "toblerone", "cabsha", "tita", "rhodesia", "nugaton", "marroc", "huevo sorpresa", "barra(s|ita|itas)? de cereal", "bananita", "lollipop", "vauquita", "tubby",
);
const SNACK = re(
  "papas? fritas?", "papas? (lays|pringles|pehuamar|corte|sabor)", "snacks?", "palitos? salados?", "chizitos?", "doritos", "cheetos", "nachos", "mani", "manies", "pochoclos?", "pororo", "conitos?", "3d", "tutucas?", "lays?", "lay s", "pringles", "pehuamar", "saladix", "twistos", "rueditas", "castanas?", "almendras?", "nueces", "pistachos?", "mix de frutos", "semillas de girasol", "tortillas de maiz", "chips", "batatas fritas", "krachitos", "papas bun",
);
const ICE_CREAM = re("helados?", "palito helado", "bombon helado", "frigor", "torpedo", "cucurucho");

// De lo más específico a lo más general: el primero que coincide gana.
const RULES: Array<[RegExp, PackagedKind]> = [
  [PETS, "mascotas"],
  [BABIES, "bebes"],
  [CLEANING, "limpieza"],
  [HYGIENE, "perfumeria"],
  [ICE_CREAM, "helados-envasados"],
  [ALFAJOR, "alfajores-y-budines"],
  [COOKIES, "galletitas"],
];
const SWEETS: Array<[RegExp, PackagedKind]> = [
  [CANDY, "golosinas"],
  [SNACK, "snacks"],
];
const DRINKS: Array<[RegExp, PackagedKind]> = [
  [SPIRITS, "espirituosas"],
  [ENERGY, "energizantes"],
  [BEER, "cervezas"],
  [WINE, "vinos"],
  [JUICE, "jugos"],
  [SODA, "gaseosas-y-aguas"],
];
/** Empieza diciendo qué bebida es: le gana a cualquier otra palabra («Gaseosa Fanta naranja», «Vino tinto dulce»). */
const LEADING: Array<[RegExp, PackagedKind]> = [
  [/^((pinta|chopp?|jarra|balde|porron|botella|lata)s? (de )?)?(cervezas?)\b/, "cervezas"],
  [/^((copa|jarra|botella)s? de )?(vinos?|champagne|champana|champan|espumantes?|sidras?)\b/, "vinos"],
  [/^(fernet|whisky|whiskey|gin|vodka|ron|tequila|licor|aperitivo|vermouth|vermut|ginebra|cognac|conac)\b/, "espirituosas"],
  [/^(energizantes?|bebida energetica|bebida energizante)\b/, "energizantes"],
  [/^(jugos?|nectar|limonada)\b(?!.*\bpolvo\b)/, "jugos"],
  [/^(gaseosas?|soda|sodas|bebida isotonica|bebida deportiva|coca cola|pepsi|sprite|fanta|seven up|7 ?up)\b/, "gaseosas-y-aguas"],
  [/^(aguas?)\b(?!.*\b(micelar|termal|oxigenada|destilada|colonia|jane)\b)/, "gaseosas-y-aguas"],
  [/^(papas? fritas?|snacks?|mani|palitos? salados?|pochoclos?|nachos)\b/, "snacks"],
  [/^(caramelos?|chicles?|chupetin(es)?|gomitas?|chocolates?|bombon(es)?|turron(es)?|pastillas?|confites?|tableta|bocadito)\b(?!.*\b(helados?|para taza)\b)/, "golosinas"],
];

const first = (rules: Array<[RegExp, PackagedKind]>, text: string) => rules.find(([rule]) => rule.test(text))?.[1] ?? null;

/** null = no se sabe. Es una ayuda para completar: el comercio lo puede cambiar. */
export function packagedKind(name: string): PackagedKind | null {
  const text = normalizeSearch(name);
  const leading = first(LEADING, text);
  if (leading) return leading;
  if (HOUSEWARE.test(text)) return null;
  return (
    first(RULES, text) ??
    // «Vinagre de vino», «café con cacao» o «leche chocolatada» no son bebidas ni golosinas.
    (GROCERY.test(text) && !CANDY.test(text) && !SNACK.test(text) && !JUICE.test(text) ? "almacen" : null) ??
    (DAIRY.test(text) && !CANDY.test(text) && !SNACK.test(text) ? "lacteos-y-fiambres" : null) ??
    first(DRINKS, text) ??
    first(SWEETS, text)
  );
}

const DRINK_KINDS: ReadonlySet<string> = new Set<PackagedKind>(["gaseosas-y-aguas", "jugos", "energizantes", "cervezas", "vinos", "espirituosas"]);
const ALCOHOL_KINDS: ReadonlySet<string> = new Set<PackagedKind>(["cervezas", "vinos", "espirituosas"]);

export const isDrinkKind = (kind: string | null): boolean => kind !== null && DRINK_KINDS.has(kind);

const NO_ALCOHOL = /\b(sin alcohol|0 0|0 alcohol|cero alcohol|desalcoholizad[oa]|terma)\b/;
/** Una comida hecha con alcohol no es una bebida: «Pollo al vino», «Milanesa con salsa de cerveza». */
const COOKED_WITH = /\b(al|a la|en|con|sabor|sabor a|salsa de|reduccion de) (el |la )?(\w+ )?(vinos?|cervezas?|champagne|champana|whisky|ron|malbec|fernet|gin|licor|vodka|aperitivo)\b/;

/** ¿Se vende solo a mayores (ADR 0037)? Las versiones sin alcohol, no. */
export function isAlcoholicProduct(name: string): boolean {
  const text = normalizeSearch(name);
  if (NO_ALCOHOL.test(text)) return false;
  const lead = first(LEADING, text);
  if (lead) return ALCOHOL_KINDS.has(lead);
  const kind = packagedKind(name);
  return kind !== null && ALCOHOL_KINDS.has(kind) && !COOKED_WITH.test(text);
}

/** Tipos de producto que son siempre alcohol: los `slug` coinciden con los de la base. */
export const ALCOHOL_CATEGORY_SLUGS: readonly string[] = [...ALCOHOL_KINDS];

/** Si un producto es +18: lo marcó el comercio, lo dice el nombre o su tipo. Destildarlo no alcanza (spec 001). */
export const isAdultProduct = (p: { marked: boolean; name: string; alcoholCategory: boolean }): boolean =>
  p.marked || isAlcoholicProduct(p.name) || (p.alcoholCategory && !NO_ALCOHOL.test(normalizeSearch(p.name)));

/**
 * Si lo elegido es +18: el producto, o la variante u opción («Hamburguesa» con «Cerveza»). El resto de las
 * combinaciones del mismo producto las puede comprar cualquiera.
 */
export const isAdultSelection = (productIsAdult: boolean, chosen: Array<string | null | undefined>): boolean =>
  productIsAdult || chosen.some((name) => !!name && isAlcoholicProduct(name));
