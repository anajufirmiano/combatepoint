import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { api, errorMessage, unwrap } from '@/api/client';
import { type HomeGymValue, HomeGymPicker } from '@/components/gym-picker';
import { Text } from '@/components/text';
import { Button, Card } from '@/components/ui';
import { colors, font, spacing } from '@/lib/theme';
import { useSession } from '@/stores/session';

/** Atleta escolhe a academia de origem (aparece no ranking). */
export default function HomeGym() {
  const user = useSession((s) => s.user);
  const setUser = useSession((s) => s.setUser);
  const [value, setValue] = useState<HomeGymValue | undefined>(
    user?.home_gym_name ? { id: user.home_gym_id ?? null, name: user.home_gym_name } : undefined,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const me = await unwrap(
        api.PUT('/api/v1/me/home-gym', {
          body: {
            home_gym_id: value?.id ?? null,
            home_gym_name: value && !value.id ? value.name.trim() || null : null,
          },
        }),
      );
      setUser(me);
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Card>
        <Text style={font.caption}>
          Ela aparece ao lado do seu nome no ranking. Escolha uma academia cadastrada ou só digite o nome.
        </Text>
        <HomeGymPicker value={value} onChange={setValue} label="Academia que frequenta" />
      </Card>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title="Salvar" onPress={save} loading={saving} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  error: { color: colors.accent },
});
