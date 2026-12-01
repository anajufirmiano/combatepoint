import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FamilyTag } from '@/components/tags';
import { Logo } from '@/components/logo';
import { Text } from '@/components/text';
import { Button } from '@/components/ui';
import { colors, fonts, spacing } from '@/lib/theme';

export default function Welcome() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.hero}>
        <View style={styles.stripe} />
        <Logo size={44} />
        <Text style={styles.tagline}>
          Open mats, sparrings e randoris perto de você. Encontre onde rolar hoje.
        </Text>
        <View style={styles.tags}>
          <FamilyTag family="grappling" />
          <FamilyTag family="striking" />
        </View>
      </View>
      <View style={{ gap: spacing.md }}>
        <Button title="Criar conta" onPress={() => router.push('/register')} />
        <Button title="Já tenho conta" variant="secondary" onPress={() => router.push('/login')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.xl,
    justifyContent: 'space-between',
  },
  hero: { flex: 1, justifyContent: 'center', gap: spacing.lg },
  stripe: { width: 48, height: 6, backgroundColor: colors.primary },
  tagline: { fontFamily: fonts.bodyMedium, color: colors.textSecondary, fontSize: 18, lineHeight: 26 },
  tags: { flexDirection: 'row', gap: spacing.sm },
});
