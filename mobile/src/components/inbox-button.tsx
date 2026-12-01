import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useUnreadCount } from '@/api/queries';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { colors, fonts, radius } from '@/lib/theme';

/** Sino com o número de avisos não lidos; abre a caixa de entrada. */
export function InboxButton() {
  const unread = useUnreadCount().data ?? 0;
  const label = unread > 99 ? '99+' : String(unread);
  return (
    <Link href="/notifications" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unread ? `Avisos, ${unread} não lidos` : 'Avisos'}
        hitSlop={8}
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}>
        <Icon name="bell" size={22} />
        {unread ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{label}</Text>
          </View>
        ) : null}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  badgeText: { fontFamily: fonts.displaySemi, fontSize: 11, color: colors.onAccent },
});
