import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Button } from '@/components/ui';
import { colors, spacing } from '@/lib/theme';

export default function Welcome() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.hero}>
        <Icon name="fight" size={56} color={colors.accent} />
        <Text style={styles.brand}>CombatSpot</Text>
        <Text style={styles.tagline}>
          Open mats, sparrings e randoris perto de você. Encontre onde rolar hoje.
        </Text>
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
  brand: { color: colors.text, fontSize: 40, fontWeight: '900', letterSpacing: -1 },
  tagline: { color: colors.textMuted, fontSize: 18, lineHeight: 26 },
});
