import { useEffect, useRef } from "react";
import { type Insets, Pressable, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";

import { Icon } from "@/components/icon";
import { radius } from "@/lib/theme";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/**
 * Corazón de favoritos. Al guardar, se achica apenas, vuelve con un rebote corto y suelta un aro que
 * se desvanece; al quitar, solo se achica y vuelve. Se anima únicamente lo que la persona tocó: al
 * llegar los favoritos guardados no se mueve nada. Todo es escala y opacidad, así que no cambia el
 * alto de la fila. Con «reducir movimiento», el corazón solo cambia de color.
 */
export function HeartButton({
  favorite,
  onPress,
  label,
  color,
  activeColor,
  size = 21,
  disabled = false,
  hitSlop = 8,
  style,
}: {
  favorite: boolean;
  onPress: () => void;
  label: string;
  color: string;
  activeColor: string;
  size?: number;
  /** Mientras se guarda: no acepta otro toque, pero se ve igual (atenuarlo parecía un parpadeo). */
  disabled?: boolean;
  hitSlop?: number | Insets;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const ring = useSharedValue(1);
  const tapped = useRef(false);

  useEffect(() => {
    if (!tapped.current) return;
    tapped.current = false;
    if (reduced) return;
    if (favorite) {
      scale.set(withSequence(withTiming(0.8, { duration: 80, easing: EASE_OUT }), withSpring(1, { mass: 1, stiffness: 420, damping: 13 })));
      ring.set(0);
      ring.set(withTiming(1, { duration: 420, easing: EASE_OUT }));
    } else {
      scale.set(withSequence(withTiming(0.86, { duration: 80, easing: EASE_OUT }), withTiming(1, { duration: 160, easing: EASE_OUT })));
    }
  }, [favorite, reduced, scale, ring]);

  const heartStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - ring.get()), transform: [{ scale: 0.6 + ring.get() }] }));

  return (
    <Pressable
      onPress={() => {
        tapped.current = true;
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: favorite, disabled }}
      hitSlop={hitSlop}
      style={({ pressed }) => [style, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={{ width: size, height: size }}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ring, { borderColor: activeColor }, ringStyle]} />
        <Animated.View style={heartStyle}>
          <Icon name={favorite ? "heartFilled" : "heart"} size={size} color={favorite ? activeColor : color} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ring: { borderRadius: radius.pill, borderWidth: 2 },
});
