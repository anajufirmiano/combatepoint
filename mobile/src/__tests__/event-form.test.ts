import type { EventOut } from '@/api/types';
import { parseCheckinPayload, checkinWindowOpen } from '@/lib/checkin';
import {
  defaultForm,
  formFromEvent,
  reaisToCents,
  toCreatePayload,
  toUpdatePayload,
  validateStep,
  weekdayOf,
} from '@/lib/event-form';

const now = new Date(2026, 11, 2, 10, 0); // quarta

describe('formulário de treino', () => {
  it('padrão: próximo sábado às 15h, 2h, grátis e aberto', () => {
    const f = defaultForm(now);
    expect(f.start).toEqual(new Date(2026, 11, 5, 15, 0));
    expect(f.by_weekday).toEqual(['SA']);
    expect(weekdayOf(new Date(2026, 11, 6))).toBe('SU');
    expect(f.access_mode).toBe('open');
  });

  it('valida cada passo', () => {
    const f = defaultForm(now);
    expect(validateStep(0, f, now)).toMatch(/nome/);
    expect(validateStep(0, { ...f, title: 'Open Mat' }, now)).toMatch(/modalidade/);
    expect(validateStep(0, { ...f, title: 'Open Mat', modality_ids: [1] }, now)).toBeNull();
    expect(validateStep(1, { ...f, start: new Date(2026, 11, 1) }, now)).toMatch(/futuro/);
    expect(validateStep(1, { ...f, repeat: true, by_weekday: [] }, now)).toMatch(/dias/);
    expect(validateStep(2, { ...f, use_gym_location: false, location: null }, now)).toMatch(/mapa/);
    expect(validateStep(3, { ...f, price_type: 'day_use', price: '' }, now)).toMatch(/valor/);
    expect(validateStep(3, { ...f, capacity: '0' }, now)).toMatch(/Vagas/);
    expect(validateStep(3, { ...f, price_type: 'day_use', price: '30', capacity: '20' }, now)).toBeNull();
  });

  it('valor em reais vira centavos', () => {
    expect(reaisToCents('30')).toBe(3000);
    expect(reaisToCents('25,50')).toBe(2550);
    expect(reaisToCents('1.250,00')).toBe(125000);
    expect(reaisToCents('0')).toBeNull();
    expect(reaisToCents('abc')).toBeNull();
  });

  it('ponto é decimal com 1 ou 2 casas e milhar em grupos de 3', () => {
    expect(reaisToCents('25.50')).toBe(2550);
    expect(reaisToCents('25.5')).toBe(2550);
    expect(reaisToCents('1000.50')).toBe(100050);
    expect(reaisToCents('1.000')).toBe(100000);
    expect(reaisToCents('1.000,50')).toBe(100050);
    expect(reaisToCents(' 25,5 ')).toBe(2550);
  });

  it.each(['', '1,000.50', '1,000', '1.2.3', '10.00,5', '25,505', '0,001', '0,00', '-5', '1e3', '0x10', 'Infinity'])(
    'valor ambíguo ou inválido é recusado: "%s"',
    (text) => expect(reaisToCents(text)).toBeNull(),
  );

  it('monta o payload de criação', () => {
    const f = {
      ...defaultForm(now),
      title: '  Open Mat  ',
      modality_ids: [1, 2],
      repeat: true,
      by_weekday: ['SA' as const, 'WE' as const],
      until: new Date(2027, 2, 31),
      price_type: 'day_use' as const,
      price: '30',
      capacity: '25',
      equipment: [{ equipment_id: 2, is_required: true }],
    };
    expect(toCreatePayload(f, true)).toMatchObject({
      title: 'Open Mat',
      start_date: '2026-12-05',
      start_time: '15:00',
      duration_minutes: 120,
      recurrence: { freq: 'weekly', interval: 1, by_weekday: ['SA', 'WE'], until: '2027-03-31' },
      location: null,
      price_cents: 3000,
      capacity: 25,
      publish: true,
    });
    expect(toCreatePayload({ ...f, price_type: 'free' }, false).price_cents).toBeNull();
  });

  const event = {
    id: 'e1',
    title: 'Open Mat',
    description: null,
    training_type: 'open_mat',
    level: 'all_levels',
    access_mode: 'open',
    price_type: 'free',
    price_cents: null,
    capacity: null,
    safety_notes: null,
    modalities: [{ id: 1, slug: 'jj', name: 'Jiu-Jitsu', category: 'grappling' }],
    equipment: [{ item: { id: 2, slug: 'kimono', name: 'Kimono' }, is_required: true }],
    location: { lat: -22.9, lng: -43.1 },
    address_override: null,
    timezone: 'America/Sao_Paulo',
    start_date: '2026-12-05',
    start_time: '15:00:00',
    duration_minutes: 120,
    recurrence: { freq: 'weekly', interval: 1, by_weekday: ['SA'], until: null },
    status: 'published',
    published_at: null,
    gym: { id: 'g1', name: 'G', slug: 'g', neighborhood: null, city: 'Rio', location: { lat: -22.9, lng: -43.1 } },
    upcoming_occurrences: [],
  } as unknown as EventOut;

  it('lê um treino existente para edição', () => {
    const f = formFromEvent(event);
    expect(f.start).toEqual(new Date(2026, 11, 5, 15, 0));
    expect(f.repeat).toBe(true);
    expect(f.use_gym_location).toBe(true);
    expect(f.equipment).toEqual([{ equipment_id: 2, is_required: true }]);
  });

  it('série já iniciada pode ser editada sem mudar o dia de início', () => {
    const later = new Date(2026, 11, 23, 12, 0);
    const original = formFromEvent(event);
    const check = (patch: Partial<typeof original>) => validateStep(1, { ...original, ...patch }, later, original);
    expect(check({})).toBeNull();
    expect(check({ start: new Date(2026, 11, 5, 16, 30) })).toBeNull(); // só o horário
    expect(check({ by_weekday: ['SA', 'WE'] })).toBeNull();
    expect(check({ start: new Date(2026, 11, 12, 15, 0) })).toMatch(/futuro/); // outro dia passado
    expect(check({ repeat: false })).toMatch(/futuro/);
    expect(check({ by_weekday: [] })).toMatch(/dias/);
  });

  it('criar no passado e editar treino único que já passou seguem bloqueados', () => {
    const later = new Date(2026, 11, 23, 12, 0);
    const series = formFromEvent(event);
    const single = { ...series, repeat: false };
    expect(validateStep(1, series, later)).toMatch(/futuro/);
    expect(validateStep(1, single, later, single)).toMatch(/futuro/);
    expect(validateStep(1, series, later, single)).toMatch(/futuro/);
  });

  it('na edição, só manda horário e local se mudaram', () => {
    const original = formFromEvent(event);
    const same = toUpdatePayload({ ...original, title: 'Novo nome' }, original);
    expect(same.title).toBe('Novo nome');
    expect(same).not.toHaveProperty('start_date');
    expect(same).not.toHaveProperty('location');
    expect(same.clear_recurrence).toBe(false);

    const noRepeat = toUpdatePayload({ ...original, repeat: false }, original);
    expect(noRepeat.clear_recurrence).toBe(true);
    expect(noRepeat.start_date).toBe('2026-12-05');

    const moved = toUpdatePayload({ ...original, use_gym_location: false, location: { lat: 1, lng: 2 } }, original);
    expect(moved.location).toEqual({ lat: 1, lng: 2 });
  });
});

describe('check-in', () => {
  it('lê o QR e o código digitado', () => {
    const id = '3f2b8a7e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
    expect(parseCheckinPayload(`combatspot://checkin/${id}?code=Ab-_9xYz12Q`)).toEqual({ occurrenceId: id, code: 'Ab-_9xYz12Q' });
    expect(parseCheckinPayload(' Ab-_9xYz12Q ')).toEqual({ occurrenceId: null, code: 'Ab-_9xYz12Q' });
    expect(parseCheckinPayload('https://exemplo.com')).toBeNull();
  });

  it('janela abre 30 min antes e fecha no fim', () => {
    const start = '2026-12-02T19:00:00-03:00';
    const end = '2026-12-02T21:00:00-03:00';
    expect(checkinWindowOpen(start, end, new Date('2026-12-02T18:20:00-03:00').getTime())).toBe(false);
    expect(checkinWindowOpen(start, end, new Date('2026-12-02T18:31:00-03:00').getTime())).toBe(true);
    expect(checkinWindowOpen(start, end, new Date('2026-12-02T21:01:00-03:00').getTime())).toBe(false);
  });
});
