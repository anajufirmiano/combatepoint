import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Text } from '@/components/text';
import { colors, fonts } from '@/lib/theme';

export const APP_NAME = 'CombatePoint';

/**
 * Geometria oficial do símbolo Tatame (grid 96): quatro tatames em giro horário
 * ao redor do meio-tatame central em âmbar. Ver BRAND_BOOK.md.
 */
export const TATAME_BARS = [
  'M8 8H62V22H8Z', // topo
  'M74 8H88V62H74Z', // direita
  'M34 74H88V88H34Z', // base
  'M8 34H22V88H8Z', // esquerda
] as const;

/** Símbolo Tatame. `mono` pinta tudo numa cor só (bordado, carimbo, monocromático). */
export function TatameMark({
  size = 48,
  barColor = colors.textPrimary,
  pointColor = colors.primary,
  mono,
}: {
  size?: number;
  barColor?: string;
  pointColor?: string;
  mono?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={TATAME_BARS.join(' ')} fill={mono ?? barColor} />
      <Rect testID="tatame-point" x={36} y={36} width={24} height={24} rx={3} fill={mono ?? pointColor} />
    </Svg>
  );
}

/** Logo horizontal: símbolo Tatame + "CombatePoint" em Space Grotesk Bold (caixa mista, −2%). */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={APP_NAME} style={styles.row}>
      <TatameMark size={size * 1.25} />
      <Text style={[styles.word, { fontSize: size, letterSpacing: -size * 0.02 }]}>{APP_NAME}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  word: { fontFamily: fonts.display, color: colors.textPrimary },
});
