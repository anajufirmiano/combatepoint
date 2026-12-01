import { formatAddress, formatDistance, formatExperience, formatPrice } from '@/lib/format';
import { agendaRange, dateRange, regionToBbox } from '@/lib/map';
import { directionUrls } from '@/lib/directions';

describe('formatação', () => {
  it('preço', () => {
    expect(formatPrice('free', null)).toBe('Grátis');
    expect(formatPrice('day_use', 3000)).toBe('Day use R$ 30');
    expect(formatPrice('day_use', 2550)).toBe('Day use R$ 25,50');
  });

  it('distância', () => {
    expect(formatDistance(null)).toBeNull();
    expect(formatDistance(842)).toBe('840 m');
    expect(formatDistance(3420)).toBe('3,4 km');
    expect(formatDistance(23_600)).toBe('24 km');
  });

  it('tempo de prática', () => {
    expect(formatExperience(1)).toBe('1 mês');
    expect(formatExperience(8)).toBe('8 meses');
    expect(formatExperience(30)).toBe('2 anos');
  });

  it('endereço', () => {
    expect(
      formatAddress({ street: 'Rua X', number: '10', neighborhood: 'Botafogo', city: 'Rio de Janeiro', state: 'RJ' }),
    ).toBe('Rua X, 10 · Botafogo · Rio de Janeiro/RJ');
    expect(formatAddress({ street: null, number: null, neighborhood: null, city: 'Niterói', state: 'RJ' })).toBe(
      'Niterói/RJ',
    );
  });
});

describe('mapa e agenda', () => {
  const now = new Date(2026, 11, 2, 10, 0); // quarta

  it('bbox na ordem da API', () => {
    expect(regionToBbox({ latitude: -22.9, longitude: -43.2, latitudeDelta: 0.2, longitudeDelta: 0.4 })).toBe(
      '-43.40000,-23.00000,-43.00000,-22.80000',
    );
  });

  it('atalhos de data do mapa', () => {
    expect(dateRange('next', now)).toEqual({});
    expect(dateRange('today', now)).toEqual({
      date_from: '2026-12-02T10:00:00-03:00',
      date_to: '2026-12-02T23:59:59-03:00',
    });
    expect(dateRange('week', now).date_to).toBe('2026-12-06T23:59:59-03:00');
  });

  it('períodos da agenda', () => {
    expect(agendaRange('tomorrow', now)).toEqual({
      date_from: '2026-12-03T00:00:00-03:00',
      date_to: '2026-12-03T23:59:59-03:00',
    });
    expect(agendaRange('week', now).date_to).toBe('2026-12-06T23:59:59-03:00');
    expect(agendaRange('all', now).date_to).toBe('2027-01-01T23:59:59-03:00');
  });

  it('links de rota', () => {
    const urls = directionUrls({ lat: -22.95, lng: -43.18 });
    expect(urls.google).toBe('https://www.google.com/maps/dir/?api=1&destination=-22.95,-43.18');
    expect(urls.waze).toBe('https://waze.com/ul?ll=-22.95,-43.18&navigate=yes');
  });
});
