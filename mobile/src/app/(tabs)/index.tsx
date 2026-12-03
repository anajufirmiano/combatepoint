import { Link, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Text } from '@/components/text';
import MapView, { Marker, type Region } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';

import { type SearchQuery, useMapPins } from '@/api/queries';
import type { MapPin } from '@/api/types';
import { Icon } from '@/components/icon';
import { PinMarker, pinFamily } from '@/components/map-marker';
import { AccessTags, ModalityTag, TodayTag } from '@/components/tags';
import { Button, Chip } from '@/components/ui';
import { formatDayLabel, formatWhen } from '@/lib/dates';
import { DEVICE_TZ, type When, dateRange, regionToBbox } from '@/lib/map';
import { TRAINING_TYPE_LABEL, formatDistance } from '@/lib/format';
import { DARK_MAP_STYLE } from '@/lib/map-style';
import { colors, font, fonts, radius, spacing, TAB_BAR_CLEARANCE } from '@/lib/theme';
import { useCurrentLocation } from '@/hooks/use-location';
import { activeFilterCount, filtersToQuery, useFilters } from '@/stores/filters';

export default function MapScreen() {
  const router = useRouter();
  const mapRef = useRef<MapView>(null);
  const { location, granted } = useCurrentLocation();
  const filters = useFilters();
  const setFilters = useFilters((s) => s.set);
  const [when, setWhen] = useState<When>('next');
  const [bbox, setBbox] = useState<string | null>(null);
  const [pendingRegion, setPendingRegion] = useState<Region | null>(null);
  const [selected, setSelected] = useState<MapPin | null>(null);

  const query = useMemo<SearchQuery>(
    () => ({
      ...filtersToQuery(filters),
      ...dateRange(when),
      ...(bbox ? { bbox } : { lat: location.lat, lng: location.lng }),
      tz: DEVICE_TZ,
    }),
    [filters, when, bbox, location],
  );
  const pins = useMapPins(query);
  const count = activeFilterCount(filters);

  // Quando a localização real chega (depois do mapa abrir no padrão), centraliza nela.
  const { lat, lng } = location;
  useEffect(() => {
    if (!granted) return;
    mapRef.current?.animateToRegion({
      latitude: lat,
      longitude: lng,
      latitudeDelta: 0.15,
      longitudeDelta: 0.15,
    });
  }, [granted, lat, lng]);

  const recenter = () => {
    setBbox(null);
    setPendingRegion(null);
    mapRef.current?.animateToRegion({
      latitude: location.lat,
      longitude: location.lng,
      latitudeDelta: 0.15,
      longitudeDelta: 0.15,
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        userInterfaceStyle="dark"
        customMapStyle={DARK_MAP_STYLE}
        showsUserLocation={granted}
        showsMyLocationButton={false}
        initialRegion={{
          latitude: location.lat,
          longitude: location.lng,
          latitudeDelta: 0.15,
          longitudeDelta: 0.15,
        }}
        onPress={() => setSelected(null)}
        onRegionChangeComplete={(region, details) => {
          if (details?.isGesture) setPendingRegion(region);
        }}>
        {pins.data?.map((p) => (
          <GymMarker
            key={p.gym.id}
            pin={p}
            selected={selected?.gym.id === p.gym.id}
            onPress={() => setSelected(p)}
          />
        ))}
      </MapView>

      <SafeAreaView edges={['top']} pointerEvents="box-none" style={styles.top}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Link href="/filters" asChild>
            <Pressable accessibilityRole="button" accessibilityLabel="Filtros" style={styles.filterButton}>
              <Icon name="filter" size={18} />
              <Text style={styles.filterText}>Filtros{count ? ` (${count})` : ''}</Text>
            </Pressable>
          </Link>
          <Chip label="Próximos" selected={when === 'next'} onPress={() => setWhen('next')} />
          <Chip label="Hoje" selected={when === 'today'} onPress={() => setWhen('today')} />
          <Chip label="Esta semana" selected={when === 'week'} onPress={() => setWhen('week')} />
          <Chip
            label="Grátis"
            selected={filters.priceType === 'free'}
            onPress={() => setFilters({ priceType: filters.priceType === 'free' ? null : 'free' })}
          />
        </ScrollView>
        {pendingRegion ? (
          <View style={styles.searchHere}>
            <Button
              title="Buscar nesta área"
              variant="secondary"
              onPress={() => {
                setBbox(regionToBbox(pendingRegion));
                setPendingRegion(null);
                setSelected(null);
              }}
            />
          </View>
        ) : null}
      </SafeAreaView>

      <View style={styles.bottom} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Centralizar no meu local"
          onPress={recenter}
          style={styles.locate}>
          <Icon name="locate" />
        </Pressable>
        {selected ? (
          <PinCard pin={selected} onOpen={(id) => router.push({ pathname: '/occurrence/[id]', params: { id } })} />
        ) : pins.data && pins.data.length === 0 && !pins.isFetching ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Nenhum treino por aqui</Text>
            <Text style={styles.meta}>Tente outra área, aumente o raio ou limpe os filtros.</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function PinCard({ pin, onOpen }: { pin: MapPin; onOpen: (occurrenceId: string) => void }) {
  const o = pin.next_occurrence;
  const distance = formatDistance(pin.distance_m);
  return (
    <View style={styles.card}>
      <Link href={{ pathname: '/gym/[id]', params: { id: pin.gym.id } }} asChild>
        <Pressable accessibilityRole="button" style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {pin.gym.name}
            </Text>
            <View style={styles.gymMeta}>
              {pin.gym.neighborhood ? (
                <Text style={styles.meta} numberOfLines={1}>
                  {pin.gym.neighborhood}
                </Text>
              ) : null}
              {distance ? <Text style={styles.distance}>{distance}</Text> : null}
            </View>
          </View>
          <Icon name="chevron" color={colors.textSecondary} />
        </Pressable>
      </Link>
      <Pressable accessibilityRole="button" onPress={() => onOpen(o.id)} style={styles.next}>
        <Text style={styles.nextWhen}>{formatWhen(o.starts_at)}</Text>
        <Text style={styles.nextTitle} numberOfLines={1}>
          {o.title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {TRAINING_TYPE_LABEL[o.training_type]}
        </Text>
        <View style={styles.tags}>
          {formatDayLabel(o.starts_at) === 'Hoje' ? <TodayTag /> : null}
          {o.modalities.map((m) => (
            <ModalityTag key={m.id} modality={m} />
          ))}
          <AccessTags o={o} />
        </View>
      </Pressable>
      {pin.occurrences_count > 1 ? (
        <Text style={styles.more}>
          + {pin.occurrences_count - 1} {pin.occurrences_count - 1 === 1 ? 'outro treino' : 'outros treinos'} nessa academia
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Pino customizado (círculo/losango por família). No Android o marcador vira bitmap:
 * acompanhamos mudanças só enquanto ele carrega ou está selecionado (para a animação
 * das barras), e congelamos depois para o mapa continuar leve com muitos pinos.
 */
function GymMarker({ pin, selected, onPress }: { pin: MapPin; selected: boolean; onPress: () => void }) {
  // Seleção para a qual o bitmap do marcador já foi redesenhado (null = ainda carregando).
  const [settledFor, setSettledFor] = useState<boolean | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setSettledFor(selected), selected ? 600 : 300);
    return () => clearTimeout(t);
  }, [selected]);
  return (
    <Marker
      coordinate={{ latitude: pin.gym.location.lat, longitude: pin.gym.location.lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 2 : 1}
      tracksViewChanges={settledFor !== selected}
      accessibilityLabel={pin.gym.name}
      onPress={(e) => {
        e.stopPropagation();
        onPress();
      }}>
      <PinMarker family={pinFamily(pin)} selected={selected} />
    </Marker>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, alignItems: 'center' },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterText: { fontFamily: fonts.displaySemi, color: colors.textPrimary },
  searchHere: { alignSelf: 'center', marginTop: spacing.xs },
  bottom: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: TAB_BAR_CLEARANCE - spacing.sm, gap: spacing.md },
  locate: {
    alignSelf: 'flex-end',
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardTitle: { fontFamily: fonts.display, color: colors.textPrimary, fontSize: 18 },
  gymMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  distance: { ...font.numeric, fontSize: 13 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 4 },
  meta: { color: colors.textSecondary, fontSize: 13 },
  next: {
    gap: 2,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
  },
  nextWhen: { fontFamily: fonts.displaySemi, color: colors.primary, fontSize: 14 },
  nextTitle: { fontFamily: fonts.display, color: colors.textPrimary, fontSize: 16 },
  more: { color: colors.textSecondary, fontSize: 13 },
});
