import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { SymbolView } from 'expo-symbols';

import { colors } from '@/lib/theme';

const ICONS = {
  map: { ios: 'map', android: 'map' },
  calendar: { ios: 'calendar', android: 'calendar_month' },
  fight: { ios: 'figure.martial.arts', android: 'sports_martial_arts' },
  heart: { ios: 'heart', android: 'favorite_border' },
  heartFill: { ios: 'heart.fill', android: 'favorite' },
  person: { ios: 'person.crop.circle', android: 'person' },
  filter: { ios: 'line.3.horizontal.decrease.circle', android: 'tune' },
  route: { ios: 'arrow.triangle.turn.up.right.diamond', android: 'directions' },
  pin: { ios: 'mappin.and.ellipse', android: 'location_on' },
  check: { ios: 'checkmark.circle.fill', android: 'check_circle' },
  clock: { ios: 'clock', android: 'schedule' },
  chevron: { ios: 'chevron.right', android: 'chevron_right' },
  locate: { ios: 'location', android: 'my_location' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout' },
  group: { ios: 'person.3', android: 'groups' },
  shield: { ios: 'shield', android: 'shield' },
  search: { ios: 'magnifyingglass', android: 'search' },
  close: { ios: 'xmark', android: 'close' },
  dashboard: { ios: 'square.grid.2x2', android: 'dashboard' },
  ticket: { ios: 'ticket', android: 'confirmation_number' },
  bolt: { ios: 'bolt.fill', android: 'bolt' },
  camera: { ios: 'camera', android: 'photo_camera' },
  bell: { ios: 'bell', android: 'notifications' },
  trash: { ios: 'trash', android: 'delete' },
  more: { ios: 'ellipsis', android: 'more_horiz' },
  settings: { ios: 'gearshape', android: 'settings' },
  plus: { ios: 'plus', android: 'add' },
  block: { ios: 'nosign', android: 'block' },
  gym: { ios: 'building.2', android: 'apartment' },
  trophy: { ios: 'trophy', android: 'emoji_events' },
  at: { ios: 'at', android: 'alternate_email' },
  lock: { ios: 'lock', android: 'lock' },
  eye: { ios: 'eye', android: 'visibility' },
  eyeSlash: { ios: 'eye.slash', android: 'visibility_off' },
  share: { ios: 'square.and.arrow.up', android: 'share' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left' },
  copy: { ios: 'doc.on.doc', android: 'content_copy' },
  download: { ios: 'square.and.arrow.down', android: 'download' },
} satisfies Record<string, { ios: SFSymbol; android: AndroidSymbol }>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 20,
  color = colors.textPrimary,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} />;
}

export const TAB_ICONS = ICONS;
