import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import type { LatLng } from '@/api/types';
import { Text } from '@/components/text';
import { Loading } from '@/components/ui';
import { DARK_MAP_STYLE } from '@/lib/map-style';
import { colors, font, radius } from '@/lib/theme';

/**
 * Mapa pequeno com pino arrastável para marcar a porta da academia.
 * `value` é a posição escolhida; sem escolha, usa `fallback` (GPS ou Rio).
 */
export function LocationPicker({
  value,
  fallback,
  ready,
  onChange,
}: {
  value: LatLng | null;
  fallback: LatLng;
  ready: boolean;
  onChange: (p: LatLng) => void;
}) {
  const position = value ?? fallback;
  const pick = (c: { latitude: number; longitude: number }) => onChange({ lat: c.latitude, lng: c.longitude });
  return (
    <View style={{ gap: 6 }}>
      <Text style={font.caption}>Toque no mapa ou arraste o pino até a porta da academia.</Text>
      <View style={styles.map} testID="location-picker">
        {ready ? (
          <MapView
            style={StyleSheet.absoluteFill}
            userInterfaceStyle="dark"
            customMapStyle={DARK_MAP_STYLE}
            initialRegion={{
              latitude: position.lat,
              longitude: position.lng,
              latitudeDelta: 0.01,
              longitudeDelta: 0.01,
            }}
            onPress={(e) => pick(e.nativeEvent.coordinate)}>
            <Marker
              draggable
              pinColor={colors.primary}
              coordinate={{ latitude: position.lat, longitude: position.lng }}
              onDragEnd={(e) => pick(e.nativeEvent.coordinate)}
            />
          </MapView>
        ) : (
          <Loading />
        )}
      </View>
      <Text style={[font.caption, font.numeric, { fontSize: 12, color: colors.textSecondary }]}>
        {position.lat.toFixed(5)}, {position.lng.toFixed(5)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    height: 220,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
});
