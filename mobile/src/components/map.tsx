import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Component } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import RNMapView from 'react-native-maps';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { colors, fonts, spacing } from '@/lib/theme';

export * from 'react-native-maps';

/**
 * No Android o Google Maps exige uma chave de API no build. Sem ela o MapView
 * derruba o app inteiro com um erro nativo (no Expo Go não acontece porque o
 * Expo Go traz a chave dele). A chave entra pelo app.config.js a partir da
 * variável GOOGLE_MAPS_ANDROID_API_KEY; sem ela mostramos um aviso no lugar
 * do mapa e o resto do app segue funcionando.
 */
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const hasAndroidKey = !!Constants.expoConfig?.extra?.googleMapsAndroid;

export const mapsAvailable = Platform.OS !== 'android' || inExpoGo || hasAndroidKey;

class MapUnavailable extends Component<{ style?: StyleProp<ViewStyle> }> {
  // O mapa da tela inicial chama estes métodos pela ref.
  animateToRegion() {}
  animateCamera() {}
  fitToCoordinates() {}

  render() {
    return (
      <View style={[styles.box, this.props.style]} testID="map-unavailable">
        <Icon name="map" size={28} color={colors.textSecondary} />
        <Text style={styles.text}>Mapa indisponível nesta versão do app</Text>
      </View>
    );
  }
}

const MapView = (mapsAvailable ? RNMapView : MapUnavailable) as unknown as typeof RNMapView;
// eslint-disable-next-line @typescript-eslint/no-redeclare
type MapView = RNMapView;
export default MapView;

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    minHeight: 120,
  },
  text: { color: colors.textSecondary, fontFamily: fonts.body, textAlign: 'center' },
});
