import { type ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";

import { WEB_MAX_WIDTH } from "@/lib/screen-width";
import { useTheme } from "@/lib/theme";

/** La app en el navegador (ADR 0137): una columna centrada y filas que se arrastran con el mouse. */
export function WebFrame({ children }: { children: ReactNode }) {
  const t = useTheme();
  useEffect(dragRowsWithMouse, []);
  return (
    <View style={[styles.page, { backgroundColor: t.surface }]}>
      <View style={[styles.column, { backgroundColor: t.background }]}>{children}</View>
    </View>
  );
}

/** Cuánto hay que mover el mouse para que sea un arrastre y no un clic. */
const DRAG_FROM = 6;

/** Las filas horizontales no muestran barra: con el dedo se deslizan y con el mouse no había cómo. */
function dragRowsWithMouse() {
  let row: HTMLElement | null = null;
  let startX = 0;
  let startScroll = 0;
  let dragged = false;
  const down = (e: PointerEvent) => {
    dragged = false;
    row = null;
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    for (let el = e.target as HTMLElement | null; el; el = el.parentElement) {
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return;
      if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) {
        row = el;
        startX = e.clientX;
        startScroll = el.scrollLeft;
        return;
      }
    }
  };
  const move = (e: PointerEvent) => {
    if (!row) return;
    const delta = e.clientX - startX;
    if (!dragged && Math.abs(delta) < DRAG_FROM) return;
    dragged = true;
    row.scrollLeft = startScroll - delta;
  };
  const up = () => {
    row = null;
  };
  // Soltar después de arrastrar no abre la tarjeta que quedó abajo.
  const click = (e: MouseEvent) => {
    if (!dragged) return;
    dragged = false;
    e.preventDefault();
    e.stopPropagation();
  };
  // Sin esto el navegador se lleva la foto o el link en vez de mover la fila.
  const native = (e: DragEvent) => row && e.preventDefault();
  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("click", click, true);
  window.addEventListener("dragstart", native, true);
  return () => {
    window.removeEventListener("pointerdown", down, true);
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("click", click, true);
    window.removeEventListener("dragstart", native, true);
  };
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center" },
  column: { flex: 1, width: "100%", maxWidth: WEB_MAX_WIDTH, overflow: "hidden" },
});
