import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { colors, fonts } from '@/lib/theme';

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
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.grapplingTag },
});
