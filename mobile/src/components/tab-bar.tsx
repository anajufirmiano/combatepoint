import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { colors, fonts, radius, spacing, tints } from '@/lib/theme';

export type TabSpec = { name: string; label: string; icon: IconName; iconActive?: IconName };

/**
 * Barra de navegação flutuante (dock em pílula). Só mostra as abas do papel
 * logado; as outras rotas continuam registradas, mas sem botão.
 */
export function FloatingTabBar({
  state,
  emitter,
  navigateToTab,
  insets,
  tabs,
}: BottomTabBarProps & { tabs: TabSpec[] }) {
  // Com 6 abas o dock fica mais justo para caber em telas de 360 dp.
  const compact = tabs.length > 5;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, spacing.md) }]}>
      <View style={[styles.dock, compact && styles.dockCompact]} accessibilityRole="tablist">
        {tabs.map((tab) => {
          const route = state.routes.find((r) => r.name === tab.name);
          if (!route) return null;
          const focused = state.routes[state.index]?.key === route.key;
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.label}
              onPress={onPress}
              style={[styles.item, compact && styles.itemCompact, focused && styles.itemActive]}>
              <Icon
                name={focused && tab.iconActive ? tab.iconActive : tab.icon}
                size={20}
                color={focused ? colors.primary : colors.textSecondary}
              />
              {focused ? (
                <Text style={styles.label} numberOfLines={1}>
                  {tab.label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    // Sombra para destacar sobre o mapa
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 48,
    minWidth: 48,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
  dockCompact: { gap: 2, padding: 4 },
  itemCompact: { minWidth: 42, paddingHorizontal: 11 },
  itemActive: { backgroundColor: tints.primary, borderWidth: 1, borderColor: colors.primary },
  label: { fontFamily: fonts.displaySemi, fontSize: 13, color: colors.primary, letterSpacing: 0.2 },
});
