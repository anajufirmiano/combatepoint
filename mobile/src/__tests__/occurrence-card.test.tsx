import { render, screen } from '@testing-library/react-native';

import type { Occurrence } from '@/api/types';
import { OccurrenceCard } from '@/components/occurrence-card';

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const base: Occurrence = {
  id: 'o1',
  event_id: 'e1',
  starts_at: '2030-03-01T19:00:00-03:00',
  ends_at: '2030-03-01T20:30:00-03:00',
  status: 'scheduled',
  is_exception: false,
  cancel_reason: null,
  confirmed_count: 4,
  title: 'Open Mat de sexta',
  training_type: 'open_mat',
  level: 'all_levels',
  access_mode: 'open',
  price_type: 'free',
  price_cents: null,
  capacity: null,
  is_recurring: true,
  modalities: [{ id: 1, slug: 'jiu-jitsu', name: 'Jiu-Jitsu', category: 'grappling' }],
  gym: {
    id: 'g1',
    name: 'Academia Leão',
    is_verified: false,
    slug: 'academia-leao',
    neighborhood: 'Botafogo',
    city: 'Rio de Janeiro',
    location: { lat: -22.95, lng: -43.18 },
  },
  location: { lat: -22.95, lng: -43.18 },
  timezone: 'America/Sao_Paulo',
  distance_m: 1500,
};

describe('OccurrenceCard', () => {
  it('mostra treino, academia, distância, horário e selos', async () => {
    await render(<OccurrenceCard occurrence={base} />);
    expect(screen.getByText('Open Mat de sexta')).toBeTruthy();
    expect(screen.getByText('Academia Leão · Botafogo')).toBeTruthy();
    expect(screen.getByText('1,5 km')).toBeTruthy();
    expect(screen.getByText('Open Mat · Todos os níveis')).toBeTruthy();
    expect(screen.getByText('Jiu-Jitsu')).toBeTruthy();
    expect(screen.getByText('Entrada gratuita')).toBeTruthy();
    expect(screen.getByText('19h')).toBeTruthy();
    expect(screen.getByText('até 20h30')).toBeTruthy();
    expect(screen.queryByText('Acontecendo hoje')).toBeNull();
  });

  it('destaca treino de hoje', async () => {
    const start = new Date(Date.now() + 60 * 60 * 1000);
    if (start.getDate() !== new Date().getDate()) return; // perto da meia-noite não há "hoje" seguro
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    await render(<OccurrenceCard occurrence={{ ...base, starts_at: start.toISOString(), ends_at: end.toISOString() }} />);
    expect(screen.getByText('Acontecendo hoje')).toBeTruthy();
  });

  it('avisa quando é com aprovação, lotado ou cancelado', async () => {
    await render(
      <OccurrenceCard
        occurrence={{ ...base, access_mode: 'approval_required', capacity: 4, status: 'cancelled', price_type: 'day_use', price_cents: 3000 }}
      />,
    );
    expect(screen.getByText('Sob aprovação')).toBeTruthy();
    expect(screen.getByText('Cancelado')).toBeTruthy();
    // Cancelado já diz tudo: não mostra "Lotado" junto
    expect(screen.queryByText('Lotado')).toBeNull();
    expect(screen.getByText('Day use R$ 30')).toBeTruthy();
  });

  it('avisa quando está lotado', async () => {
    await render(<OccurrenceCard occurrence={{ ...base, capacity: 4 }} />);
    expect(screen.getByText('Lotado')).toBeTruthy();
  });
});
