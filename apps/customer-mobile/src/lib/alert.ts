import { Alert } from "react-native";

/** Avisos y confirmaciones del sistema. En la web, `alert.web.ts`: ahí `Alert` no muestra nada. */
export const showAlert = (title: string, message: string): void => Alert.alert(title, message);

/** Pregunta antes de algo que no se deshace. */
export function confirmAlert(title: string, message: string, { cancel, confirm, onConfirm }: { cancel: string; confirm: string; onConfirm: () => void }): void {
  Alert.alert(title, message, [
    { text: cancel, style: "cancel" },
    { text: confirm, style: "destructive", onPress: onConfirm },
  ]);
}
