import { Platform, Pressable, StyleSheet, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import type { LatLng } from '@/api/types';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { DARK_MAP_STYLE } from '@/lib/map-style';
import { colors, fonts, radius, spacing, states } from '@/lib/theme';

/**
 * Card com o mapa (Google Maps no Android; Apple Maps no iOS do Expo Go) parado
 * no pino da academia e o endereço completo. Tocar em qualquer parte abre a
 * escolha do app de navegação.
 */
export function MapPreview({
  location,
  address,
  onOpen,
}: {
  location: LatLng;
  address: string;
  onOpen: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Abrir rota até ${address}`}
      onPress={onOpen}
      style={({ pressed }) => [styles.card, pressed && { backgroundColor: states.surfacePressed }]}>
      <View style={styles.map} pointerEvents="none" testID="map-preview">
        <MapView
          style={StyleSheet.absoluteFill}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          liteMode
          userInterfaceStyle="dark"
          customMapStyle={DARK_MAP_STYLE}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
          initialRegion={{
            latitude: location.lat,
            longitude: location.lng,
            latitudeDelta: 0.006,
            longitudeDelta: 0.006,
          }}>
          <Marker coordinate={{ latitude: location.lat, longitude: location.lng }} pinColor={colors.primary} />
        </MapView>
      </View>
      <View style={styles.footer}>
        <Icon name="pin" size={18} color={colors.textSecondary} />
        <Text style={styles.address} numberOfLines={2}>
          {address}
        </Text>
        <View style={styles.cta}>
          <Icon name="route" size={16} color={colors.onPrimary} />
          <Text style={styles.ctaText}>Rota</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  map: { height: 160, backgroundColor: colors.surfaceElevated },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, minHeight: 56 },
  address: { flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textPrimary },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  ctaText: { fontFamily: fonts.displaySemi, fontSize: 14, color: colors.onPrimary },
});
