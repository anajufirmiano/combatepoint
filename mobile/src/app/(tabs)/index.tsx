import { Link, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';

import { type SearchQuery, useMapPins } from '@/api/queries';
import type { MapPin } from '@/api/types';
import { Icon } from '@/components/icon';
import { Button, Chip } from '@/components/ui';
import { formatWhen } from '@/lib/dates';
import { DEVICE_TZ, type When, dateRange, regionToBbox } from '@/lib/map';
import { TRAINING_TYPE_LABEL, formatDistance, formatPrice } from '@/lib/format';
import { colors, radius, spacing } from '@/lib/theme';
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
          <Marker
            key={p.gym.id}
            coordinate={{ latitude: p.gym.location.lat, longitude: p.gym.location.lng }}
            pinColor={selected?.gym.id === p.gym.id ? colors.text : colors.accent}
            onPress={(e) => {
              e.stopPropagation();
              setSelected(p);
            }}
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
            <Text style={styles.meta} numberOfLines={1}>
              {[pin.gym.neighborhood, distance].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Icon name="chevron" color={colors.textMuted} />
        </Pressable>
      </Link>
      <Pressable accessibilityRole="button" onPress={() => onOpen(o.id)} style={styles.next}>
        <Text style={styles.nextWhen}>{formatWhen(o.starts_at)}</Text>
        <Text style={styles.nextTitle} numberOfLines={1}>
          {o.title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {o.modalities.map((m) => m.name).join(', ')} · {TRAINING_TYPE_LABEL[o.training_type]} ·{' '}
          {formatPrice(o.price_type, o.price_cents)}
        </Text>
      </Pressable>
      {pin.occurrences_count > 1 ? (
        <Text style={styles.more}>
          + {pin.occurrences_count - 1} {pin.occurrences_count - 1 === 1 ? 'outro treino' : 'outros treinos'} nessa academia
        </Text>
      ) : null}
    </View>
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
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterText: { color: colors.text, fontWeight: '600' },
  searchHere: { alignSelf: 'center', marginTop: spacing.xs },
  bottom: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.lg, gap: spacing.md },
  locate: {
    alignSelf: 'flex-end',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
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
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  meta: { color: colors.textMuted, fontSize: 13 },
  next: {
    gap: 2,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
  },
  nextWhen: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  nextTitle: { color: colors.text, fontWeight: '600', fontSize: 15 },
  more: { color: colors.textMuted, fontSize: 13 },
});
