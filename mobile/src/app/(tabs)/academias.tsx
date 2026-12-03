import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { type DirectoryQuery, useGymDirectory, useModalities } from '@/api/queries';
import { GymCard } from '@/components/gym-card';
import { Text } from '@/components/text';
import { Icon } from '@/components/icon';
import { TabScreen } from '@/components/screen';
import { FAMILY, familyOf } from '@/components/tags';
import { Chip, EmptyState, ErrorState, Loading, Segmented } from '@/components/ui';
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
  // Ordenação e filtros são independentes: dá para ver só Favoritas em A–Z ou por distância.
  const [sort, setSort] = useState<Sort>('distance');
  const [favorites, setFavorites] = useState(false);
  const [openToday, setOpenToday] = useState(false);
  const [modalityId, setModalityId] = useState<number | null>(null);
  const modalities = useModalities();
  const q = useDebounced(text.trim());
  const noFilter = !favorites && !openToday && modalityId == null;
  const clearFilters = () => {
    setFavorites(false);
    setOpenToday(false);
    setModalityId(null);
  };

  const query = useMemo<DirectoryQuery>(
    () => ({
      q: q.length >= 2 ? q : undefined,
      sort,
      favorites: favorites || undefined,
      open_today: openToday || undefined,
      modality_id: modalityId ?? undefined,
      tz: DEVICE_TZ,
      limit: 50,
      ...(sort === 'distance' ? { lat: location.lat, lng: location.lng } : {}),
    }),
    [q, sort, favorites, openToday, modalityId, location],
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
        <View style={styles.block} accessibilityLabel="Filtros">
          <Text style={styles.blockLabel}>Filtrar</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="Todas" selected={noFilter} onPress={clearFilters} />
            {isAthlete ? (
              <Chip label="Favoritas" selected={favorites} onPress={() => setFavorites((f) => !f)} />
            ) : null}
            <Chip label="Open Mat Hoje" selected={openToday} onPress={() => setOpenToday((v) => !v)} />
            {(modalities.data ?? []).map((m) => {
              const f = FAMILY[familyOf(m.category)];
              const on = modalityId === m.id;
              return (
                <Chip
                  key={m.id}
                  label={m.name}
                  selected={on}
                  color={f.color}
                  tint={f.tint}
                  onPress={() => setModalityId(on ? null : m.id)}
                />
              );
            })}
          </ScrollView>
        </View>
        <View style={styles.sortRow}>
          <Text style={styles.blockLabel}>Ordenar</Text>
          <View style={styles.sort}>
            <Segmented
              value={sort}
              onChange={setSort}
              options={[
                { value: 'distance', label: 'Mais perto', icon: 'locate' },
                { value: 'name', label: 'A–Z' },
              ]}
            />
          </View>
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
            favorites && !openToday && modalityId == null && !q ? (
              <EmptyState
                title="Nenhuma academia favorita"
                message="Toque no coração no perfil de uma academia para acompanhar os treinos dela."
              />
            ) : (
              <EmptyState
                title="Nenhuma academia encontrada"
                message={
                  q
                    ? `Nada para "${q}". Tente o bairro ou a cidade.`
                    : noFilter
                      ? undefined
                      : 'Nenhuma academia com esses filtros. Toque em "Todas" para limpar.'
                }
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
  block: { gap: spacing.sm },
  blockLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  },
  // Rola até a borda da tela, mas começa alinhado com o resto (16)
  chips: { gap: spacing.sm, paddingRight: spacing.lg },
  sortRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  sort: { flex: 1, maxWidth: 260 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  noticeText: { fontFamily: fonts.body, fontSize: 12, color: colors.textSecondary },
  list: { paddingHorizontal: spacing.lg, paddingBottom: TAB_BAR_CLEARANCE, flexGrow: 1 },
});
