import { Image } from 'expo-image';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useAthleteRanking, useGymRanking } from '@/api/queries';
import type { AthleteRankingEntry, GymRankingEntry, RankingPeriod } from '@/api/types';
import { Icon } from '@/components/icon';
import { TabScreen } from '@/components/screen';
import { Text } from '@/components/text';
import { Chip, EmptyState, ErrorState, Loading, Segmented } from '@/components/ui';
import { currentMonthKey, monthLabel, shiftMonth } from '@/lib/dates';
import { formatPlace } from '@/lib/format';
import { colors, fonts, radius, spacing, states, TAB_BAR_CLEARANCE, tints } from '@/lib/theme';

type Kind = 'athletes' | 'gyms';

const SCORING: Record<Kind, string> = {
  athletes: '10 pts por check-in validado + 5 pts por academia diferente visitada.',
  gyms: '20 pts por open mat realizado com check-in + 5 pts por check-in recebido.',
};

type Row = {
  key: string;
  position: number;
  name: string;
  detail: string;
  stat: string;
  points: number;
  image?: string | null;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function athleteRow(e: AthleteRankingEntry): Row {
  return {
    key: e.athlete_id,
    position: e.position,
    name: e.name,
    detail: e.home_gym_name ?? 'Sem academia de origem',
    image: e.avatar_url,
    stat: `${plural(e.trainings, 'treino', 'treinos')} · ${plural(e.distinct_gyms, 'academia', 'academias')}`,
    points: e.points,
  };
}

function gymRow(e: GymRankingEntry): Row {
  return {
    key: e.gym_id,
    position: e.position,
    name: e.name,
    detail: formatPlace(e),
    image: e.logo_url,
    stat: `${plural(e.open_mats_held, 'open mat', 'open mats')} · ${plural(e.checkins_received, 'check-in', 'check-ins')}`,
    points: e.points,
  };
}

export default function Ranking() {
  const [kind, setKind] = useState<Kind>('athletes');
  const [period, setPeriod] = useState<RankingPeriod>('month');
  const [thisMonth] = useState(() => currentMonthKey());
  const [month, setMonth] = useState(thisMonth);
  const athletes = useAthleteRanking(period, kind === 'athletes', month);
  const gyms = useGymRanking(period, kind === 'gyms', month);
  const query = kind === 'athletes' ? athletes : gyms;

  const rows: Row[] = kind === 'athletes' ? (athletes.data?.entries ?? []).map(athleteRow) : (gyms.data?.entries ?? []).map(gymRow);
  const meEntry = kind === 'athletes' ? athletes.data?.me : gyms.data?.me;
  const me: Row | null = meEntry ? (kind === 'athletes' ? athleteRow(meEntry as AthleteRankingEntry) : gymRow(meEntry as GymRankingEntry)) : null;

  return (
    <TabScreen title="Ranking">
      <View style={styles.controls}>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'athletes', label: 'Atletas', icon: 'fight' },
            { value: 'gyms', label: 'Academias', icon: 'gym' },
          ]}
        />
        <View style={styles.chips}>
          <Chip label="Mensal" selected={period === 'month'} onPress={() => setPeriod('month')} />
          <Chip label="Geral" selected={period === 'all'} onPress={() => setPeriod('all')} />
        </View>
        {period === 'month' ? <MonthStepper month={month} canNext={month < thisMonth} onChange={(delta) => setMonth((m) => shiftMonth(m, delta))} /> : null}
      </View>

      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.primary} />}
          ListHeaderComponent={me ? <MyPosition row={me} /> : undefined}
          renderItem={({ item, index }) => <RankRow row={item} first={index === 0} last={index === rows.length - 1} isMe={item.key === me?.key} />}
          ListEmptyComponent={
            <EmptyState
              title="Ninguém pontuou ainda"
              message={
                period === 'month'
                  ? month === thisMonth
                    ? 'O mês começou agora: faça check-in num treino e apareça aqui.'
                    : `Ninguém fez check-in em ${monthLabel(month)}.`
                  : undefined
              }
            />
          }
          ListFooterComponent={
            <View style={styles.rules}>
              <Icon name="trophy" size={16} color={colors.textSecondary} />
              <Text style={styles.rulesText}>{SCORING[kind]}</Text>
            </View>
          }
        />
      )}
    </TabScreen>
  );
}

/** "< Novembro / 2026 >": volta aos meses anteriores; não passa do mês atual. */
function MonthStepper({ month, canNext, onChange }: { month: string; canNext: boolean; onChange: (delta: number) => void }) {
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Mês anterior"
        onPress={() => onChange(-1)}
        style={({ pressed }) => [styles.stepBtn, pressed && { backgroundColor: states.surfacePressed }]}>
        <Icon name="chevronLeft" size={18} />
      </Pressable>
      <Text style={styles.stepLabel} accessibilityRole="header" accessibilityLiveRegion="polite" numberOfLines={1}>
        {monthLabel(month)}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Próximo mês"
        accessibilityState={{ disabled: !canNext }}
        disabled={!canNext}
        onPress={() => onChange(1)}
        style={({ pressed }) => [styles.stepBtn, !canNext && { opacity: 0.35 }, pressed && { backgroundColor: states.surfacePressed }]}>
        <Icon name="chevron" size={18} />
      </Pressable>
    </View>
  );
}

/** Foto do atleta (ou logo da academia); sem foto, a inicial. */
function Thumb({ uri, name }: { uri?: string | null; name: string }) {
  return (
    <View style={styles.thumb}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
      ) : (
        <Text style={styles.thumbText}>{name.trim().charAt(0).toUpperCase()}</Text>
      )}
    </View>
  );
}

function MyPosition({ row }: { row: Row }) {
  return (
    <View style={styles.me} accessibilityLabel={`Sua posição: ${row.position}º, ${row.points} pontos`}>
      <Text style={styles.meLabel}>Sua posição</Text>
      <View style={styles.meRow}>
        <Text style={styles.mePos}>{row.position}º</Text>
        <Thumb uri={row.image} name={row.name} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>
            {row.name}
          </Text>
          <Text style={styles.stat}>{row.stat}</Text>
        </View>
        <Points value={row.points} />
      </View>
    </View>
  );
}

function Points({ value }: { value: number }) {
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <Text style={styles.points}>{value}</Text>
      <Text style={styles.pointsLabel}>pts</Text>
    </View>
  );
}

function RankRow({ row, first, last, isMe }: { row: Row; first: boolean; last: boolean; isMe: boolean }) {
  const podium = row.position <= 3;
  return (
    <View testID={`rank-${row.key}`} style={[styles.row, first && styles.rowFirst, last && styles.rowLast, isMe && { backgroundColor: tints.primary }]}>
      <View style={[styles.pos, podium && styles.posPodium]}>
        <Text style={[styles.posText, podium && { color: colors.onPrimary }]}>{row.position}</Text>
      </View>
      <Thumb uri={row.image} name={row.name} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.name} numberOfLines={1}>
          {row.name}
        </Text>
        <Text style={styles.detail} numberOfLines={1}>
          {row.detail}
        </Text>
        <Text style={styles.stat}>{row.stat}</Text>
      </View>
      <Points value={row.points} />
    </View>
  );
}

const styles = StyleSheet.create({
  controls: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  chips: { flexDirection: 'row', gap: spacing.sm },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    padding: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.displaySemi,
    fontSize: 16,
    color: colors.textPrimary,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: TAB_BAR_CLEARANCE,
    flexGrow: 1,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.border,
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  rowLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  pos: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  thumbText: {
    fontFamily: fonts.display,
    fontSize: 16,
    color: colors.textSecondary,
  },
  posPodium: { backgroundColor: colors.primary, borderColor: colors.primary },
  posText: {
    fontFamily: fonts.display,
    fontSize: 15,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  name: {
    fontFamily: fonts.displaySemi,
    fontSize: 16,
    color: colors.textPrimary,
  },
  detail: { fontFamily: fonts.body, fontSize: 13, color: colors.textSecondary },
  stat: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.textSecondary,
  },
  points: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  pointsLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  me: {
    gap: spacing.sm,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: tints.primary,
  },
  meLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.primary,
  },
  meRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  mePos: {
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  rules: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rulesText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.textSecondary,
  },
});
