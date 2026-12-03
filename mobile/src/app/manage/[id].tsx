import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import {
  type AttendeeAction,
  useAttendeeAction,
  useAttendees,
  useCancelOccurrence,
  useEvent,
  useEventAction,
  useOccurrence,
} from '@/api/queries';
import type { Attendee, OccurrenceDetail } from '@/api/types';
import { StatusTag } from '@/components/tags';
import { Text } from '@/components/text';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, SectionTitle, TextField } from '@/components/ui';
import { formatLongDate, formatTimeRange } from '@/lib/dates';
import { formatExperience } from '@/lib/format';
import { colors, font, fonts, radius, spacing } from '@/lib/theme';

export default function ManageOccurrence() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const occurrence = useOccurrence(id);
  if (occurrence.isPending) return <Loading />;
  if (occurrence.isError) return <ErrorState message={errorMessage(occurrence.error)} onRetry={() => occurrence.refetch()} />;
  return <Manage o={occurrence.data} />;
}

function Manage({ o }: { o: OccurrenceDetail }) {
  const router = useRouter();
  const attendees = useAttendees(o.id);
  const event = useEvent(o.event_id);
  const act = useAttendeeAction();
  const cancelDate = useCancelOccurrence(o.id);
  const cancelSeries = useEventAction(o.event_id);
  const [deciding, setDeciding] = useState<{ a: Attendee; action: 'reject' | 'remove' } | null>(null);
  const [reason, setReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const scheduled = o.status === 'scheduled';
  const list = attendees.data ?? [];
  const pending = list.filter((a) => a.status === 'pending');
  const confirmed = list.filter((a) => a.status === 'confirmed');
  const checkedIn = confirmed.filter((a) => a.checked_in).length;

  const run = (attendanceId: string, action: AttendeeAction, why?: string) =>
    act.mutate(
      { attendanceId, action, reason: why?.trim() || null },
      { onSuccess: () => attendees.refetch(), onError: (e) => Alert.alert(errorMessage(e)) },
    );

  const confirmSeries = () =>
    Alert.alert(
      'Cancelar todas as próximas datas?',
      'O treino sai da agenda e todos os inscritos são avisados.',
      [
        { text: 'Voltar', style: 'cancel' },
        {
          text: 'Cancelar série',
          style: 'destructive',
          onPress: () =>
            cancelSeries.mutate('cancel', { onSuccess: () => router.back(), onError: (e) => Alert.alert(errorMessage(e)) }),
        },
      ],
    );

  return (
    <>
      <Stack.Screen options={{ title: 'Gerenciar treino' }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={{ gap: spacing.xs }}>
          <Text style={font.title}>{o.title}</Text>
          <Text style={styles.when}>
            {formatLongDate(o.starts_at)} · {formatTimeRange(o.starts_at, o.ends_at)}
          </Text>
          {o.status === 'cancelled' ? <StatusTag label={`Cancelado${o.cancel_reason ? `: ${o.cancel_reason}` : ''}`} tone="accent" /> : null}
        </View>

        <View style={styles.stats}>
          <Stat value={o.confirmed_count} label="confirmados" sub={o.capacity ? `de ${o.capacity}` : undefined} />
          <Stat value={pending.length} label="pendentes" highlight={pending.length > 0} />
          <Stat value={checkedIn} label="check-ins" />
        </View>

        {scheduled ? (
          <View style={{ gap: spacing.sm }}>
            <Button title="Mostrar QR de check-in" onPress={() => router.push({ pathname: '/checkin/[id]', params: { id: o.id } })} />
            <View style={styles.row}>
              <Button
                title="Editar treino"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => router.push({ pathname: '/event/[id]', params: { id: o.event_id } })}
              />
              <Button title="Cancelar data" variant="danger" style={{ flex: 1 }} onPress={() => setCancelling(true)} />
            </View>
            {cancelling ? (
              <Card>
                <Text style={font.heading}>Cancelar só esta data</Text>
                <Text style={font.caption}>Os inscritos recebem o aviso com o motivo.</Text>
                <TextField label="Motivo (opcional)" placeholder="Ex.: feriado, manutenção do tatame" value={reason} onChangeText={setReason} maxLength={500} />
                <View style={styles.row}>
                  <Button title="Voltar" variant="secondary" style={{ flex: 1 }} onPress={() => setCancelling(false)} />
                  <Button
                    title="Confirmar"
                    variant="danger"
                    style={{ flex: 1 }}
                    loading={cancelDate.isPending}
                    onPress={() =>
                      cancelDate.mutate(reason.trim() || null, {
                        onSuccess: () => (setCancelling(false), setReason('')),
                        onError: (e) => Alert.alert(errorMessage(e)),
                      })
                    }
                  />
                </View>
              </Card>
            ) : null}
            {event.data?.recurrence && event.data.status === 'published' ? (
              <Button title="Cancelar a série inteira" variant="ghost" loading={cancelSeries.isPending} onPress={confirmSeries} />
            ) : null}
          </View>
        ) : null}

        {deciding ? (
          <Card>
            <Text style={font.heading}>
              {deciding.action === 'reject' ? 'Recusar' : 'Remover'} {deciding.a.full_name}?
            </Text>
            <TextField label="Motivo (opcional)" value={reason} onChangeText={setReason} maxLength={500} placeholder="O atleta vê esse motivo" />
            <View style={styles.row}>
              <Button title="Voltar" variant="secondary" style={{ flex: 1 }} onPress={() => (setDeciding(null), setReason(''))} />
              <Button
                title={deciding.action === 'reject' ? 'Recusar' : 'Remover'}
                variant="danger"
                style={{ flex: 1 }}
                onPress={() => {
                  run(deciding.a.attendance_id, deciding.action, reason);
                  setDeciding(null);
                  setReason('');
                }}
              />
            </View>
          </Card>
        ) : null}

        {attendees.isPending ? (
          <Loading />
        ) : (
          <>
            {pending.length ? (
              <View style={styles.block}>
                <SectionTitle>Pedidos ({pending.length})</SectionTitle>
                {pending.map((a) => (
                  <AttendeeCard key={a.attendance_id} a={a}>
                    <View style={styles.row}>
                      <Button title="Recusar" variant="secondary" style={{ flex: 1 }} onPress={() => setDeciding({ a, action: 'reject' })} />
                      <Button title="Aprovar" style={{ flex: 1 }} onPress={() => run(a.attendance_id, 'approve')} />
                    </View>
                  </AttendeeCard>
                ))}
              </View>
            ) : null}
            <View style={styles.block}>
              <SectionTitle>Confirmados ({confirmed.length})</SectionTitle>
              {confirmed.length === 0 ? (
                <EmptyState title="Ninguém confirmado ainda" />
              ) : (
                confirmed.map((a) => (
                  <AttendeeCard key={a.attendance_id} a={a}>
                    {scheduled ? (
                      <View style={styles.row}>
                        <Button title="Remover" variant="ghost" style={{ flex: 1 }} onPress={() => setDeciding({ a, action: 'remove' })} />
                        {a.checked_in ? (
                          <View style={[styles.checked, { flex: 1 }]}>
                            <Badge label="Check-in feito" tone="success" />
                          </View>
                        ) : (
                          <Button title="Check-in" variant="secondary" style={{ flex: 1 }} onPress={() => run(a.attendance_id, 'check-in')} />
                        )}
                      </View>
                    ) : a.checked_in ? (
                      <Badge label="Check-in feito" tone="success" />
                    ) : null}
                  </AttendeeCard>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
    </>
  );
}

function Stat({ value, label, sub, highlight }: { value: number; label: string; sub?: string; highlight?: boolean }) {
  return (
    <View style={[styles.stat, highlight && { borderColor: colors.warning }]}>
      <Text style={[styles.statValue, highlight && { color: colors.warning }]}>{value}</Text>
      <Text style={font.caption}>
        {label}
        {sub ? ` ${sub}` : ''}
      </Text>
    </View>
  );
}

function AttendeeCard({ a, children }: { a: Attendee; children?: React.ReactNode }) {
  const detail = a.modalities
    .map((m) => [m.modality.name, m.rank?.name ?? formatExperience(m.experience_months)].filter(Boolean).join(' '))
    .join(' · ');
  return (
    <Card>
      <View style={styles.attendeeHead}>
        <View style={styles.avatar}>
          {a.avatar_url ? (
            <Image source={{ uri: a.avatar_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <Text style={styles.avatarText}>{a.full_name.slice(0, 1).toUpperCase()}</Text>
          )}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.name}>{a.full_name}</Text>
          {a.experience_level ? <Text style={styles.level}>{a.experience_level}</Text> : null}
          {detail ? <Text style={font.caption}>{detail}</Text> : null}
          {a.approx_weight_kg ? <Text style={font.caption}>~{a.approx_weight_kg} kg</Text> : null}
        </View>
      </View>
      {a.message ? <Text style={styles.message}>“{a.message}”</Text> : null}
      {a.equipment_ack === false ? <Text style={styles.warn}>Não confirmou os equipamentos obrigatórios.</Text> : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  level: { ...font.caption, color: colors.textPrimary },
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl * 2 },
  when: { ...font.numeric, color: colors.primary, fontSize: 15 },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: {
    flex: 1,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  statValue: { fontFamily: fonts.display, fontSize: 28, color: colors.textPrimary },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  block: { gap: spacing.sm },
  attendeeHead: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  avatarText: { fontFamily: fonts.display, color: colors.textPrimary, fontSize: 16 },
  name: { fontFamily: fonts.bodySemi, color: colors.textPrimary, fontSize: 15 },
  message: { ...font.body, fontStyle: 'italic', color: colors.textSecondary },
  warn: { color: colors.warning, fontSize: 13 },
  checked: { alignItems: 'center' },
});
