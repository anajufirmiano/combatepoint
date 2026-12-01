import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useMyAttendances } from '@/api/queries';
import { OccurrenceCard } from '@/components/occurrence-card';
import { TabScreen } from '@/components/screen';
import { Chip, EmptyState, ErrorState, Loading } from '@/components/ui';
import { ATTENDANCE_LABEL } from '@/lib/format';
import { colors, spacing, TAB_BAR_CLEARANCE } from '@/lib/theme';

export default function MyTrainings() {
  const [scope, setScope] = useState<'upcoming' | 'past'>('upcoming');
  const list = useMyAttendances(scope);

  return (
    <TabScreen title="Meus treinos">
      <View style={styles.tabs}>
        <Chip label="Próximos" selected={scope === 'upcoming'} onPress={() => setScope('upcoming')} />
        <Chip label="Anteriores" selected={scope === 'past'} onPress={() => setScope('past')} />
      </View>
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : (
        <FlatList
          data={list.data}
          keyExtractor={(a) => a.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          refreshControl={
            <RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} tintColor={colors.primary} />
          }
          renderItem={({ item }) => (
            <OccurrenceCard
              occurrence={item.occurrence}
              footer={
                item.checked_in_at ? 'Check-in feito' : item.status === 'confirmed' && scope === 'upcoming' ? undefined : ATTENDANCE_LABEL[item.status]
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              title={scope === 'upcoming' ? 'Nenhum treino marcado' : 'Nenhum treino ainda'}
              message={scope === 'upcoming' ? 'Encontre um open mat no mapa e toque em "Eu vou".' : undefined}
            />
          }
        />
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_CLEARANCE, flexGrow: 1 },
});
