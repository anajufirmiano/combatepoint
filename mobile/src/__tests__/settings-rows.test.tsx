import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import Settings from '@/app/settings';
import { OccurrenceCard } from '@/components/occurrence-card';
import type { Occurrence } from '@/api/types';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('@/lib/sign-out', () => ({ signOutAndUnregister: jest.fn() }));
jest.mock('@/stores/session', () => ({
  useSession: (sel: (s: object) => unknown) =>
    sel({ user: { id: 'u1', role: 'athlete', full_name: 'Rafa', email: 'rafa@example.com', home_gym_name: null } }),
}));

beforeEach(() => mockPush.mockClear());

describe('linhas de Configurações', () => {
  it('ícone, texto e seta ficam na mesma linha, com a seta fixa à direita', async () => {
    await render(<Settings />);
    for (const label of ['Academia que frequenta', 'Áreas de alerta', 'Caixa de avisos', 'Bloqueados', 'Excluir conta']) {
      const row = screen.getByRole('button', { name: label });
      const style = StyleSheet.flatten(row.props.style);
      expect(style).toMatchObject({ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' });
      const text = within(row).getByTestId('settings-row-text');
      expect(StyleSheet.flatten(text.props.style)).toMatchObject({ flex: 1, paddingRight: 12 });
      expect(StyleSheet.flatten(within(row).getByTestId('settings-chevron').props.style)).toMatchObject({ flexShrink: 0 });
    }
  });

  it('tocar na linha abre a tela certa', async () => {
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: 'Excluir conta' }));
    expect(mockPush).toHaveBeenCalledWith('/settings/delete-account');
  });

  it('Termos e Privacidade não têm seta (abrem o navegador)', async () => {
    await render(<Settings />);
    expect(within(screen.getByRole('button', { name: 'Termos de Uso' })).queryByTestId('settings-chevron')).toBeNull();
  });
});

it('card de treino mantém o layout em linha (o estilo em função não se perde)', async () => {
  const o = {
    id: 'o1', title: 'Open Mat', starts_at: '2030-03-01T19:00:00-03:00', ends_at: '2030-03-01T20:30:00-03:00',
    status: 'scheduled', confirmed_count: 0, capacity: null, training_type: 'open_mat', level: 'all_levels',
    access_mode: 'open', price_type: 'free', price_cents: null, modalities: [], distance_m: null,
    gym: { id: 'g1', name: 'Copa Fight', neighborhood: 'Copacabana', city: 'Rio' },
  } as unknown as Occurrence;
  await render(<OccurrenceCard occurrence={o} />);
  const card = screen.getByRole('button', { name: /Open Mat/ });
  expect(Object.keys(StyleSheet.flatten(card.props.style) ?? {}).length).toBeGreaterThan(0);
  await fireEvent.press(card);
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/occurrence/[id]', params: { id: 'o1' } });
});
