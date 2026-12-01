import {
  endOfWeek,
  formatDayLabel,
  formatTime,
  formatTimeRange,
  groupByAgendaSection,
  sectionFor,
  toIsoWithOffset,
} from '@/lib/dates';

// Os testes rodam com TZ=America/Sao_Paulo (ver script "test").
const now = new Date(2026, 11, 2, 10, 0); // quarta, 2 dez 2026, 10h

describe('datas', () => {
  it('formata horas no estilo brasileiro', () => {
    expect(formatTime(new Date(2026, 11, 2, 19, 0))).toBe('19h');
    expect(formatTime(new Date(2026, 11, 2, 7, 30))).toBe('7h30');
    expect(formatTimeRange('2026-12-02T19:00:00-03:00', '2026-12-02T20:30:00-03:00')).toBe('19h – 20h30');
  });

  it('chama hoje, amanhã e os outros dias pelo nome', () => {
    expect(formatDayLabel(new Date(2026, 11, 2, 23, 0), now)).toBe('Hoje');
    expect(formatDayLabel(new Date(2026, 11, 3, 6, 0), now)).toBe('Amanhã');
    expect(formatDayLabel(new Date(2026, 11, 5, 9, 0), now)).toBe('sáb, 5 dez');
  });

  it('fim de semana é o início da próxima segunda', () => {
    expect(endOfWeek(now)).toEqual(new Date(2026, 11, 7));
    // Na segunda, a semana vai até a segunda seguinte
    expect(endOfWeek(new Date(2026, 11, 7, 8))).toEqual(new Date(2026, 11, 14));
    // No domingo, termina no dia seguinte
    expect(endOfWeek(new Date(2026, 11, 6, 8))).toEqual(new Date(2026, 11, 7));
  });

  it('separa a agenda em seções', () => {
    expect(sectionFor(new Date(2026, 11, 2, 20).toISOString(), now)).toBe('today');
    expect(sectionFor(new Date(2026, 11, 3, 8).toISOString(), now)).toBe('tomorrow');
    expect(sectionFor(new Date(2026, 11, 6, 8).toISOString(), now)).toBe('week');
    expect(sectionFor(new Date(2026, 11, 7, 8).toISOString(), now)).toBe('later');

    const items = [
      { id: 'c', starts_at: new Date(2026, 11, 9, 8).toISOString() },
      { id: 'a', starts_at: new Date(2026, 11, 2, 19).toISOString() },
      { id: 'b', starts_at: new Date(2026, 11, 3, 19).toISOString() },
    ];
    const sections = groupByAgendaSection(items, now);
    expect(sections.map((s) => [s.title, s.data.map((i) => i.id)])).toEqual([
      ['Hoje', ['a']],
      ['Amanhã', ['b']],
      ['Próximos dias', ['c']],
    ]);
  });

  it('gera ISO com o offset do aparelho', () => {
    expect(toIsoWithOffset(new Date(2026, 11, 2, 19, 5, 0))).toBe('2026-12-02T19:05:00-03:00');
  });
});
