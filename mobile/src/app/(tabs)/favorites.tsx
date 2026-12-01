import { Link } from 'expo-router';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';

import { Text } from '@/components/text';

import { errorMessage } from '@/api/client';
import { useFavorites } from '@/api/queries';
import type { FavoriteGym } from '@/api/types';
import { Icon } from '@/components/icon';
import { TabScreen } from '@/components/screen';
import { EmptyState, ErrorState, Loading } from '@/components/ui';
import { formatWhen } from '@/lib/dates';
import { colors, radius, spacing, TAB_BAR_CLEARANCE } from '@/lib/theme';

export default function Favorites() {
  const favorites = useFavorites();

  return (
    <TabScreen title="Favoritos">
      {favorites.isPending ? (
        <Loading />
      ) : favorites.isError ? (
        <ErrorState message={errorMessage(favorites.error)} onRetry={() => favorites.refetch()} />
      ) : (
        <FlatList
          data={favorites.data}
          keyExtractor={(f) => f.gym.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          refreshControl={
            <RefreshControl refreshing={favorites.isRefetching} onRefresh={() => void favorites.refetch()} tintColor={colors.primary} />
          }
          renderItem={({ item }) => <FavoriteRow fav={item} />}
          ListEmptyComponent={
            <EmptyState
              title="Nenhuma academia favorita"
              message="Toque no coração no perfil de uma academia para acompanhar os treinos dela."
            />
          }
        />
      )}
    </TabScreen>
  );
}

function FavoriteRow({ fav }: { fav: FavoriteGym }) {
  const next = fav.next_occurrence;
  return (
    <Link href={{ pathname: '/gym/[id]', params: { id: fav.gym.id } }} asChild>
      <Pressable accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}>
        <Icon name="heartFill" color={colors.primary} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.name}>{fav.gym.name}</Text>
          <Text style={styles.meta}>
            {next ? `Próximo: ${formatWhen(next.starts_at)} · ${next.title}` : 'Sem treinos marcados'}
          </Text>
        </View>
        <Icon name="chevron" color={colors.borderStrong} />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_CLEARANCE, flexGrow: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  name: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.textSecondary, fontSize: 13 },
});
