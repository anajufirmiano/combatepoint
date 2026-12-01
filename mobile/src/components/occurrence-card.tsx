import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Occurrence } from '@/api/types';
import { Badge } from '@/components/ui';
import { formatDayLabel, formatTimeRange } from '@/lib/dates';
import { LEVEL_LABEL, TRAINING_TYPE_LABEL, formatDistance, formatPrice } from '@/lib/format';
import { colors, radius, spacing } from '@/lib/theme';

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

  return (
    <Link href={{ pathname: '/occurrence/[id]', params: { id: o.id } }} asChild>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}>
        <View style={styles.when}>
          <Text style={styles.day}>{formatDayLabel(o.starts_at)}</Text>
          <Text style={styles.time}>{formatTimeRange(o.starts_at, o.ends_at)}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.title} numberOfLines={1}>
            {o.title}
          </Text>
          {showGym ? (
            <Text style={styles.meta} numberOfLines={1}>
              {o.gym.name}
              {o.gym.neighborhood ? ` · ${o.gym.neighborhood}` : ''}
              {distance ? ` · ${distance}` : ''}
            </Text>
          ) : null}
          <Text style={styles.meta} numberOfLines={1}>
            {o.modalities.map((m) => m.name).join(', ')} · {TRAINING_TYPE_LABEL[o.training_type]}
          </Text>
          <View style={styles.badges}>
            {cancelled ? <Badge label="Cancelado" tone="accent" /> : null}
            <Badge label={formatPrice(o.price_type, o.price_cents)} tone={o.price_type === 'free' ? 'success' : 'neutral'} />
            <Badge label={LEVEL_LABEL[o.level]} />
            {o.access_mode === 'approval_required' ? <Badge label="Com aprovação" tone="warning" /> : null}
            {full ? <Badge label="Lotado" tone="accent" /> : null}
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
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  when: { width: 64, gap: 2 },
  day: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  time: { color: colors.text, fontSize: 13, fontVariant: ['tabular-nums'] },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.textMuted, fontSize: 13 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 2 },
  footer: { color: colors.warning, fontSize: 13, marginTop: 2 },
});
