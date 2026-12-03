import { Tabs } from 'expo-router/js-tabs';

import { FloatingTabBar, type TabSpec } from '@/components/tab-bar';
import { colors } from '@/lib/theme';
import { useSession } from '@/stores/session';

// Favoritas viraram um filtro dentro de Academias.
const ATHLETE_TABS: TabSpec[] = [
  { name: 'index', label: 'Mapa', icon: 'map' },
  { name: 'agenda', label: 'Agenda', icon: 'calendar' },
  { name: 'academias', label: 'Academias', icon: 'gym' },
  { name: 'ranking', label: 'Ranking', icon: 'trophy' },
  { name: 'trainings', label: 'Treinos', icon: 'fight' },
  { name: 'profile', label: 'Perfil', icon: 'person' },
];

const GYM_TABS: TabSpec[] = [
  { name: 'dashboard', label: 'Painel', icon: 'dashboard' },
  { name: 'index', label: 'Mapa', icon: 'map' },
  { name: 'agenda', label: 'Agenda', icon: 'calendar' },
  { name: 'academias', label: 'Academias', icon: 'gym' },
  { name: 'ranking', label: 'Ranking', icon: 'trophy' },
  { name: 'profile', label: 'Perfil', icon: 'person' },
];

/**
 * Um único grupo de abas para os dois perfis. As abas que não são do papel
 * logado recebem href: null (inacessíveis) e não aparecem na barra.
 */
export default function TabsLayout() {
  const isGym = useSession((s) => s.user?.role === 'gym');
  const tabs = isGym ? GYM_TABS : ATHLETE_TABS;
  const visible = new Set(tabs.map((t) => t.name));
  const hide = (name: string) => (visible.has(name) ? {} : { href: null });

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} tabs={tabs} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}>
      <Tabs.Screen name="dashboard" options={hide('dashboard')} />
      <Tabs.Screen name="index" />
      <Tabs.Screen name="agenda" />
      <Tabs.Screen name="academias" />
      <Tabs.Screen name="ranking" />
      <Tabs.Screen name="trainings" options={hide('trainings')} />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
