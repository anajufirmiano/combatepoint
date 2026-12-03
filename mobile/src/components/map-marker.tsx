import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { MapPin } from '@/api/types';
import { TATAME_BARS } from '@/components/logo';
import { type Family, familyOf } from '@/components/tags';
import { colors } from '@/lib/theme';

/** Tamanho da área do marcador (o pino + o espaço do indicador de seleção). */
export const MARKER_BOX = 48;
const SHAPE = 22;

/**
 * Família do pino: a do próximo treino. Se o treino mistura famílias,
 * vale a primeira modalidade cadastrada (a principal no wizard).
 */
export function pinFamily(pin: MapPin): Family {
  const first = pin.next_occurrence.modalities[0];
  return first ? familyOf(first.category) : 'grappling';
}

/** Grappling = círculo Verde Tatame; Trocação = losango Azul Córner (cor e forma, legível para daltônicos). */
export function CategoryShape({ family }: { family: Family }) {
  return family === 'grappling' ? (
    <View testID="pin-grappling" style={[styles.shape, styles.circle]} />
  ) : (
    <View testID="pin-striking" style={[styles.shape, styles.diamond]} />
  );
}

/** Indicador de seleção: as 4 barras do logo Tatame, em âmbar, giram para o lugar em volta do pino. */
export function SelectionRing({ animate = true }: { animate?: boolean }) {
  // Animated (nativo) em vez de Reanimated: o marcador vira bitmap no Android e só precisa de 360 ms.
  const [progress] = useState(() => new Animated.Value(animate ? 0 : 1));
  useEffect(() => {
    if (!animate) return;
    Animated.timing(progress, {
      toValue: 1,
      duration: 360,
      easing: Easing.out(Easing.back(1.4)),
      useNativeDriver: true,
    }).start();
  }, [animate, progress]);
  const rotate = progress.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] });
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  return (
    <Animated.View
      testID="pin-selection"
      style={[StyleSheet.absoluteFill, { opacity: progress, transform: [{ rotate }, { scale }] }]}>
      <Svg width={MARKER_BOX} height={MARKER_BOX} viewBox="0 0 96 96">
        <Path d={TATAME_BARS.join(' ')} fill={colors.primary} />
      </Svg>
    </Animated.View>
  );
}

export function PinMarker({ family, selected }: { family: Family; selected: boolean }) {
  return (
    <View style={styles.box} collapsable={false}>
      {selected ? <SelectionRing /> : null}
      <CategoryShape family={family} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: MARKER_BOX, height: MARKER_BOX, alignItems: 'center', justifyContent: 'center' },
  shape: { width: SHAPE, height: SHAPE, borderWidth: 3, borderColor: colors.background },
  circle: { borderRadius: SHAPE / 2, backgroundColor: colors.grapplingTag },
  diamond: {
    width: SHAPE - 4,
    height: SHAPE - 4,
    borderRadius: 3,
    backgroundColor: colors.strikingTag,
    transform: [{ rotate: '45deg' }],
  },
});
