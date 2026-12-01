import { NativeTabs } from 'expo-router/native-tabs';

import { TAB_ICONS } from '@/components/icon';
import { colors } from '@/lib/theme';
import { useSession } from '@/stores/session';

/**
 * Um único grupo de abas para os dois perfis: as abas que não são do perfil
 * logado ficam escondidas (e inacessíveis).
 */
export default function TabsLayout() {
  const isGym = useSession((s) => s.user?.role === 'gym');

  return (
    <NativeTabs
      tintColor={colors.accent}
      backgroundColor={colors.background}
      iconColor={{ default: colors.textFaint, selected: colors.accent }}
      labelStyle={{ default: { color: colors.textMuted }, selected: { color: colors.accent } }}>
      <NativeTabs.Trigger name="dashboard" hidden={!isGym}>
        <NativeTabs.Trigger.Icon sf={TAB_ICONS.dashboard.ios} md={TAB_ICONS.dashboard.android} />
        <NativeTabs.Trigger.Label>Painel</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={TAB_ICONS.map.ios} md={TAB_ICONS.map.android} />
        <NativeTabs.Trigger.Label>Mapa</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="agenda">
        <NativeTabs.Trigger.Icon sf={TAB_ICONS.calendar.ios} md={TAB_ICONS.calendar.android} />
        <NativeTabs.Trigger.Label>Agenda</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="trainings" hidden={isGym}>
        <NativeTabs.Trigger.Icon sf={TAB_ICONS.fight.ios} md={TAB_ICONS.fight.android} />
        <NativeTabs.Trigger.Label>Meus treinos</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="favorites" hidden={isGym}>
        <NativeTabs.Trigger.Icon
          sf={{ default: TAB_ICONS.heart.ios, selected: TAB_ICONS.heartFill.ios }}
          md={{ default: TAB_ICONS.heart.android, selected: TAB_ICONS.heartFill.android }}
        />
        <NativeTabs.Trigger.Label>Favoritos</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf={TAB_ICONS.person.ios} md={TAB_ICONS.person.android} />
        <NativeTabs.Trigger.Label>Perfil</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
