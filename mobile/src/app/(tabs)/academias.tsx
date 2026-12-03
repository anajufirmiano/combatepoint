import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { type DirectoryQuery, useGymDirectory } from '@/api/queries';
import { GymCard } from '@/components/gym-card';
import { Text } from '@/components/text';
import { Icon } from '@/components/icon';
import { TabScreen } from '@/components/screen';
import { Chip, EmptyState, ErrorState, Loading } from '@/components/ui';
import { useCurrentLocation } from '@/hooks/use-location';
import { DEVICE_TZ } from '@/lib/map';
import { colors, fonts, radius, spacing, TAB_BAR_CLEARANCE } from '@/lib/theme';
import { useSession } from '@/stores/session';

type Sort = 'distance' | 'name';

/** Espera o usuário parar de digitar antes de buscar. */
function useDebounced(value: string, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export default function Academias() {
  const isAthlete = useSession((s) => s.user?.role === 'athlete');
  const { location, granted, ready } = useCurrentLocation();
  const [text, setText] = useState('');
  const [sort, setSort] = useState<Sort>('distance');
  const [favorites, setFavorites] = useState(false);
  const q = useDebounced(text.trim());

  const query = useMemo<DirectoryQuery>(
    () => ({
      q: q.length >= 2 ? q : undefined,
      sort,
      favorites: favorites || undefined,
      tz: DEVICE_TZ,
      limit: 50,
      ...(sort === 'distance' ? { lat: location.lat, lng: location.lng } : {}),
    }),
    [q, sort, favorites, location],
  );
  const list = useGymDirectory(query, sort === 'name' || ready);

  return (
    <TabScreen title="Academias">
      <View style={styles.controls}>
        <View style={styles.search}>
          <Icon name="search" size={18} color={colors.textSecondary} />
          <TextInput
            accessibilityLabel="Buscar academias"
            placeholder="Nome, bairro ou cidade"
            placeholderTextColor={colors.borderStrong}
            selectionColor={colors.primary}
            cursorColor={colors.primary}
            value={text}
            onChangeText={setText}
            autoCorrect={false}
            returnKeyType="search"
            style={styles.input}
          />
          {text ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Limpar busca" hitSlop={8} onPress={() => setText('')}>
              <Icon name="close" size={16} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.chips}>
          <Chip label="Mais perto" selected={sort === 'distance'} onPress={() => setSort('distance')} />
          <Chip label="A–Z" selected={sort === 'name'} onPress={() => setSort('name')} />
          {isAthlete ? (
            <Chip label="Favoritas" selected={favorites} onPress={() => setFavorites((f) => !f)} />
          ) : null}
        </View>
        {sort === 'distance' && ready && !granted ? (
          <View style={styles.notice}>
            <Icon name="locate" size={16} color={colors.textSecondary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.noticeText}>Sem GPS: distâncias a partir do centro do Rio.</Text>
            </View>
          </View>
        ) : null}
      </View>

      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : (
        <FlatList
          data={list.data}
          keyExtractor={(g) => g.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          refreshControl={
            <RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} tintColor={colors.primary} />
          }
          renderItem={({ item }) => <GymCard gym={item} />}
          ListEmptyComponent={
            favorites ? (
              <EmptyState
                title="Nenhuma academia favorita"
                message="Toque no coração no perfil de uma academia para acompanhar os treinos dela."
              />
            ) : (
              <EmptyState
                title="Nenhuma academia encontrada"
                message={q ? `Nada para "${q}". Tente o bairro ou a cidade.` : undefined}
              />
            )
          }
        />
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  controls: { paddingHorizontal: spacing.lg, gap: spacing.md, paddingBottom: spacing.md },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.textPrimary, paddingVertical: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  notice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  noticeText: { fontFamily: fonts.body, fontSize: 12, color: colors.textSecondary },
  list: { paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_CLEARANCE, flexGrow: 1 },
});
