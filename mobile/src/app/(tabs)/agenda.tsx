import { Link } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  View,
} from 'react-native';

import { Text } from '@/components/text';

import { errorMessage } from '@/api/client';
import { type SearchQuery, useMyGyms, useOccurrenceSearch } from '@/api/queries';
import { Icon } from '@/components/icon';
import { OccurrenceCard } from '@/components/occurrence-card';
import { TabScreen } from '@/components/screen';
import { MyTrainings } from '@/components/my-trainings';
import { Chip, EmptyState, ErrorState, Loading, Segmented } from '@/components/ui';
import { groupByAgendaSection } from '@/lib/dates';
import { AGENDA_RANGE_LABEL as RANGE_LABEL, type AgendaRange as Range, DEVICE_TZ, agendaRange } from '@/lib/map';
import { colors, spacing, TAB_BAR_CLEARANCE } from '@/lib/theme';
import { useCurrentLocation } from '@/hooks/use-location';
import { activeFilterCount, filtersToQuery, useFilters } from '@/stores/filters';
import { useSession } from '@/stores/session';

type View_ = 'open' | 'mine';

/**
 * Atleta: "Treinos abertos" (busca ao redor) e "Meus treinos" na mesma aba,
 * para a barra inferior ficar com 5 abas. Academia: agenda própria.
 */
export default function AgendaScreen() {
  const isGym = useSession((s) => s.user?.role === 'gym');
  const [view, setView] = useState<View_>('open');
  if (isGym) return <OpenTrainings isGym />;
  return (
    <TabScreen title="Agenda" right={view === 'open' ? <FilterButton /> : undefined}>
      <View style={styles.segment}>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'open', label: 'Treinos abertos', icon: 'calendar' },
            { value: 'mine', label: 'Meus treinos', icon: 'fight' },
          ]}
        />
      </View>
      {view === 'open' ? <OpenTrainings isGym={false} embedded /> : <MyTrainings />}
    </TabScreen>
  );
}

function FilterButton() {
  const count = activeFilterCount(useFilters());
  return (
    <Link href="/filters" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel="Filtros" style={styles.filter}>
        <Icon name="filter" color={count ? colors.primary : colors.textPrimary} />
        {count ? <Text style={styles.count}>{count}</Text> : null}
      </Pressable>
    </Link>
  );
}

function OpenTrainings({ isGym, embedded }: { isGym: boolean; embedded?: boolean }) {
  const myGyms = useMyGyms(isGym);
  const { location, ready } = useCurrentLocation();
  const filters = useFilters();
  const [range, setRange] = useState<Range>('week');
  const gymId = myGyms.data?.[0]?.id;

  const query = useMemo<SearchQuery>(() => {
    const base: SearchQuery = { ...agendaRange(range), tz: DEVICE_TZ, limit: 200 };
    // Academia vê a própria agenda; atleta vê os treinos ao redor com os filtros.
    if (isGym) return { ...base, gym_id: gymId };
    return { ...base, ...filtersToQuery(filters), lat: location.lat, lng: location.lng };
  }, [range, isGym, gymId, filters, location]);

  const search = useOccurrenceSearch(query, isGym ? !!gymId : ready);
  const sections = useMemo(() => groupByAgendaSection(search.data ?? []), [search.data]);

  const body = (
    <>
      <View style={styles.ranges}>
        {(Object.keys(RANGE_LABEL) as Range[]).map((r) => (
          <Chip key={r} label={RANGE_LABEL[r]} selected={range === r} onPress={() => setRange(r)} />
        ))}
      </View>
      {search.isPending ? (
        <Loading />
      ) : search.isError ? (
        <ErrorState message={errorMessage(search.error)} onRetry={() => search.refetch()} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(o) => o.id}
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl refreshing={search.isRefetching} onRefresh={() => void search.refetch()} tintColor={colors.primary} />
          }
          renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
          renderItem={({ item }) => <OccurrenceCard occurrence={item} showGym={!isGym} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListEmptyComponent={
            <EmptyState
              title="Nenhum treino nesse período"
              message={
                isGym
                  ? 'Os treinos que vocês publicarem aparecem aqui.'
                  : 'Tente outro período ou ajuste os filtros.'
              }
            />
          }
        />
      )}
    </>
  );
  if (embedded) return body;
  return <TabScreen title="Agenda da academia">{body}</TabScreen>;
}

const styles = StyleSheet.create({
  segment: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: spacing.xs },
  count: { color: colors.primary, fontWeight: '700' },
  ranges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_CLEARANCE, flexGrow: 1 },
  section: { ...{ color: colors.textSecondary, fontWeight: '700', fontSize: 13 }, textTransform: 'uppercase', marginTop: spacing.lg, marginBottom: spacing.sm },
});
