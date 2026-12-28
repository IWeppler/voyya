import { formatARS } from "@pedilo/domain";

/** Positivo: el comercio le debe al repartidor. Negativo: el repartidor le debe efectivo. */
export const balanceText = (minor: number): string => (minor > 0 ? `Le debés ${formatARS(minor)}` : minor < 0 ? `Te debe ${formatARS(-minor)}` : "Al día");

export const balanceTone = (minor: number): string =>
  minor > 0 ? "font-medium text-amber-800 dark:text-amber-300" : minor < 0 ? "font-medium text-emerald-800 dark:text-emerald-300" : "text-muted-foreground";
