import { fireEvent, render, screen } from '@testing-library/react-native';

import type { MapPin } from '@/api/types';
import { Logo, TatameMark } from '@/components/logo';
import { PinMarker, pinFamily } from '@/components/map-marker';
import { FloatingTabBar, type TabSpec } from '@/components/tab-bar';
import { familyOf } from '@/components/tags';
import { colors } from '@/lib/theme';

describe('marca', () => {
  it('logo escreve CombatePoint em caixa mista ao lado do símbolo Tatame', async () => {
    await render(<Logo />);
    expect(screen.getByLabelText('CombatePoint')).toBeTruthy();
    expect(screen.getByText('CombatePoint')).toBeTruthy();
    expect(screen.queryByText('COMBATEPOINT')).toBeNull();
  });

  it('símbolo Tatame renderiza as barras e o ponto central', async () => {
    await render(<TatameMark mono="#000" />);
    expect(screen.getByTestId('tatame-point', { includeHiddenElements: true })).toBeTruthy();
  });

  it('CTA em âmbar com texto escuro (AAA)', () => {
    expect(colors.primary).toBe('#F0B34A');
    expect(colors.onPrimary).toBe('#071113');
    expect(colors.background).toBe('#071113');
  });

  it('MMA conta como trocação; judô como grappling', () => {
    expect(familyOf('hybrid')).toBe('striking');
    expect(familyOf('striking')).toBe('striking');
    expect(familyOf('grappling')).toBe('grappling');
  });
});

describe('pinos do mapa', () => {
  const pin = (cats: ('grappling' | 'striking' | 'hybrid')[]) =>
    ({
      next_occurrence: { modalities: cats.map((c, i) => ({ id: i, slug: c, name: c, category: c })) },
    }) as unknown as MapPin;

  it('família vem da primeira modalidade do próximo treino', () => {
    expect(pinFamily(pin(['grappling', 'striking']))).toBe('grappling');
    expect(pinFamily(pin(['hybrid']))).toBe('striking');
    expect(pinFamily(pin([]))).toBe('grappling');
  });

  it('grappling é círculo, trocação é losango e só o selecionado mostra as barras', async () => {
    const { rerender } = await render(<PinMarker family="grappling" selected={false} />);
    expect(screen.getByTestId('pin-grappling')).toBeTruthy();
    expect(screen.queryByTestId('pin-selection')).toBeNull();
    await rerender(<PinMarker family="striking" selected />);
    expect(screen.getByTestId('pin-striking')).toBeTruthy();
    expect(screen.getByTestId('pin-selection')).toBeTruthy();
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
