import { Link, useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useAreaAction, useModalities, useNotificationAreas } from '@/api/queries';
import type { NotificationArea } from '@/api/types';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Button, EmptyState, ErrorState, Loading } from '@/components/ui';
import { TRAINING_TYPE_LABEL } from '@/lib/format';
import { pushAvailable } from '@/lib/push';
import { colors, font, fonts, radius, spacing } from '@/lib/theme';

export default function Areas() {
  const router = useRouter();
  const areas = useNotificationAreas();

  if (areas.isPending) return <Loading />;
  if (areas.isError) return <ErrorState message={errorMessage(areas.error)} onRetry={() => areas.refetch()} />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={font.caption}>
        Quando uma academia publicar um treino dentro de uma dessas áreas, você recebe um aviso.
        {pushAvailable ? '' : ' Por enquanto eles chegam só na caixa de avisos do app (push precisa do app instalado).'}
      </Text>
      {areas.data.length ? (
        areas.data.map((a) => <AreaRow key={a.id} area={a} />)
      ) : (
        <EmptyState title="Nenhuma área ainda" message="Marque um ponto no mapa, como sua casa ou o trabalho, e escolha o raio." />
      )}
      <Button
        title="+ Nova área"
        onPress={() => router.push({ pathname: '/settings/area/[id]', params: { id: 'new' } })}
      />
    </ScrollView>
  );
}

function AreaRow({ area }: { area: NotificationArea }) {
  const modalities = useModalities();
  const action = useAreaAction();
  const names = area.modality_ids
    .map((id) => modalities.data?.find((m) => m.id === id)?.name)
    .filter(Boolean)
    .join(', ');
  const types = area.training_types.map((t) => TRAINING_TYPE_LABEL[t]).join(', ');
  const remove = () =>
    Alert.alert('Apagar esta área?', undefined, [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => action.mutate({ id: area.id }, { onError: (e) => Alert.alert(errorMessage(e)) }),
      },
    ]);

  return (
    <View style={styles.row}>
      <Link href={{ pathname: '/settings/area/[id]', params: { id: area.id } }} asChild>
        <Pressable accessibilityRole="button" style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>{area.label || 'Área sem nome'}</Text>
          <Text style={styles.radius}>Raio de {area.radius_km} km</Text>
          <Text style={font.caption}>{names || 'Todas as modalidades'}</Text>
          <Text style={font.caption}>{types || 'Todos os tipos de treino'}</Text>
        </Pressable>
      </Link>
      <View style={styles.actions}>
        <Switch
          accessibilityLabel="Área ativa"
          value={area.is_active}
          onValueChange={(active) => action.mutate({ id: area.id, active }, { onError: (e) => Alert.alert(errorMessage(e)) })}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor={colors.textPrimary}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Apagar área" hitSlop={10} onPress={remove}>
          <Icon name="trash" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.textPrimary },
  radius: { ...font.numeric, fontSize: 13, color: colors.primary },
  actions: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
});
