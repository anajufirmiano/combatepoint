import { Image } from 'expo-image';
import { Link, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Text } from '@/components/text';

import { errorMessage } from '@/api/client';
import {
  useAttend,
  useAttendees,
  useCancelAttendance,
  useMyAttendances,
  useMyGyms,
  useOccurrence,
  useBlockUser,
  useReport,
} from '@/api/queries';
import type { Attendee, OccurrenceDetail } from '@/api/types';
import { Icon } from '@/components/icon';
import { PhotoGallery } from '@/components/photo-gallery';
import { VisitorFeeCard } from '@/components/gym/visitor-fee';
import { AccessTags, ModalityTag, StatusTag, TodayTag } from '@/components/tags';
import { Badge, Button, Card, ErrorState, Loading, SectionTitle } from '@/components/ui';
import { formatDayLabel, formatLongDate, formatTimeRange } from '@/lib/dates';
import { checkinWindowOpen } from '@/lib/checkin';
import { openDirections } from '@/lib/directions';
import {
  ATTENDANCE_LABEL,
  LEVEL_LABEL,
  TRAINING_TYPE_LABEL,
  formatDistance,
} from '@/lib/format';
import { SEX_LABEL, formatModalities } from '@/lib/grading';
import { colors, font, radius, spacing } from '@/lib/theme';
import { useCurrentLocation } from '@/hooks/use-location';
import { useSession } from '@/stores/session';

export default function OccurrenceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { location, granted } = useCurrentLocation();
  const occurrence = useOccurrence(id, granted ? location : undefined);

  if (occurrence.isPending) return <Loading />;
  if (occurrence.isError)
    return <ErrorState message={errorMessage(occurrence.error)} onRetry={() => occurrence.refetch()} />;

  return <Detail o={occurrence.data} />;
}

function Detail({ o }: { o: OccurrenceDetail }) {
  const distance = formatDistance(o.distance_m);
  const spots = o.capacity != null ? Math.max(o.capacity - o.confirmed_count, 0) : null;
  const required = o.equipment.filter((e) => e.is_required);
  const optional = o.equipment.filter((e) => !e.is_required);

  return (
    <>
      <Stack.Screen options={{ title: TRAINING_TYPE_LABEL[o.training_type] }} />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={{ gap: spacing.sm }}>
          <Text style={font.title}>{o.title}</Text>
          <View style={styles.badges}>
            {o.status === 'cancelled' ? <StatusTag label="Cancelado" tone="accent" /> : null}
            {o.status !== 'cancelled' && formatDayLabel(o.starts_at) === 'Hoje' ? <TodayTag /> : null}
            {o.modalities.map((m) => (
              <ModalityTag key={m.id} modality={m} />
            ))}
          </View>
          <View style={styles.badges}>
            <StatusTag label={LEVEL_LABEL[o.level]} tone="neutral" />
            <AccessTags o={o} />
          </View>
          {o.status === 'cancelled' && o.cancel_reason ? (
            <Text style={styles.cancelled}>Motivo: {o.cancel_reason}</Text>
          ) : null}
        </View>

        <Card>
          <Row icon="clock" text={`${formatLongDate(o.starts_at)} · ${formatTimeRange(o.starts_at, o.ends_at)}`} />
          <Link href={{ pathname: '/gym/[id]', params: { id: o.gym.id } }} asChild>
            <Pressable accessibilityRole="button">
              <Row icon="shield" text={o.gym.name} chevron />
            </Pressable>
          </Link>
          <Row icon="pin" text={`${o.address}${distance ? ` · ${distance}` : ''}`} />
          <Row
            icon="group"
            text={
              `${o.confirmed_count} confirmado${o.confirmed_count === 1 ? '' : 's'}` +
              (spots != null ? ` · ${spots === 0 ? 'lotado' : `${spots} vaga${spots === 1 ? '' : 's'}`}` : '')
            }
          />
          <Button title="Abrir rota" variant="secondary" onPress={() => openDirections(o.location)} />
        </Card>

        <VisitorFeeCard fee={o.visitor_fee} />

        <OwnerBox o={o} />
        <AttendanceBox o={o} />

        {o.description ? (
          <View style={styles.block}>
            <SectionTitle>Sobre o treino</SectionTitle>
            <Text style={font.body}>{o.description}</Text>
          </View>
        ) : null}

        {o.equipment.length ? (
          <View style={styles.block}>
            <SectionTitle>O que levar</SectionTitle>
            {required.map((e) => (
              <Row key={e.item.id} icon="check" iconColor={colors.primary} text={`${e.item.name} (obrigatório)`} />
            ))}
            {optional.map((e) => (
              <Row key={e.item.id} icon="check" iconColor={colors.borderStrong} text={e.item.name} />
            ))}
          </View>
        ) : null}

        {o.safety_notes || o.house_rules ? (
          <View style={styles.block}>
            <SectionTitle>Regras e segurança</SectionTitle>
            {o.safety_notes ? <Text style={font.body}>{o.safety_notes}</Text> : null}
            {o.house_rules ? <Text style={font.body}>{o.house_rules}</Text> : null}
          </View>
        ) : null}

        <Attendees occurrenceId={o.id} />
        <OccurrencePhotos o={o} />
      </ScrollView>
    </>
  );
}

/** Para a academia dona do treino: atalho para a gestão. */
function OwnerBox({ o }: { o: OccurrenceDetail }) {
  const router = useRouter();
  const isGym = useSession((s) => s.user?.role === 'gym');
  const gyms = useMyGyms(isGym);
  if (!gyms.data?.some((g) => g.id === o.gym.id)) return null;
  return (
    <Button title="Gerenciar treino" onPress={() => router.push({ pathname: '/manage/[id]', params: { id: o.id } })} />
  );
}

/** Mural do treino: a academia anfitriã e atletas com check-in postam até 3 fotos cada. */
const MURAL_PHOTOS_PER_PERSON = 3;

function OccurrencePhotos({ o }: { o: OccurrenceDetail }) {
  const user = useSession((s) => s.user);
  const isGym = user?.role === 'gym';
  const gyms = useMyGyms(isGym);
  const mine = useMyAttendances('past', !isGym);
  const upcoming = useMyAttendances('upcoming', !isGym);
  const isOwner = !!gyms.data?.some((g) => g.id === o.gym.id);
  const checkedIn = [...(mine.data ?? []), ...(upcoming.data ?? [])].some(
    (a) => a.occurrence_id === o.id && !!a.checked_in_at,
  );
  return (
    <PhotoGallery
      target={{ occurrenceId: o.id }}
      ownerUserId={isOwner ? (user?.id ?? '') : ''}
      canAdd={isOwner || checkedIn}
      maxPerUser={MURAL_PHOTOS_PER_PERSON}
      title="Mural do Treino"
      emptyText={
        isOwner || checkedIn
          ? 'O mural está vazio. Que tal postar a primeira foto?'
          : 'Quem fizer check-in neste treino pode postar até 3 fotos no mural.'
      }
    />
  );
}

function AttendanceBox({ o }: { o: OccurrenceDetail }) {
  const router = useRouter();
  const isAthlete = useSession((s) => s.user?.role === 'athlete');
  const mine = useMyAttendances('upcoming', isAthlete);
  const attend = useAttend(o.id);
  const cancel = useCancelAttendance(o.id);
  const [openedAt] = useState(() => Date.now());

  if (!isAthlete) return null;

  const my = mine.data?.find((a) => a.occurrence_id === o.id);
  const active = my && (my.status === 'pending' || my.status === 'confirmed');
  const started = new Date(o.starts_at).getTime() <= openedAt;
  const full = o.capacity != null && o.confirmed_count >= o.capacity;
  const needsApproval = o.access_mode === 'approval_required';

  const confirmCancel = () =>
    Alert.alert('Cancelar presença?', 'A academia é avisada e sua vaga é liberada.', [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Cancelar presença',
        style: 'destructive',
        onPress: () => cancel.mutate(undefined, { onError: (e) => Alert.alert(errorMessage(e)) }),
      },
    ]);

  const join = () => {
    // Com equipamento ou aprovação, passa pela tela de confirmação; senão confirma direto.
    if (o.equipment.length || needsApproval) {
      router.push({ pathname: '/attend/[id]', params: { id: o.id } });
    } else {
      attend.mutate({ equipment_ack: true }, { onError: (e) => Alert.alert(errorMessage(e)) });
    }
  };

  return (
    <Card>
      {my ? (
        <View style={styles.statusRow}>
          <Badge
            label={ATTENDANCE_LABEL[my.status]}
            tone={my.status === 'confirmed' ? 'success' : my.status === 'pending' ? 'warning' : 'neutral'}
          />
          {my.checked_in_at ? <Badge label="Check-in feito" tone="success" /> : null}
        </View>
      ) : null}
      {my?.status === 'rejected' && my.rejection_reason ? (
        <Text style={font.caption}>Motivo: {my.rejection_reason}</Text>
      ) : null}

      {my?.status === 'confirmed' && !my.checked_in_at && o.status === 'scheduled' && checkinWindowOpen(o.starts_at, o.ends_at, openedAt) ? (
        <Button title="Fazer check-in" onPress={() => router.push({ pathname: '/scan/[id]', params: { id: o.id } })} />
      ) : null}

      {o.status !== 'scheduled' ? (
        <Text style={font.caption}>Este treino não está recebendo presenças.</Text>
      ) : active ? (
        !started && !my.checked_in_at ? (
          <Button title="Cancelar presença" variant="danger" loading={cancel.isPending} onPress={confirmCancel} />
        ) : null
      ) : my?.status === 'rejected' || my?.status === 'removed_by_gym' ? null : started ? (
        <Text style={font.caption}>O treino já começou.</Text>
      ) : full ? (
        <Text style={font.caption}>Treino lotado.</Text>
      ) : (
        <>
          {needsApproval ? (
            <Text style={font.caption}>A academia aprova cada participante antes do treino.</Text>
          ) : null}
          <Button
            title={needsApproval ? 'Solicitar participação' : 'Eu vou'}
            loading={attend.isPending || mine.isPending}
            onPress={join}
          />
        </>
      )}
    </Card>
  );
}

function Attendees({ occurrenceId }: { occurrenceId: string }) {
  const attendees = useAttendees(occurrenceId);
  const list = attendees.data ?? [];
  return (
    <View style={styles.block}>
      <SectionTitle>Quem vai</SectionTitle>
      {attendees.isPending ? (
        <Loading />
      ) : list.length === 0 ? (
        <Text style={font.caption}>Ninguém confirmou ainda. Seja o primeiro.</Text>
      ) : (
        list.map((a) => <AttendeeRow key={a.attendance_id} a={a} />)
      )}
    </View>
  );
}

function AttendeeRow({ a }: { a: Attendee }) {
  const me = useSession((s) => s.user?.id);
  const block = useBlockUser();
  const report = useReport();
  const detail = formatModalities(a.modalities);
  const who = [a.sex ? SEX_LABEL[a.sex] : null, a.age != null ? `${a.age} anos` : null].filter(Boolean).join(' · ');
  const options = () =>
    Alert.alert(a.full_name, undefined, [
      {
        text: 'Denunciar',
        onPress: () =>
          report.mutate(
            { target_type: 'user', target_id: a.athlete_id, reason: 'Comportamento impróprio (denúncia pelo app)' },
            { onSuccess: () => Alert.alert('Denúncia enviada', 'Obrigado. Vamos analisar.'), onError: (e) => Alert.alert(errorMessage(e)) },
          ),
      },
      {
        text: 'Bloquear',
        style: 'destructive',
        onPress: () =>
          block.mutate({ userId: a.athlete_id, block: true }, { onError: (e) => Alert.alert(errorMessage(e)) }),
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  return (
    <View style={styles.attendee}>
      <View style={styles.avatar}>
        {a.avatar_url ? (
          <Image source={{ uri: a.avatar_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <Text style={styles.avatarText}>{a.full_name.slice(0, 1).toUpperCase()}</Text>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.attendeeName}>{a.full_name}</Text>
        {who ? <Text style={font.caption}>{who}</Text> : null}
        {detail ? <Text style={font.caption}>{detail}</Text> : null}
      </View>
      {a.status === 'pending' ? <Badge label="Pendente" tone="warning" /> : null}
      {a.athlete_id !== me ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Opções para ${a.full_name}`} hitSlop={10} onPress={options}>
          <Icon name="more" size={20} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

function Row({
  icon,
  text,
  chevron,
  iconColor = colors.textSecondary,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  text: string;
  chevron?: boolean;
  iconColor?: string;
}) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={18} color={iconColor} />
      <Text style={[font.body, { flex: 1 }]}>{text}</Text>
      {chevron ? <Icon name="chevron" size={16} color={colors.borderStrong} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl * 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  cancelled: { color: colors.accent },
  block: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 2 },
  statusRow: { flexDirection: 'row', gap: spacing.sm },
  attendee: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  avatarText: { color: colors.textPrimary, fontWeight: '700' },
  attendeeName: { color: colors.textPrimary, fontWeight: '600' },
});
