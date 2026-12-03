import { StyleSheet, View } from 'react-native';

import type { OpenMatTag } from '@/api/types';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Chip } from '@/components/ui';
import { colors, fonts, radius, spacing } from '@/lib/theme';

export const OPEN_MAT_TAGS: { value: OpenMatTag; label: string }[] = [
  { value: 'kimono', label: 'Kimono' },
  { value: 'no_gi', label: 'No-Gi' },
  { value: 'free', label: 'Gratuito' },
  { value: 'visitor_fee', label: 'Taxa de visitante' },
];

const LABEL = Object.fromEntries(OPEN_MAT_TAGS.map((t) => [t.value, t.label])) as Record<OpenMatTag, string>;

/** Gratuito e Taxa de visitante se excluem: marcar um desmarca o outro. */
export function toggleOpenMatTag(current: OpenMatTag[], tag: OpenMatTag): OpenMatTag[] {
  if (current.includes(tag)) return current.filter((t) => t !== tag);
  const rival: OpenMatTag | null = tag === 'free' ? 'visitor_fee' : tag === 'visitor_fee' ? 'free' : null;
  return [...current.filter((t) => t !== rival), tag];
}

/** Seleção rápida do formato e da taxa do open mat (cadastro e Configurações). */
export function OpenMatTagPicker({ value, onChange }: { value: OpenMatTag[]; onChange: (tags: OpenMatTag[]) => void }) {
  return (
    <View style={styles.wrap} accessibilityLabel="Formato e taxa do open mat">
      {OPEN_MAT_TAGS.map((t) => (
        <Chip key={t.value} label={t.label} selected={value.includes(t.value)} onPress={() => onChange(toggleOpenMatTag(value, t.value))} />
      ))}
    </View>
  );
}

/** Tags somente leitura, no perfil e nos cards da academia. */
export function OpenMatTags({ tags }: { tags?: OpenMatTag[] | null }) {
  if (!tags?.length) return null;
  return (
    <View style={styles.wrap} testID="open-mat-tags">
      {tags.map((t) => (
        <View key={t} style={styles.tag}>
          <Text style={styles.tagText}>{LABEL[t] ?? t}</Text>
        </View>
      ))}
    </View>
  );
}

/** Selo discreto ao lado do nome: só aparece quando o CombatePoint verificou a academia. */
export function VerifiedBadge({ verified, compact }: { verified?: boolean | null; compact?: boolean }) {
  if (!verified) return null;
  return (
    <View style={styles.verified} accessibilityRole="image" accessibilityLabel="Academia Verificada" testID="verified-badge">
      <Icon name="check" size={compact ? 14 : 16} color={colors.grapplingTag} />
      {compact ? null : <Text style={styles.verifiedText}>Verificada</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  tagText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.textSecondary },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.grapplingTag },
});
