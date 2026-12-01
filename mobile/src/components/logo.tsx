import { StyleSheet } from 'react-native';

import { Text } from '@/components/text';
import { colors, fonts } from '@/lib/theme';

export const APP_NAME = 'CombatePoint';

/** Logotipo em texto: COMBAT·E·POINT com o "E" em laranja, para não ler como "CombatPoint". */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Text
      accessibilityRole="header"
      accessibilityLabel={APP_NAME}
      style={[styles.word, { fontSize: size, letterSpacing: -size * 0.03 }]}>
      COMBAT<Text style={[styles.word, styles.e, { fontSize: size }]}>E</Text>POINT
    </Text>
  );
}

const styles = StyleSheet.create({
  word: { fontFamily: fonts.display, color: colors.textPrimary },
  e: { color: colors.primary },
});
