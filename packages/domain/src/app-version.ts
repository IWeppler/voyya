/**
 * ¿Esta versión de la app ya no se puede usar? (ADR 0114). `build` es el número de build instalado.
 * Ante la duda (sin mínimo cargado, build desconocido) la app sigue andando.
 */
export function mustUpdateApp(build: string | null | undefined, minBuild: number | null | undefined): boolean {
  if (!minBuild || !build || !/^\d+$/.test(build)) return false;
  return Number(build) < minBuild;
}
