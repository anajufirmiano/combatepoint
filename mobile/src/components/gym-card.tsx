import { Link } from 'expo-router';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import type { GymDirectoryItem } from '@/api/types';
import { Icon } from '@/components/icon';
import { ModalityTag } from '@/components/tags';
import { Text } from '@/components/text';
import { formatWhen } from '@/lib/dates';
import { formatDistance, formatPlace, instagramUrl } from '@/lib/format';
import { colors, fonts, radius, spacing, states } from '@/lib/theme';

/** Selo âmbar "Open Mat Hoje": cor quente = acontecendo hoje (Brand Book). */
export function OpenMatTodayBadge() {
  return (
    <View style={styles.today} accessibilityLabel="Open Mat Hoje">
      <Icon name="bolt" size={12} color={colors.onPrimary} />
      <Text style={styles.todayText}>Open Mat Hoje</Text>
    </View>
  );
}

export function GymCard({ gym }: { gym: GymDirectoryItem }) {
  const distance = formatDistance(gym.distance_m);
  const openInstagram = () =>
    gym.instagram &&
    Linking.openURL(instagramUrl(gym.instagram)).catch(() => Alert.alert('Não foi possível abrir o Instagram.'));

  return (
    <Link href={{ pathname: '/gym/[id]', params: { id: gym.id } }} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={gym.name}
        testID={`gym-card-${gym.id}`}
        style={({ pressed }) => [styles.card, gym.open_mat_today && styles.cardToday, pressed && styles.pressed]}>
        <View style={styles.top}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.name} numberOfLines={2}>
              {gym.name}
            </Text>
            <View style={styles.placeRow}>
              <Icon name="pin" size={14} color={colors.textSecondary} />
              <Text style={styles.place} numberOfLines={1}>
                {formatPlace(gym)}
              </Text>
              {distance ? <Text style={styles.distance}>{distance}</Text> : null}
            </View>
          </View>
          {gym.open_mat_today ? <OpenMatTodayBadge /> : null}
        </View>

        {gym.modalities.length ? (
          <View style={styles.tags}>
            {gym.modalities.map((m) => (
              <ModalityTag key={m.id} modality={m} />
            ))}
          </View>
        ) : null}

        <View style={styles.footer}>
          <Text style={styles.next} numberOfLines={1}>
            {gym.next_occurrence_at ? `Próximo: ${formatWhen(gym.next_occurrence_at)}` : 'Sem treinos marcados'}
          </Text>
          {gym.instagram ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Instagram @${gym.instagram}`}
              onPress={openInstagram}
              hitSlop={6}
              style={({ pressed }) => [styles.insta, pressed && { backgroundColor: states.surfacePressed }]}>
              <Icon name="at" size={14} color={colors.textPrimary} />
              <Text style={styles.instaText} numberOfLines={1}>
                {gym.instagram}
              </Text>
            </Pressable>
          ) : null}
          <Icon name="chevron" size={16} color={colors.borderStrong} />
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardToday: { borderColor: colors.primary },
  pressed: { backgroundColor: states.surfacePressed },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  name: { fontFamily: fonts.display, fontSize: 18, letterSpacing: -0.2, color: colors.textPrimary },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  place: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13, color: colors.textSecondary },
  distance: { fontFamily: fonts.displaySemi, fontSize: 13, color: colors.textSecondary, marginLeft: spacing.xs },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  next: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.textSecondary },
  insta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 160,
    minHeight: 32,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  instaText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.textPrimary },
  today: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
  },
  todayText: {
    fontFamily: fonts.displaySemi,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.onPrimary,
  },
});

