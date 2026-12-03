import { Alert, Linking, Pressable, StyleSheet } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';

import { Text } from '@/components/text';
import { instagramUrl } from '@/lib/format';
import { colors, fonts, radius, spacing, states } from '@/lib/theme';

/** Glifo do Instagram (contorno), na cor do texto: sem gradiente para não brigar com a paleta. */
export function InstagramGlyph({ size = 16, color = colors.textPrimary }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Rect x={3} y={3} width={18} height={18} rx={5} stroke={color} strokeWidth={2} fill="none" />
      <Circle cx={12} cy={12} r={4} stroke={color} strokeWidth={2} fill="none" />
      <Circle cx={17.3} cy={6.7} r={1.2} fill={color} />
    </Svg>
  );
}

/** Chip "ícone + @usuario" que abre o perfil no app do Instagram. */
export function InstagramChip({ user, compact }: { user: string; compact?: boolean }) {
  const handle = user.replace(/^@+/, '');
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Instagram @${handle}`}
      hitSlop={compact ? 6 : 0}
      onPress={() =>
        Linking.openURL(instagramUrl(handle)).catch(() => Alert.alert('Não foi possível abrir o Instagram.'))
      }
      style={({ pressed }) => [styles.chip, compact && styles.compact, pressed && { backgroundColor: states.surfacePressed }]}>
      <InstagramGlyph size={compact ? 14 : 16} />
      <Text style={[styles.text, compact && { fontSize: 13 }]} numberOfLines={1}>
        @{handle}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.sm,
    minHeight: 44,
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  compact: { minHeight: 32, maxWidth: 170, paddingHorizontal: spacing.sm + 2, gap: 6, borderRadius: radius.sm },
  text: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 14, color: colors.textPrimary },
});
