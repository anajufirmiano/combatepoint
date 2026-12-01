import RNDateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { formatLongDate, formatTime } from '@/lib/dates';
import { colors, font, radius, spacing } from '@/lib/theme';

type Mode = 'date' | 'time';

/**
 * Campo de data ou hora. No Android abre o seletor nativo em diálogo;
 * no iPhone usa o seletor compacto (tema escuro, destaque laranja).
 */
export function DateTimeField({
  label,
  mode,
  value,
  onChange,
  minimumDate,
}: {
  label: string;
  mode: Mode;
  value: Date;
  onChange: (d: Date) => void;
  minimumDate?: Date;
}) {
  const text = mode === 'date' ? formatLongDate(value.toISOString()) : formatTime(value);

  if (Platform.OS === 'ios') {
    return (
      <View style={styles.wrap}>
        <Text style={font.label}>{label}</Text>
        <View style={styles.iosRow}>
          <RNDateTimePicker
            value={value}
            mode={mode}
            display="compact"
            themeVariant="dark"
            accentColor={colors.primary}
            minimumDate={minimumDate}
            minuteInterval={mode === 'time' ? 5 : undefined}
            locale="pt-BR"
            onChange={(_, d) => d && onChange(d)}
          />
        </View>
      </View>
    );
  }

  const open = () =>
    DateTimePickerAndroid.open({
      value,
      mode,
      is24Hour: true,
      minimumDate,
      onChange: (event, d) => {
        if (event.type === 'set' && d) onChange(d);
      },
    });

  return (
    <View style={styles.wrap}>
      <Text style={font.label}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${text}`} onPress={open} style={styles.field}>
        <Icon name={mode === 'date' ? 'calendar' : 'clock'} size={18} color={colors.textSecondary} />
        <Text style={styles.value}>{text}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, flex: 1 },
  iosRow: { alignItems: 'flex-start' },
  field: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  value: { ...font.numeric, fontSize: 16 },
});
