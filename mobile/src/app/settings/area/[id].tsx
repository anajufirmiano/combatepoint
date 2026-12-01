import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';

import { errorMessage } from '@/api/client';
import { useModalities, useNotificationAreas, useSaveArea } from '@/api/queries';
import type { LatLng, NotificationArea, TrainingType } from '@/api/types';
import { ModalityChips } from '@/components/modality-picker';
import { Text } from '@/components/text';
import { Button, Chip, Loading, SectionTitle, TextField } from '@/components/ui';
import { TRAINING_TYPE_LABEL } from '@/lib/format';
import { DARK_MAP_STYLE } from '@/lib/map-style';
import { colors, font, radius, spacing, tints } from '@/lib/theme';
import { useCurrentLocation } from '@/hooks/use-location';

const RADII = [2, 5, 10, 20, 30, 50];
const TYPES = Object.keys(TRAINING_TYPE_LABEL) as TrainingType[];

export default function AreaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const areas = useNotificationAreas();
  const { location, ready } = useCurrentLocation();
  if (!ready || (id !== 'new' && areas.isPending)) return <Loading />;
  const area = id === 'new' ? undefined : areas.data?.find((a) => a.id === id);
  return <AreaForm area={area} start={area?.center ?? location} />;
}

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

/** Zoom do mapa para o círculo caber com folga. */
function deltaFor(km: number) {
  return (km * 2.6) / 111;
}

function AreaForm({ area, start }: { area?: NotificationArea; start: LatLng }) {
  const router = useRouter();
  const modalities = useModalities();
  const save = useSaveArea(area?.id);
  const [label, setLabel] = useState(area?.label ?? '');
  const [center, setCenter] = useState<LatLng>(start);
  const [radiusKm, setRadiusKm] = useState(area?.radius_km ?? 10);
  const [modalityIds, setModalityIds] = useState<number[]>(area?.modality_ids ?? []);
  const [types, setTypes] = useState<TrainingType[]>(area?.training_types ?? []);

  const submit = () =>
    save.mutate(
      {
        label: label.trim() || null,
        center,
        radius_km: radiusKm,
        modality_ids: modalityIds,
        training_types: types,
        is_active: area?.is_active ?? true,
      },
      { onSuccess: () => router.back(), onError: (e) => Alert.alert(errorMessage(e)) },
    );

  return (
    <>
      <Stack.Screen options={{ title: area ? 'Editar área' : 'Nova área' }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <TextField label="Nome (opcional)" placeholder="Ex.: Perto de casa" value={label} onChangeText={setLabel} maxLength={60} />

        <SectionTitle>Centro e raio</SectionTitle>
        <Text style={font.caption}>Toque no mapa ou arraste o pino.</Text>
        <View style={styles.map}>
          <MapView
            style={StyleSheet.absoluteFill}
            userInterfaceStyle="dark"
            customMapStyle={DARK_MAP_STYLE}
            initialRegion={{
              latitude: center.lat,
              longitude: center.lng,
              latitudeDelta: deltaFor(radiusKm),
              longitudeDelta: deltaFor(radiusKm),
            }}
            onPress={(e) => setCenter({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}>
            <Circle
              center={{ latitude: center.lat, longitude: center.lng }}
              radius={radiusKm * 1000}
              strokeColor={colors.primary}
              fillColor={tints.primary}
              strokeWidth={2}
            />
            <Marker
              draggable
              pinColor={colors.primary}
              coordinate={{ latitude: center.lat, longitude: center.lng }}
              onDragEnd={(e) => setCenter({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}
            />
          </MapView>
        </View>
        <View style={styles.chips}>
          {RADII.map((r) => (
            <Chip key={r} label={`${r} km`} selected={radiusKm === r} onPress={() => setRadiusKm(r)} />
          ))}
        </View>

        <SectionTitle>Modalidades</SectionTitle>
        <Text style={font.caption}>Sem nenhuma marcada, vale para todas.</Text>
        {modalities.data ? (
          <ModalityChips modalities={modalities.data} selected={modalityIds} onChange={setModalityIds} />
        ) : (
          <Loading />
        )}

        <SectionTitle>Tipos de treino</SectionTitle>
        <View style={styles.chips}>
          {TYPES.map((t) => (
            <Chip key={t} label={TRAINING_TYPE_LABEL[t]} selected={types.includes(t)} onPress={() => setTypes(toggle(types, t))} />
          ))}
        </View>

        <Button title={area ? 'Salvar' : 'Criar área'} loading={save.isPending} onPress={submit} />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  map: { height: 260, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
