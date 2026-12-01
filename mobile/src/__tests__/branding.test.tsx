import { fireEvent, render, screen } from '@testing-library/react-native';

import { Logo } from '@/components/logo';
import { FloatingTabBar, type TabSpec } from '@/components/tab-bar';
import { familyOf } from '@/components/tags';
import { colors } from '@/lib/theme';

describe('marca', () => {
  it('logo escreve COMBATEPOINT com o E em laranja', async () => {
    await render(<Logo />);
    const logo = screen.getByLabelText('CombatePoint');
    expect(logo).toBeTruthy();
    const e = screen.getByText('E');
    expect(e).toHaveStyle({ color: colors.primary });
  });

  it('MMA conta como trocação; judô como grappling', () => {
    expect(familyOf('hybrid')).toBe('striking');
    expect(familyOf('striking')).toBe('striking');
    expect(familyOf('grappling')).toBe('grappling');
  });
});

describe('barra flutuante', () => {
  const tabs: TabSpec[] = [
    { name: 'index', label: 'Mapa', icon: 'map' },
    { name: 'profile', label: 'Perfil', icon: 'person' },
  ];
  const state = {
    index: 0,
    routes: [
      { key: 'index-1', name: 'index' },
      { key: 'dashboard-1', name: 'dashboard' },
      { key: 'profile-1', name: 'profile' },
    ],
  };

  it('mostra só as abas do papel e navega ao tocar', async () => {
    const navigateToTab = jest.fn();
    const emit = jest.fn(() => ({ defaultPrevented: false }));
    await render(
      <FloatingTabBar
        state={state}
        descriptors={{} as never}
        emitter={{ emit } as never}
        navigateToTab={navigateToTab}
        insets={{ top: 0, bottom: 20, left: 0, right: 0 }}
        tabs={tabs}
      />,
    );
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByText('Mapa')).toBeTruthy(); // aba ativa mostra o rótulo
    fireEvent.press(screen.getByLabelText('Perfil'));
    expect(emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'profile-1', canPreventDefault: true });
    expect(navigateToTab).toHaveBeenCalledWith('profile-1');
  });
});
