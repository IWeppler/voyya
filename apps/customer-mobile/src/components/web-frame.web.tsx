import { type ReactNode, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon } from "@/components/icon";
import { WebTopBar } from "@/components/web-top-bar";
import { useDesktop } from "@/lib/screen-width";
import { useColorSchemeName, useTheme } from "@/lib/theme";

/**
 * La app en el navegador (ADR 0137): en una computadora, menú arriba y filas con flechas; en cualquier
 * ancho, filas que se arrastran con el mouse. El ancho de cada pantalla lo pone `ScreenColumn`.
 */
export function WebFrame({ children }: { children: ReactNode }) {
  const t = useTheme();
  const desktop = useDesktop();
  const scheme = useColorSchemeName();
  // Lo que dibuja el navegador (cursor, autocompletar) también sigue lo elegido en «Apariencia».
  useEffect(() => {
    document.documentElement.style.colorScheme = scheme;
  }, [scheme]);
  useEffect(dragRowsWithMouse, []);
  useEffect(scrollFromMargins, []);
  // La plantilla de Expo sale en inglés: el navegador ofrecía traducir la página.
  useEffect(() => {
    document.documentElement.lang = "es-AR";
  }, []);
  return (
    <View style={[styles.page, { backgroundColor: t.background }]}>
      {desktop && <WebTopBar />}
      <View style={styles.content}>{children}</View>
      {desktop && <RowArrows />}
      <PageScrollbar />
    </View>
  );
}

/** El contenedor que se desplaza a lo alto y que incluye a `from`. */
function verticalScroller(from: Element | null): Element | null {
  for (let el = from; el; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
}

/** El de la pantalla que se está viendo; no los de una ventana abierta encima. */
function pageScroller(): Element | null {
  for (const x of [0.5, 0.35, 0.65]) {
    const found = verticalScroller(document.elementFromPoint(window.innerWidth * x, window.innerHeight * 0.6));
    if (found && document.getElementById("root")?.contains(found)) return found;
  }
  return null;
}

/** Con la rueda sobre los márgenes de la página también se baja: la que se mueve es la columna. */
function scrollFromMargins() {
  const wheel = (e: WheelEvent) => {
    if (e.ctrlKey || e.shiftKey || !e.deltaY || verticalScroller(e.target as Element)) return;
    pageScroller()?.scrollBy({ top: e.deltaY });
  };
  window.addEventListener("wheel", wheel, { passive: true });
  return () => window.removeEventListener("wheel", wheel);
}

const THUMB_MIN = 48;

/**
 * La barra de desplazamiento, en el borde de la ventana. La del navegador salía en el medio de la
 * página (lo que se mueve es la columna, no el documento), le sacaba 15 px al contenido y cortaba
 * lo que está medido con el ancho entero. Con el dedo no hace falta: solo con mouse.
 */
function PageScrollbar() {
  const t = useTheme();
  const [at, setAt] = useState<{ top: number; height: number; thumb: number; offset: number } | null>(null);
  const [active, setActive] = useState(false);
  const drag = useRef<{ y: number; from: number; el: Element; ratio: number } | null>(null);
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const style = document.createElement("style");
    style.textContent = "#root *{scrollbar-width:none}#root *::-webkit-scrollbar{display:none}";
    document.head.append(style);
    const measure = () => {
      const el = drag.current?.el ?? pageScroller();
      if (!el) return setAt(null);
      const box = el.getBoundingClientRect();
      const thumb = Math.max(THUMB_MIN, (box.height * el.clientHeight) / el.scrollHeight);
      const offset = (el.scrollTop / (el.scrollHeight - el.clientHeight)) * (box.height - thumb);
      setAt((old) => (old && old.top === box.top && old.height === box.height && old.thumb === thumb && old.offset === offset ? old : { top: box.top, height: box.height, thumb, offset }));
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (d) d.el.scrollTop = d.from + (e.clientY - d.y) * d.ratio;
    };
    const up = () => {
      drag.current = null;
      setActive(false);
    };
    measure();
    // El contenido crece al cargar y cambia al navegar, sin que haya desplazamiento.
    const timer = setInterval(measure, 400);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      style.remove();
      clearInterval(timer);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);
  if (!at) return null;
  const grab = (y: number) => {
    const el = pageScroller();
    if (!el) return;
    const ratio = (el.scrollHeight - el.clientHeight) / (at.height - at.thumb);
    const inside = y - at.top;
    // Tocar fuera de la barrita la trae hasta ahí.
    if (inside < at.offset || inside > at.offset + at.thumb) el.scrollTop = (inside - at.thumb / 2) * ratio;
    drag.current = { y, from: el.scrollTop, el, ratio };
    setActive(true);
  };
  return (
    <View
      aria-hidden
      testID="page-scrollbar"
      onPointerDown={(e) => {
        if (e.nativeEvent.button !== 0) return;
        e.preventDefault();
        grab(e.nativeEvent.clientY);
      }}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => !drag.current && setActive(false)}
      style={[styles.scrollbar, { top: at.top, height: at.height }]}
    >
      <View style={[styles.thumb, { height: at.thumb, transform: [{ translateY: at.offset }], backgroundColor: t.muted, opacity: active ? 0.9 : 0.45 }]} />
    </View>
  );
}

/** Alto mínimo de una fila para llevar flechas: las de fotos sí, las de botones chicos no. */
const ARROWS_FROM = 90;

/** Flechas a los costados de la fila de fotos que está bajo el mouse, solo si queda algo para ver de ese lado. */
function RowArrows() {
  const t = useTheme();
  const row = useRef<HTMLElement | null>(null);
  const [at, setAt] = useState<{ top: number; left: number; right: number; back: boolean; next: boolean } | null>(null);
  useEffect(() => {
    const measure = () => {
      const el = row.current;
      if (!el?.isConnected) return setAt(null);
      const box = el.getBoundingClientRect();
      const back = el.scrollLeft > 4;
      const next = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setAt({ top: box.top + box.height / 2, left: box.left, right: window.innerWidth - box.right, back, next });
    };
    const over = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (e.pointerType !== "mouse" || target.closest("[data-testid=row-arrow]")) return;
      let found: HTMLElement | null = null;
      for (let el: HTMLElement | null = target; el && !found; el = el.parentElement) {
        if (el.clientHeight >= ARROWS_FROM && el.scrollWidth > el.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(el).overflowX)) found = el;
      }
      if (found === row.current) return;
      row.current = found;
      measure();
    };
    window.addEventListener("pointerover", over);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("pointerover", over);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, []);
  if (!at) return null;
  const move = (side: 1 | -1) => row.current?.scrollBy({ left: side * row.current.clientWidth * 0.8, behavior: "smooth" });
  // Fuera del recorrido del teclado: ahí las filas ya se recorren con Tab, tarjeta por tarjeta.
  const arrow = (side: 1 | -1) => (
    <Pressable
      testID="row-arrow"
      tabIndex={-1}
      accessibilityRole="button"
      accessibilityLabel={side === 1 ? "Ver más" : "Ver lo anterior"}
      onPress={() => move(side)}
      style={({ pressed }) => [
        styles.arrow,
        { top: at.top - 22, backgroundColor: t.background, borderColor: t.border, transform: [{ rotate: side === 1 ? "180deg" : "0deg" }, { scale: pressed ? 0.95 : 1 }] },
        side === 1 ? { right: at.right + 4 } : { left: at.left + 4 },
      ]}
    >
      <Icon name="back" size={20} color={t.text} />
    </Pressable>
  );
  return (
    <>
      {at.back && arrow(-1)}
      {at.next && arrow(1)}
    </>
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
  page: { flex: 1 },
  content: { flex: 1, overflow: "hidden" },
  scrollbar: { position: "absolute", right: 0, width: 14, alignItems: "center" },
  thumb: { width: 8, borderRadius: 4 },
  arrow: { position: "absolute", width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
