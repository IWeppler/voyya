import { useSyncExternalStore } from "react";

/**
 * Lo que se busca en el inicio. Vive afuera de la pantalla porque en una computadora el buscador está en
 * el menú de arriba (`WebTopBar`) y se usa desde cualquier página.
 */
interface HomeSearch {
  query: string;
  /** Con el buscador abierto, el inicio muestra ideas y resultados. */
  open: boolean;
}
let state: HomeSearch = { query: "", open: false };
const listeners = new Set<() => void>();

export function setHomeSearch(next: Partial<HomeSearch>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
export const useHomeSearch = () => useSyncExternalStore(subscribe, () => state, () => state);
