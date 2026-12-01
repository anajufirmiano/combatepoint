import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Text } from '@/components/text';

import { errorMessage } from '@/api/client';
import { useAttend, useOccurrence } from '@/api/queries';
import { Icon } from '@/components/icon';
import { Button, ErrorState, Loading, SectionTitle, TextField } from '@/components/ui';
import { formatWhen } from '@/lib/dates';
import { colors, font, radius, spacing } from '@/lib/theme';

export default function AttendModal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const occurrence = useOccurrence(id);
  const attend = useAttend(id);
  const [checked, setChecked] = useState<number[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (occurrence.isPending) return <Loading />;
  if (occurrence.isError) return <ErrorState message={errorMessage(occurrence.error)} />;

  const o = occurrence.data;
  const required = o.equipment.filter((e) => e.is_required);
  const allRequired = required.every((e) => checked.includes(e.item.id));
  const needsApproval = o.access_mode === 'approval_required';

  const submit = () => {
    setError(null);
    attend.mutate(
      { equipment_ack: allRequired, message: message.trim() || null },
      { onSuccess: () => router.back(), onError: (e) => setError(errorMessage(e)) },
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={{ gap: spacing.xs }}>
        <Text style={font.heading}>{o.title}</Text>
        <Text style={font.caption}>
          {o.gym.name} · {formatWhen(o.starts_at)}
        </Text>
      </View>

      {o.equipment.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionTitle>Confira o que levar</SectionTitle>
          {o.equipment.map((e) => {
            const on = checked.includes(e.item.id);
            return (
              <Pressable
                key={e.item.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() =>
                  setChecked(on ? checked.filter((x) => x !== e.item.id) : [...checked, e.item.id])
                }
                style={[styles.item, on && { borderColor: colors.primary }]}>
                <Icon name="check" color={on ? colors.primary : colors.borderStrong} />
                <Text style={[font.body, { flex: 1 }]}>{e.item.name}</Text>
                {e.is_required ? <Text style={styles.required}>obrigatório</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {needsApproval ? (
        <TextField
          label="Mensagem para a academia (opcional)"
          placeholder="Ex.: faixa azul, treino há 3 anos na academia X"
          value={message}
          onChangeText={setMessage}
          maxLength={500}
          multiline
        />
      ) : null}

      {error ? <Text style={{ color: colors.accent }}>{error}</Text> : null}
      <Button
        title={needsApproval ? 'Enviar solicitação' : 'Confirmar presença'}
        disabled={!allRequired}
        loading={attend.isPending}
        onPress={submit}
      />
      {!allRequired ? (
        <Text style={font.caption}>Marque os itens obrigatórios para confirmar.</Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  required: { color: colors.primary, fontSize: 12, fontWeight: '600' },
});
