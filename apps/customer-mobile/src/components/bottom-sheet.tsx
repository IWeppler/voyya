import { type ReactNode, useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SheetInsets } from "@/components/sheet-insets";
import { useDesktop, webDialog } from "@/lib/screen-width";
import { radius, space, useTheme } from "@/lib/theme";

const OPEN_MS = 260;
const CLOSE_MS = 200;

/**
 * Hoja que sube desde abajo. El fondo oscuro aparece de a poco en su lugar y solo la hoja se
 * desliza (con `animationType="slide"` del Modal subía todo junto, fondo incluido). Al cerrar
 * se anima la salida y recién después se desmonta. Sin movimiento si el teléfono pide reducirlo.
 */
export function BottomSheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const [mounted, setMounted] = useState(visible);
  const [height, setHeight] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  const reduceMotion = useReduceMotion();
  // En una computadora es una ventana en el centro: aparece en su lugar, no sube desde abajo.
  const desktop = useDesktop();

  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    // Se espera a medir la hoja para que arranque justo debajo del borde de la pantalla.
    if (!mounted || (visible && height === 0)) return;
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reduceMotion ? 0 : visible ? OPEN_MS : CLOSE_MS,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) {
        setMounted(false);
        setHeight(0);
      }
    });
    return () => animation.stop();
  }, [visible, mounted, height, progress, reduceMotion]);

  if (!mounted) return null;

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [desktop ? 12 : height || 1000, 0] });
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <SheetInsets>
      <View style={[styles.root, desktop && styles.centered]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" />
        </Animated.View>
        <Animated.View onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={[webDialog, { transform: [{ translateY }] }, desktop && [styles.clip, { opacity: progress }]]} accessibilityViewIsModal>
          <SheetBody dialog={desktop}>{children}</SheetBody>
        </Animated.View>
      </View>
      </SheetInsets>
    </Modal>
  );
}

/** Va aparte para leer los márgenes de la ventana del Modal, no los de la pantalla de abajo. */
function SheetBody({ children, dialog }: { children: ReactNode; dialog: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.sheet, { backgroundColor: t.background, paddingBottom: insets.bottom + space.lg }, dialog && styles.dialog]}>
      {!dialog && <View style={[styles.grabber, { backgroundColor: t.border }]} />}
      {children}
    </View>
  );
}

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  centered: { justifyContent: "center", padding: space.xl },
  clip: { borderRadius: radius.lg, overflow: "hidden" },
  dialog: { borderRadius: radius.lg, paddingTop: space.xl },
  backdrop: { backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingHorizontal: space.lg },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: radius.pill, marginTop: space.sm, marginBottom: space.md },
});
