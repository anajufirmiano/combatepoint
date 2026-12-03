import { Link } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import type { GymDirectoryItem } from '@/api/types';
import { InstagramChip } from '@/components/gym/instagram-chip';
import { VerifiedBadge } from '@/components/gym/profile-extras';
import { Icon } from '@/components/icon';
import { ModalityTag } from '@/components/tags';
import { Text } from '@/components/text';
import { formatWhen } from '@/lib/dates';
import { formatDistance, formatPlace } from '@/lib/format';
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
  return (
    <Link href={{ pathname: '/gym/[id]', params: { id: gym.id } }} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={gym.is_verified ? `${gym.name}, academia verificada` : gym.name}
        testID={`gym-card-${gym.id}`}
        style={({ pressed }) => [styles.card, gym.open_mat_today && styles.cardToday, pressed && styles.pressed]}>
        {gym.cover_url ? <Image source={{ uri: gym.cover_url }} style={styles.cover} contentFit="cover" accessibilityIgnoresInvertColors /> : null}
        <View style={styles.content}>
          <View style={styles.top}>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={styles.nameRow}>
                <Text style={[styles.name, { flexShrink: 1 }]} numberOfLines={2}>
                  {gym.name}
                </Text>
                <VerifiedBadge verified={gym.is_verified} compact />
              </View>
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
          {gym.visitor_fee ? (
            <Text style={[styles.fee, gym.visitor_fee === 'free' && styles.feeFree]}>
              {gym.visitor_fee === 'free' ? 'Gratuito para visitantes' : 'Taxa de visitante'}
            </Text>
          ) : null}

          <View style={styles.footer}>
            <Text style={styles.next} numberOfLines={1}>
              {gym.next_occurrence_at ? `Próximo: ${formatWhen(gym.next_occurrence_at)}` : 'Sem treinos marcados'}
            </Text>
            {gym.instagram ? <InstagramChip user={gym.instagram} compact /> : null}
            <Icon name="chevron" size={16} color={colors.borderStrong} />
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fee: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.textSecondary },
  feeFree: { color: colors.success },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  cover: { height: 120, backgroundColor: colors.surfaceElevated },
  content: { gap: spacing.md, padding: spacing.lg },
  cardToday: { borderColor: colors.primary },
  pressed: { backgroundColor: states.surfacePressed },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  name: {
    fontFamily: fonts.display,
    fontSize: 18,
    letterSpacing: -0.2,
    color: colors.textPrimary,
  },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  place: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textSecondary,
  },
  distance: {
    fontFamily: fonts.displaySemi,
    fontSize: 13,
    color: colors.textSecondary,
    marginLeft: spacing.xs,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  next: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.textSecondary,
  },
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
