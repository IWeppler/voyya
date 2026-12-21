/** Un link de la web (`voyya.com.ar/tostado/...`, ADR 0108) abre ese comercio; el resto, el inicio. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  const web = /(?:voyya\.com\.ar)?\/tostado\/([^/?#]+)(\/[^?#]*)?/.exec(path);
  if (!web) return path;
  return web[1] === "rubro" ? "/" : `/merchant/${web[1]}`;
}
