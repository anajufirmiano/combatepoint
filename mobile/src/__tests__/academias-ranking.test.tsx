import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking } from 'react-native';

import Academias from '@/app/(tabs)/academias';
import Agenda from '@/app/(tabs)/agenda';
import Profile from '@/app/(tabs)/profile';
import Ranking from '@/app/(tabs)/ranking';
import Settings from '@/app/settings/index';
import { formatPlace, instagramUrl } from '@/lib/format';

const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { forwardRef, cloneElement } = jest.requireActual('react');
  return {
    Link: forwardRef(({ children }: { children: React.ReactElement }, _ref: unknown) => cloneElement(children)),
    router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn() },
    useRouter: () => ({ push: (...a: unknown[]) => mockPush(...a) }),
  };
});
jest.mock('@/components/screen', () => {
  const { View, Text } = jest.requireActual('react-native');
  return {
    TabScreen: ({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) => (
      <View>
        <Text>{title}</Text>
        {right}
        {children}
      </View>
    ),
  };
});
const mockLocation = { location: { lat: -22.9, lng: -43.1 }, granted: true, ready: true };
jest.mock('@/hooks/use-location', () => ({
  useCurrentLocation: () => mockLocation,
}));
let mockRole: 'athlete' | 'gym' = 'athlete';
jest.mock('@/stores/session', () => ({
  useSession: (sel: (s: object) => unknown) =>
    sel({
      user: {
        id: 'u1',
        email: 'ana@example.com',
        full_name: 'Ana Júlia',
        role: mockRole,
        profile_completed: true,
        home_gym_id: 'g1',
        home_gym_name: 'Leão BJJ',
      },
    }),
}));
jest.mock('@/lib/sign-out', () => ({ signOutAndUnregister: jest.fn() }));

const GYMS = [
  {
    id: 'g1',
    name: 'Leão BJJ',
    slug: 'leao-bjj',
    neighborhood: 'Manilha',
    city: 'Itaboraí',
    state: 'RJ',
    location: { lat: -22.7, lng: -42.8 },
    instagram: 'leao.bjj',
    modalities: [{ id: 1, slug: 'bjj', name: 'Jiu-Jitsu', category: 'grappling' }],
    distance_m: 1500,
    open_mat_today: true,
    next_occurrence_at: null,
  },
  {
    id: 'g2',
    name: 'Team Icaraí',
    slug: 'team-icarai',
    neighborhood: 'Icaraí',
    city: 'Niterói',
    state: 'RJ',
    location: { lat: -22.9, lng: -43.1 },
    instagram: null,
    modalities: [{ id: 5, slug: 'muay-thai', name: 'Muay Thai', category: 'striking' }],
    distance_m: 300,
    open_mat_today: false,
    next_occurrence_at: null,
  },
];
const mockDirectory = jest.fn();
const athleteRanking = {
  period: 'month',
  entries: [
    { position: 1, athlete_id: 'a1', name: 'Bia Souza', home_gym_name: 'Team Icaraí', trainings: 4, distinct_gyms: 2, points: 45 },
    { position: 2, athlete_id: 'u1', name: 'Ana Júlia', home_gym_name: 'Leão BJJ', trainings: 3, distinct_gyms: 1, points: 30 },
  ],
  me: { position: 2, athlete_id: 'u1', name: 'Ana Júlia', home_gym_name: 'Leão BJJ', trainings: 3, distinct_gyms: 1, points: 30 },
};
const gymRanking = {
  period: 'all',
  entries: [
    { position: 1, gym_id: 'g1', name: 'Leão BJJ', neighborhood: 'Manilha', city: 'Itaboraí', open_mats_held: 3, checkins_received: 12, points: 120 },
  ],
  me: null,
};
const mockAthleteRanking = jest.fn();
const mockGymRanking = jest.fn();
const mockAttendances = jest.fn();
const result = (data: unknown) => ({ data, isPending: false, isError: false, isRefetching: false, refetch: jest.fn() });
jest.mock('@/api/queries', () => ({
  useGymDirectory: (q: unknown, enabled: boolean) => {
    mockDirectory(q, enabled);
    return result(GYMS);
  },
  useAthleteRanking: (period: string, enabled: boolean) => {
    mockAthleteRanking(period, enabled);
    return result(athleteRanking);
  },
  useUnreadCount: () => ({ data: 0 }),
  useAthleteProfile: () => result(null),
  useMyGyms: () => result([]),
  useOccurrenceSearch: () => result([]),
  useMyAttendances: (scope: string) => {
    mockAttendances(scope);
    return result([]);
  },
  useGymRanking: (period: string, enabled: boolean) => {
    mockGymRanking(period, enabled);
    return result(gymRanking);
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockRole = 'athlete';
});

describe('aba Academias', () => {
  it('mostra cards com bairro/cidade, modalidades, Open Mat Hoje e Instagram', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<Academias />);
    const leao = screen.getByTestId('gym-card-g1');
    expect(within(leao).getByText('Manilha · Itaboraí')).toBeTruthy();
    expect(within(leao).getByText('Jiu-Jitsu')).toBeTruthy();
    expect(within(leao).getByLabelText('Open Mat Hoje')).toBeTruthy();
    expect(within(screen.getByTestId('gym-card-g2')).queryByLabelText('Open Mat Hoje')).toBeNull();
    await fireEvent.press(within(leao).getByRole('link', { name: 'Instagram @leao.bjj' }));
    expect(open).toHaveBeenCalledWith('https://instagram.com/leao.bjj');
  });

  it('busca por texto e alterna proximidade, A–Z e favoritas', async () => {
    jest.useFakeTimers();
    await render(<Academias />);
    expect(mockDirectory).toHaveBeenLastCalledWith(
      expect.objectContaining({ sort: 'distance', lat: -22.9, lng: -43.1 }),
      true,
    );
    await fireEvent.changeText(screen.getByLabelText('Buscar academias'), 'Itaboraí');
    await jest.advanceTimersByTimeAsync(350);
    expect(mockDirectory).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'Itaboraí' }), true);
    await fireEvent.press(screen.getByRole('button', { name: 'A–Z' }));
    const byName = mockDirectory.mock.lastCall![0];
    expect(byName.sort).toBe('name');
    expect(byName.lat).toBeUndefined();
    await fireEvent.press(screen.getByRole('button', { name: 'Favoritas' }));
    expect(mockDirectory).toHaveBeenLastCalledWith(expect.objectContaining({ favorites: true }), true);
    jest.useRealTimers();
  });

  it('academia não vê o filtro de favoritas', async () => {
    mockRole = 'gym';
    await render(<Academias />);
    expect(screen.queryByRole('button', { name: 'Favoritas' })).toBeNull();
  });
});

describe('aba Ranking', () => {
  it('lista atletas com posição, academia de origem, treinos e a minha posição', async () => {
    await render(<Ranking />);
    expect(mockAthleteRanking).toHaveBeenLastCalledWith('month', true);
    expect(screen.getByLabelText('Sua posição: 2º, 30 pontos')).toBeTruthy();
    const bia = screen.getByTestId('rank-a1');
    expect(within(bia).getByText('Bia Souza')).toBeTruthy();
    expect(within(bia).getByText('Team Icaraí')).toBeTruthy();
    expect(within(bia).getByText('4 treinos · 2 academias')).toBeTruthy();
    expect(within(bia).getByText('45')).toBeTruthy();
  });

  it('alterna para academias e período geral', async () => {
    await render(<Ranking />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Academias' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Geral' }));
    expect(mockGymRanking).toHaveBeenLastCalledWith('all', true);
    const leao = screen.getByTestId('rank-g1');
    expect(within(leao).getByText('3 open mats · 12 check-ins')).toBeTruthy();
    expect(screen.getByText(/20 pts por open mat realizado/)).toBeTruthy();
  });
});

describe('configurações', () => {
  it('agrupa tudo em três cartões com títulos', async () => {
    await render(<Settings />);
    for (const title of ['Perfil', 'Localização e notificações', 'Segurança e conta']) {
      expect(screen.getByRole('header', { name: title })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Academia que frequenta' })).toBeTruthy();
    expect(screen.getByText('Leão BJJ')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sair da conta' })).toBeTruthy();
    // a ação principal do cartão é um botão de largura total, não uma linha colada na borda
    await fireEvent.press(screen.getByRole('button', { name: 'Editar perfil' }));
    expect(mockPush).toHaveBeenCalledWith('/settings/profile');
  });

  it('academia vê o cartão Academia sem áreas de alerta', async () => {
    mockRole = 'gym';
    await render(<Settings />);
    expect(screen.getByRole('header', { name: 'Academia' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Áreas de alerta' })).toBeNull();
  });
});

describe('navegação com 5 abas', () => {
  it('Perfil abre as Configurações pela engrenagem do cabeçalho', async () => {
    await render(<Profile />);
    expect(screen.queryByText('Configurações')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Configurações' }));
    expect(mockPush).toHaveBeenCalledWith('/settings');
  });

  it('Agenda do atleta tem Treinos abertos e Meus treinos', async () => {
    await render(<Agenda />);
    expect(screen.getByRole('tab', { name: 'Treinos abertos', selected: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Meus treinos' }));
    expect(mockAttendances).toHaveBeenLastCalledWith('upcoming');
    expect(screen.getByRole('button', { name: 'Próximos' })).toBeTruthy();
  });
});

describe('formatação', () => {
  it('monta link do Instagram e local', () => {
    expect(instagramUrl('@leao')).toBe('https://instagram.com/leao');
    expect(formatPlace({ neighborhood: null, city: 'Niterói' })).toBe('Niterói');
  });
});
