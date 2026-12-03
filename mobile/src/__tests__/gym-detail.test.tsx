import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking, Share } from 'react-native';

import GymScreen from '@/app/gym/[id]';
import type { Gym, Occurrence } from '@/api/types';
import { splitRules } from '@/components/gym/house-rules';
import { OccurrenceCard } from '@/components/occurrence-card';
import { currentMonthKey, monthLabel, shiftMonth } from '@/lib/dates';
import { gymShareText } from '@/lib/share';

let mockHeaderRight: (() => React.ReactElement) | undefined;
jest.mock('expo-router', () => {
  const { forwardRef, cloneElement } = jest.requireActual('react');
  return {
    Link: forwardRef(({ children }: { children: React.ReactElement }, _ref: unknown) => cloneElement(children)),
    Stack: {
      Screen: ({ options }: { options: { headerRight?: () => React.ReactElement } }) => {
        mockHeaderRight = options.headerRight;
        return null;
      },
    },
    useLocalSearchParams: () => ({ id: 'g1' }),
  };
});
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual('react-native');
  const MapView = ({ children }: { children?: React.ReactNode }) => <View testID="mapview">{children}</View>;
  return { __esModule: true, default: MapView, Marker: () => null, PROVIDER_GOOGLE: 'google' };
});
const mockOpenDirections = jest.fn();
jest.mock('@/lib/directions', () => ({
  ...jest.requireActual('@/lib/directions'),
  openDirections: (...a: unknown[]) => mockOpenDirections(...a),
}));
jest.mock('@/components/photo-gallery', () => {
  const { Text } = jest.requireActual('react-native');
  return { PhotoGallery: ({ title }: { title: string }) => <Text>{title}</Text> };
});
jest.mock('@/stores/session', () => ({
  useSession: (sel: (s: object) => unknown) => sel({ user: { id: 'u1', role: 'athlete' } }),
}));

const mockGym = {
  id: 'g1',
  slug: 'leao-bjj',
  owner_user_id: 'o1',
  is_verified: true,
  head_instructor: 'Prof. Léo',
  visitor_fee: 'paid',
  visitor_fee_cents: 2500,
  visitor_fee_payment: 'pix_before',
  pix_key: 'pix@leao.com',
  name: 'Leão BJJ',
  description: null,
  street: 'Rua Um',
  number: '10',
  complement: null,
  neighborhood: 'Manilha',
  city: 'Itaboraí',
  state: 'RJ',
  postal_code: null,
  location: { lat: -22.74, lng: -42.86 },
  phone: null,
  whatsapp: '21 99999-0000',
  email: null,
  instagram: 'leao.bjj',
  website: null,
  house_rules: '- Unhas cortadas\n- Kimono limpo\n\n1. Chegar 10 min antes',
  logo_url: null,
  cover_url: 'https://cdn.test/capa.jpg',
  modalities: [{ id: 1, slug: 'bjj', name: 'Jiu-Jitsu', category: 'grappling' }],
} as unknown as Gym;

const mockOcc = {
  id: 'o1',
  event_id: 'e1',
  starts_at: '2026-12-05T07:30:00-03:00',
  ends_at: '2026-12-05T09:00:00-03:00',
  status: 'scheduled',
  is_exception: false,
  cancel_reason: null,
  confirmed_count: 3,
  title: 'Open Mat de Sábado',
  training_type: 'open_mat',
  level: 'all_levels',
  access_mode: 'open',
  price_type: 'free',
  price_cents: null,
  capacity: null,
  is_recurring: true,
  modalities: [{ id: 1, slug: 'bjj', name: 'Jiu-Jitsu', category: 'grappling' }],
  gym: { id: 'g1', name: 'Leão BJJ', slug: 'leao-bjj', neighborhood: 'Manilha', city: 'Itaboraí', location: mockGym.location },
  location: mockGym.location,
  timezone: 'America/Sao_Paulo',
  distance_m: null,
} as unknown as Occurrence;

const mockOk = (data: unknown) => ({ data, isPending: false, isError: false, refetch: jest.fn() });
jest.mock('@/api/queries', () => ({
  useGym: () => mockOk(mockGym),
  useOccurrenceSearch: () => mockOk([mockOcc]),
  useFavorites: () => mockOk([]),
  useToggleFavorite: () => ({ mutate: jest.fn(), isPending: false }),
}));

beforeEach(() => jest.clearAllMocks());

describe('detalhes da academia', () => {
  it('mostra capa, mini-mapa com endereço e abre a rota ao tocar', async () => {
    await render(<GymScreen />);
    expect(screen.getByLabelText('Foto de capa de Leão BJJ')).toBeTruthy();
    expect(screen.getByTestId('mapview')).toBeTruthy();
    const card = screen.getByRole('button', { name: /^Abrir rota até Rua Um, 10/ });
    await fireEvent.press(card);
    expect(mockOpenDirections).toHaveBeenCalledWith(mockGym.location);
    expect(screen.queryByRole('button', { name: 'Abrir rota' })).toBeNull();
  });

  it('Instagram em chip com @usuario', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<GymScreen />);
    await fireEvent.press(screen.getByRole('link', { name: 'Instagram @leao.bjj' }));
    expect(open).toHaveBeenCalledWith('https://instagram.com/leao.bjj');
    expect(screen.getByText('@leao.bjj')).toBeTruthy();
  });

  it('regras da casa em card próprio, uma por linha', async () => {
    await render(<GymScreen />);
    const rules = screen.getByTestId('house-rules');
    expect(within(rules).getByText('Regras da casa')).toBeTruthy();
    expect(within(rules).getByText('Kimono limpo')).toBeTruthy();
    expect(within(rules).getByText('Chegar 10 min antes')).toBeTruthy();
  });

  it('próximos treinos com ação clara e galeria do tatame', async () => {
    await render(<GymScreen />);
    expect(screen.getByText('Ver treino e confirmar presença')).toBeTruthy();
    expect(screen.getByText('Fotos do tatame')).toBeTruthy();
  });

  it('mostra selo verificado, professor e taxa de visitante com Pix', async () => {
    await render(<GymScreen />);
    expect(screen.getByLabelText('Academia Verificada')).toBeTruthy();
    expect(screen.getByText('Prof. Léo')).toBeTruthy();
    expect(screen.getByText('Taxa de visitante')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copiar chave Pix' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'WhatsApp' })).toBeTruthy();
  });

  it('compartilha pelo menu nativo', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await render(<GymScreen />);
    await render(mockHeaderRight!());
    await fireEvent.press(screen.getByRole('button', { name: 'Compartilhar academia' }));
    const { message } = share.mock.calls[0][0] as { message: string };
    expect(message).toContain('Leão BJJ no CombatePoint');
    expect(message).toContain('Instagram: https://instagram.com/leao.bjj');
    expect(message).toContain('google.com/maps/dir');
  });
});

describe('card de treino', () => {
  it('horário numa linha só e sem encolher', async () => {
    await render(<OccurrenceCard occurrence={mockOcc} cta="Ver treino" />);
    const time = screen.getByText('7h30');
    expect(time.props.numberOfLines).toBe(1);
    expect(screen.getByText('Ver treino')).toBeTruthy();
  });
});

describe('utilitários', () => {
  it('regras viram lista', () => {
    expect(splitRules('- A\n• B\n\n2) C')).toEqual(['A', 'B', 'C']);
  });

  it('navega entre meses', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(monthLabel('2026-03')).toBe('Março / 2026');
    expect(currentMonthKey(new Date(2026, 10, 15))).toBe('2026-11');
  });

  it('texto de compartilhar traz o próximo treino', () => {
    expect(gymShareText(mockGym, mockOcc)).toContain('Próximo treino: Open Mat de Sábado');
  });
});
