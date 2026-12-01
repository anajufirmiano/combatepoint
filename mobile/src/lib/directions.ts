import { Alert, Linking, Platform } from 'react-native';

import type { LatLng } from '@/api/types';

export function directionUrls({ lat, lng }: LatLng) {
  const dest = `${lat},${lng}`;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${dest}`,
    waze: `https://waze.com/ul?ll=${dest}&navigate=yes`,
    apple: `https://maps.apple.com/?daddr=${dest}`,
  };
}

/** Pergunta em qual app abrir a rota. As URLs são universais: abrem o app se estiver instalado. */
export function openDirections(to: LatLng) {
  const urls = directionUrls(to);
  const open = (url: string) => () => {
    Linking.openURL(url).catch(() => Alert.alert('Não foi possível abrir o app de mapas.'));
  };
  const buttons = [
    ...(Platform.OS === 'ios' ? [{ text: 'Apple Maps', onPress: open(urls.apple) }] : []),
    { text: 'Google Maps', onPress: open(urls.google) },
    { text: 'Waze', onPress: open(urls.waze) },
    { text: 'Cancelar', style: 'cancel' as const },
  ];
  Alert.alert('Abrir rota com', undefined, buttons);
}
