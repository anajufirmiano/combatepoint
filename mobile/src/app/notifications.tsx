import { Stack, useRouter } from 'expo-router';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useMarkRead, useNotifications } from '@/api/queries';
import type { NotificationItem, NotificationType } from '@/api/types';
import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { EmptyState, ErrorState, Loading } from '@/components/ui';
import { formatDayLabel, formatTime } from '@/lib/dates';
import { notificationHref } from '@/lib/notification-route';
import { colors, font, fonts, radius, spacing, tints } from '@/lib/theme';

const ICON: Record<NotificationType, IconName> = {
  new_event_nearby: 'pin',
  attendance_requested: 'group',
  attendance_approved: 'check',
  attendance_rejected: 'close',
  occurrence_cancelled: 'close',
  event_updated: 'clock',
  event_reminder: 'bell',
  new_official_photos: 'camera',
};

export default function Notifications() {
  const router = useRouter();
  const list = useNotifications();
  const markRead = useMarkRead();
  const unread = list.data?.unread_count ?? 0;

  const open = (n: NotificationItem) => {
    if (!n.read_at) markRead.mutate({ ids: [n.id] });
    const href = notificationHref(n.type, n.data);
    if (href) router.push(href);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Avisos',
          headerRight: unread
            ? () => (
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => markRead.mutate({ all: true })}>
                  <Text style={styles.markAll}>Ler todos</Text>
                </Pressable>
              )
            : undefined,
        }}
      />
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : (
        <FlatList
          data={list.data.items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={styles.container}
          refreshControl={
            <RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} tintColor={colors.primary} />
          }
          ListEmptyComponent={
            <EmptyState
              title="Nenhum aviso por enquanto"
              message="Aqui chegam confirmações, cancelamentos, fotos novas e treinos perto das suas áreas de alerta."
            />
          }
          renderItem={({ item: n }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => open(n)}
              style={({ pressed }) => [styles.row, !n.read_at && styles.unread, pressed && { opacity: 0.8 }]}>
              <View style={[styles.icon, !n.read_at && { backgroundColor: tints.primary }]}>
                <Icon name={ICON[n.type]} size={18} color={n.read_at ? colors.textSecondary : colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.title, !n.read_at && { color: colors.textPrimary }]}>{n.title}</Text>
                {n.body ? <Text style={font.caption}>{n.body}</Text> : null}
                <Text style={styles.when}>
                  {formatDayLabel(n.created_at)} · {formatTime(n.created_at)}
                </Text>
              </View>
              {!n.read_at ? <View style={styles.dot} /> : null}
            </Pressable>
          )}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.sm, flexGrow: 1 },
  markAll: { fontFamily: fonts.displaySemi, color: colors.primary },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  unread: { backgroundColor: colors.surface },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  title: { fontFamily: fonts.bodySemi, color: colors.textSecondary, fontSize: 15 },
  when: { ...font.caption, fontSize: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 6 },
});
