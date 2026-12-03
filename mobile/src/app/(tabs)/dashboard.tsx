import { Link, useRouter } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useGymAgenda, useGymEvents, useMyGyms } from '@/api/queries';
import type { EventOut, GymAgendaItem } from '@/api/types';
import { Icon } from '@/components/icon';
import { TabScreen } from '@/components/screen';
import { StatusTag, TodayTag } from '@/components/tags';
import { Text } from '@/components/text';
import { Badge, Button, EmptyState, ErrorState, Loading, SectionTitle } from '@/components/ui';
import { formatDayLabel, formatTime, formatWhen } from '@/lib/dates';
import { WEEKDAYS } from '@/lib/event-form';
import { TRAINING_TYPE_LABEL } from '@/lib/format';
import { colors, font, fonts, radius, spacing, states, TAB_BAR_CLEARANCE } from '@/lib/theme';

const STATUS: Record<EventOut['status'], { label: string; tone: 'neutral' | 'success' | 'accent' | 'warning' }> = {
  draft: { label: 'Rascunho', tone: 'warning' },
  published: { label: 'Publicado', tone: 'success' },
  cancelled: { label: 'Cancelado', tone: 'accent' },
  archived: { label: 'Arquivado', tone: 'neutral' },
};

export default function Dashboard() {
  const router = useRouter();
  const gyms = useMyGyms();
  const gym = gyms.data?.[0];
  const agenda = useGymAgenda();
  const events = useGymEvents(gym?.id);
  const pendingTotal = (agenda.data ?? []).reduce((n, o) => n + o.pending_count, 0);
  const refreshing = agenda.isRefetching || events.isRefetching;

  return (
    <TabScreen title={gym?.name ?? 'Painel'}>
      {gyms.isPending || agenda.isPending ? (
        <Loading />
      ) : agenda.isError ? (
        <ErrorState message={errorMessage(agenda.error)} onRetry={() => agenda.refetch()} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.container}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void Promise.all([agenda.refetch(), events.refetch()])}
              tintColor={colors.primary}
            />
          }>
          <Button title="+ Criar treino" onPress={() => router.push('/event/new')} />
          {pendingTotal ? (
            <View style={styles.alert}>
              <Icon name="group" color={colors.warning} />
              <Text style={styles.alertText}>
                {pendingTotal} {pendingTotal === 1 ? 'pedido aguardando' : 'pedidos aguardando'} sua aprovação
              </Text>
            </View>
          ) : null}

          <SectionTitle>Próximas datas</SectionTitle>
          {agenda.data.length ? (
            agenda.data.map((o) => <AgendaRow key={o.id} o={o} />)
          ) : (
            <EmptyState title="Nenhuma data marcada" message="Crie um treino e publique para ele aparecer aqui e no mapa." />
          )}

          <SectionTitle>Seus treinos</SectionTitle>
          {events.data?.length ? (
            events.data.map((e) => <EventRow key={e.id} event={e} />)
          ) : events.isPending ? (
            <Loading />
          ) : (
            <Text style={font.caption}>Nenhum treino criado ainda.</Text>
          )}
        </ScrollView>
      )}
    </TabScreen>
  );
}

function AgendaRow({ o }: { o: GymAgendaItem }) {
  const cancelled = o.status === 'cancelled';
  const today = formatDayLabel(o.starts_at) === 'Hoje' && !cancelled;
  return (
    <Link href={{ pathname: '/manage/[id]', params: { id: o.id } }} asChild>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.row, today && { borderColor: colors.primary }, pressed && { backgroundColor: states.surfacePressed }]}>
        <View style={styles.rowWhen}>
          <Text style={[styles.rowDay, today && { color: colors.primary }]}>{formatDayLabel(o.starts_at)}</Text>
          <Text style={styles.rowTime}>{formatTime(o.starts_at)}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.title} numberOfLines={1}>
            {o.title}
          </Text>
          <View style={styles.tags}>
            {today ? <TodayTag /> : null}
            {cancelled ? <StatusTag label="Cancelado" tone="accent" /> : null}
            <Text style={styles.count}>
              {o.confirmed_count}
              {o.capacity ? `/${o.capacity}` : ''} confirmados
            </Text>
            {o.pending_count ? <Badge label={`${o.pending_count} pendente${o.pending_count > 1 ? 's' : ''}`} tone="warning" /> : null}
          </View>
        </View>
        <Icon name="chevron" color={colors.borderStrong} />
      </Pressable>
    </Link>
  );
}

function EventRow({ event: e }: { event: EventOut }) {
  const status = STATUS[e.status];
  const next = e.upcoming_occurrences?.[0];
  const days = e.recurrence
    ? WEEKDAYS.filter((w) => e.recurrence!.by_weekday.includes(w.value)).map((w) => w.label.toLowerCase())
    : [];
  const when = e.recurrence ? `Toda ${days.join(', ')} às ${e.start_time.slice(0, 5).replace(':', 'h')}` : 'Treino único';
  return (
    <Link href={{ pathname: '/event/[id]', params: { id: e.id } }} asChild>
      <Pressable accessibilityRole="button" style={({ pressed }) => [styles.event, pressed && { backgroundColor: states.surfacePressed }]}>
        <View style={styles.eventTop}>
          <Text style={[styles.title, { flex: 1 }]} numberOfLines={1}>
            {e.title}
          </Text>
          <Badge label={status.label} tone={status.tone} />
        </View>
        <Text style={font.caption}>
          {TRAINING_TYPE_LABEL[e.training_type]} · {e.modalities.map((m) => m.name).join(', ')}
        </Text>
        <Text style={font.caption}>{when}</Text>
        {next ? <Text style={styles.next}>Próximo: {formatWhen(next.starts_at)}</Text> : null}
        {e.status === 'draft' ? <Text style={styles.next}>Toque para revisar e publicar</Text> : null}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_CLEARANCE, gap: spacing.md },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.warning,
  },
  alertText: { fontFamily: fonts.bodySemi, color: colors.warning, flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowWhen: { width: 60, alignItems: 'center' },
  rowDay: { ...font.label, fontSize: 11, color: colors.primary, textAlign: 'center' },
  rowTime: { fontFamily: fonts.display, fontSize: 20, color: colors.textPrimary },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.textPrimary },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  count: { ...font.numeric, fontSize: 13, color: colors.textSecondary },
  event: {
    gap: 4,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  eventTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  next: { fontFamily: fonts.bodySemi, color: colors.primary, fontSize: 13 },
});
