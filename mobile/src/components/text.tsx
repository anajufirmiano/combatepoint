import { Text as RNText, type TextProps, StyleSheet, type TextStyle } from 'react-native';

import { colors, fonts } from '@/lib/theme';

const WEIGHT_TO_INTER: Record<string, string> = {
  '100': fonts.body,
  '200': fonts.body,
  '300': fonts.body,
  '400': fonts.body,
  normal: fonts.body,
  '500': fonts.bodyMedium,
  '600': fonts.bodySemi,
  '700': fonts.bodyBold,
  bold: fonts.bodyBold,
  '800': fonts.bodyBold,
  '900': fonts.bodyBold,
};

/**
 * Text com Inter por padrão. Fontes carregadas não combinam com fontWeight no
 * Android, então o peso vira a família certa (Inter_600SemiBold etc.).
 * Quem define fontFamily (ex.: Space Grotesk) fica como está.
 */
export function Text({ style, ...rest }: TextProps) {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const resolved: TextStyle = flat.fontFamily
    ? { ...flat, fontWeight: undefined }
    : { ...flat, fontFamily: WEIGHT_TO_INTER[String(flat.fontWeight ?? '400')] ?? fonts.body, fontWeight: undefined };
  return <RNText {...rest} style={[{ color: colors.textPrimary }, resolved]} />;
}
