import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { colors, fonts, radius, spacing, tints } from '@/lib/theme';

/** Divide o texto em itens: uma regra por linha (ignora marcadores "-", "•", "1."). */
export function splitRules(text: string): string[] {
  return text
    .split(/\n+/)
    .map((l) => l.replace(/^\s*([-•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
}

/** Card de Regras da Casa: borda âmbar, escudo e lista legível. */
export function HouseRules({ text }: { text: string }) {
  const rules = splitRules(text);
  return (
    <View style={styles.card} accessibilityRole="summary" testID="house-rules">
      <View style={styles.header}>
        <View style={styles.badge}>
          <Icon name="shield" size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} accessibilityRole="header">
            Regras da casa
          </Text>
          <Text style={styles.subtitle}>Leia antes de ir: valem para todos no tatame.</Text>
        </View>
      </View>
      <View style={styles.list}>
        {rules.map((r, i) => (
          <View key={i} style={styles.item}>
            <View style={styles.bullet} />
            <Text style={styles.rule}>{r}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    borderLeftWidth: 4,
    backgroundColor: colors.surface,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  badge: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tints.primary,
  },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.textPrimary },
  subtitle: { fontFamily: fonts.body, fontSize: 12, color: colors.textSecondary },
  list: { gap: spacing.sm },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  bullet: { width: 6, height: 6, marginTop: 8, borderRadius: 1, backgroundColor: colors.primary },
  rule: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textPrimary },
});
