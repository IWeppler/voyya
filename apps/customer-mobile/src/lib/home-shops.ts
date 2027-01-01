/**
 * Qué comercios se muestran en el inicio (ADR 0140): los populares, los que se recorren por día hasta
 * que haya pedidos, y los dos potenciados que encabezan cada lista.
 */
interface Shop {
  id: string;
  openNow: boolean;
  coverUrl: string | null;
  logoUrl: string | null;
  popularRank?: number | null;
  featuredRank: number | null;
}

/** Menos no llenan una fila. */
const MIN_SHOPS = 3;
const MAX_SHOPS = 8;
export const MAX_BOOSTED = 2;

/** Número fijo para un texto: el mismo día, el mismo orden en todos los celulares. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Los populares abiertos o, sin un ranking, «Para conocer hoy»: todos los abiertos con foto, en un
 * orden que cambia cada día para que a cada uno le toque. Los potenciados, que ya encabezan la lista,
 * quedan afuera de este segundo caso si alcanza con los demás.
 */
export function homeShops<S extends Shop>(merchants: S[], boosted: S[], day: string): { kind: "popular" | "today"; merchants: S[] } | null {
  const open = merchants.filter((m) => m.openNow);
  const popular = open.filter((m) => m.popularRank != null).sort((a, b) => a.popularRank! - b.popularRank!);
  if (popular.length >= MIN_SHOPS) return { kind: "popular", merchants: popular.slice(0, MAX_SHOPS) };
  const withPhoto = open.filter((m) => m.coverUrl ?? m.logoUrl);
  const others = withPhoto.filter((m) => !boosted.some((b) => b.id === m.id));
  const pool = others.length >= MIN_SHOPS ? others : withPhoto;
  if (pool.length < MIN_SHOPS) return null;
  return { kind: "today", merchants: [...pool].sort((a, b) => hash(day + a.id) - hash(day + b.id)).slice(0, MAX_SHOPS) };
}

/**
 * Los potenciados que encabezan una lista: dos como mucho. Si hay más, se turnan por hora para que
 * todos los que pagaron se vean primeros; los que no están de turno siguen en su lugar de siempre.
 */
export function boostedFirst<S extends Shop>(list: S[], hour: number): { boosted: S[]; rest: S[] } {
  const paid = list.filter((m) => m.featuredRank != null && m.openNow).sort((a, b) => a.featuredRank! - b.featuredRank!);
  const from = paid.length > MAX_BOOSTED ? hour % paid.length : 0;
  const boosted = [...paid.slice(from), ...paid.slice(0, from)].slice(0, MAX_BOOSTED);
  return { boosted, rest: list.filter((m) => !boosted.includes(m)) };
}
