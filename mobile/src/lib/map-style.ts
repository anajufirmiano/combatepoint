import { colors } from './theme';

/**
 * Mapa escuro "Petróleo & Âmbar" (Google Maps: Android e Expo Go no Android).
 * No iPhone o Apple Maps ignora estilos customizados; lá ele usa o modo escuro do sistema.
 */
export const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: colors.background }] },
  { elementType: 'labels.text.fill', stylers: [{ color: colors.textSecondary }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: colors.background }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: colors.border }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#0E1C1A' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: colors.surfaceElevated }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: colors.background }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#1F3033' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: colors.border }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: colors.textPrimary }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#04181C' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: colors.borderStrong }] },
];
