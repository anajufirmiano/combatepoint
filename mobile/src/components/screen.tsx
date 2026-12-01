import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { InboxButton } from '@/components/inbox-button';
import { Text } from '@/components/text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, font, spacing } from '@/lib/theme';

/** Tela de aba: cada uma desenha o seu cabeçalho; à direita vai o sino de avisos, a menos que a tela passe outro. */
export function TabScreen({
  title,
  right,
  children,
}: {
  title: string;
  right?: ReactNode | null;
  children: ReactNode;
}) {
  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}>
        <Text style={font.title} accessibilityRole="header">
          {title}
        </Text>
        {right === undefined ? <InboxButton /> : right}
      </View>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
});
