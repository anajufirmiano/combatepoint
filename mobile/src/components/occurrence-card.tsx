import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Occurrence } from '@/api/types';
import { AccessTags, ModalityTag, StatusTag, TodayTag } from '@/components/tags';
import { Text } from '@/components/text';
import { formatDayLabel, formatTime } from '@/lib/dates';
import { LEVEL_LABEL, TRAINING_TYPE_LABEL, formatDistance } from '@/lib/format';
import { colors, font, fonts, radius, spacing, states } from '@/lib/theme';

export function OccurrenceCard({
  occurrence: o,
  footer,
  showGym = true,
}: {
  occurrence: Occurrence;
  footer?: string;
  showGym?: boolean;
}) {
  const distance = formatDistance(o.distance_m);
  const cancelled = o.status === 'cancelled';
  const full = o.capacity != null && o.confirmed_count >= o.capacity;
  const day = formatDayLabel(o.starts_at);
  const isToday = day === 'Hoje' && !cancelled;

  return (
    <Link href={{ pathname: '/occurrence/[id]', params: { id: o.id } }} asChild>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.card,
          isToday && styles.today,
          pressed && { backgroundColor: states.surfacePressed },
        ]}>
        <View style={styles.when}>
          <Text style={[styles.day, isToday && { color: colors.primary }]}>{day}</Text>
          <Text style={styles.time}>{formatTime(o.starts_at)}</Text>
          <Text style={styles.until}>até {formatTime(o.ends_at)}</Text>
        </View>
        <View style={styles.body}>
          {isToday ? (
            <View style={styles.row}>
              <TodayTag />
            </View>
          ) : null}
          <Text style={styles.title} numberOfLines={1}>
            {o.title}
          </Text>
          {showGym ? (
            <View style={styles.gymRow}>
              <Text style={styles.meta} numberOfLines={1}>
                {o.gym.name}
                {o.gym.neighborhood ? ` · ${o.gym.neighborhood}` : ''}
              </Text>
              {distance ? <Text style={styles.distance}>{distance}</Text> : null}
            </View>
          ) : null}
          <Text style={styles.meta} numberOfLines={1}>
            {TRAINING_TYPE_LABEL[o.training_type]} · {LEVEL_LABEL[o.level]}
          </Text>
          <View style={styles.row}>
            {o.modalities.map((m) => (
              <ModalityTag key={m.id} modality={m} />
            ))}
          </View>
          <View style={styles.row}>
            {cancelled ? <StatusTag label="Cancelado" tone="accent" /> : null}
            {full && !cancelled ? <StatusTag label="Lotado" tone="accent" /> : null}
            <AccessTags o={o} />
          </View>
          {footer ? <Text style={styles.footer}>{footer}</Text> : null}
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  today: { borderColor: colors.primary },
  when: {
    width: 76,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.surfaceElevated,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  day: { ...font.label, fontSize: 11, color: colors.primary, textAlign: 'center' },
  time: { ...font.numeric, fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.5 },
  until: { ...font.caption, fontSize: 11 },
  body: { flex: 1, padding: spacing.md, gap: 6 },
  title: { fontFamily: fonts.display, color: colors.textPrimary, fontSize: 17, letterSpacing: -0.2 },
  gymRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  meta: { ...font.caption, flexShrink: 1 },
  distance: { ...font.numeric, fontSize: 13 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  footer: { color: colors.warning, fontSize: 13, fontWeight: '600' },
});
