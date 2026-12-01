import {
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';

import { Text } from '@/components/text';

import { errorMessage } from '@/api/client';
import { useGymEvents, useMyGyms } from '@/api/queries';
import type { EventOut } from '@/api/types';
import { TabScreen } from '@/components/screen';
import { Badge, EmptyState, ErrorState, Loading } from '@/components/ui';
import { formatWhen } from '@/lib/dates';
import { TRAINING_TYPE_LABEL } from '@/lib/format';
import { colors, radius, spacing, TAB_BAR_CLEARANCE } from '@/lib/theme';

const STATUS: Record<EventOut['status'], { label: string; tone: 'neutral' | 'success' | 'accent' | 'warning' }> = {
  draft: { label: 'Rascunho', tone: 'warning' },
  published: { label: 'Publicado', tone: 'success' },
  cancelled: { label: 'Cancelado', tone: 'accent' },
  archived: { label: 'Arquivado', tone: 'neutral' },
};

const WEEKDAY: Record<string, string> = {
  MO: 'seg',
  TU: 'ter',
  WE: 'qua',
  TH: 'qui',
  FR: 'sex',
  SA: 'sáb',
  SU: 'dom',
};

export default function Dashboard() {
  const gyms = useMyGyms();
  const gym = gyms.data?.[0];
  const events = useGymEvents(gym?.id);

  return (
    <TabScreen title={gym?.name ?? 'Painel'}>
      {gyms.isPending || (gym && events.isPending) ? (
        <Loading />
      ) : events.isError ? (
        <ErrorState message={errorMessage(events.error)} onRetry={() => events.refetch()} />
      ) : (
        <FlatList
          data={events.data ?? []}
          keyExtractor={(e) => e.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          refreshControl={
            <RefreshControl refreshing={events.isRefetching} onRefresh={() => void events.refetch()} tintColor={colors.primary} />
          }
          ListHeaderComponent={<Text style={styles.hint}>Criar e editar treinos pelo app chega na próxima fase.</Text>}
          renderItem={({ item }) => <EventRow event={item} />}
          ListEmptyComponent={<EmptyState title="Nenhum treino cadastrado" />}
        />
      )}
    </TabScreen>
  );
}

function EventRow({ event: e }: { event: EventOut }) {
  const status = STATUS[e.status];
  const next = e.upcoming_occurrences?.[0];
  const recurrence = e.recurrence
    ? `Toda ${e.recurrence.by_weekday.map((d) => WEEKDAY[d] ?? d).join(', ')} às ${e.start_time.slice(0, 5).replace(':', 'h')}`
    : 'Treino único';
  return (
    <View style={styles.row}>
      <View style={styles.rowTop}>
        <Text style={styles.title} numberOfLines={1}>
          {e.title}
        </Text>
        <Badge label={status.label} tone={status.tone} />
      </View>
      <Text style={styles.meta}>
        {TRAINING_TYPE_LABEL[e.training_type]} · {e.modalities.map((m) => m.name).join(', ')}
      </Text>
      <Text style={styles.meta}>{recurrence}</Text>
      {next ? <Text style={styles.next}>Próximo: {formatWhen(next.starts_at)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_CLEARANCE, flexGrow: 1 },
  hint: { color: colors.borderStrong, fontSize: 12, marginBottom: spacing.md },
  row: {
    gap: 4,
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.textSecondary, fontSize: 13 },
  next: { color: colors.primary, fontSize: 13, fontWeight: '600' },
});
