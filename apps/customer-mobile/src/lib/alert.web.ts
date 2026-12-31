/** Versión web de `alert.ts`: los carteles del navegador (`Alert` de React Native ahí no hace nada). */
export const showAlert = (title: string, message: string): void => window.alert(`${title}\n\n${message}`);

export function confirmAlert(title: string, message: string, { onConfirm }: { cancel: string; confirm: string; onConfirm: () => void }): void {
  if (window.confirm(`${title}\n\n${message}`)) onConfirm();
}
