/**
 * Datas no fuso do aparelho. Formatação manual (sem depender de Intl) para ser
 * idêntica no Android e no iOS.
 */

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const WEEKDAYS_LONG = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const pad = (n: number) => String(n).padStart(2, '0');

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

/** Fim da semana corrente (domingo 23:59 → início da segunda seguinte). */
export function endOfWeek(d: Date): Date {
  const daysUntilMonday = (8 - d.getDay()) % 7 || 7;
  return addDays(startOfDay(d), daysUntilMonday);
}

export function formatTime(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const h = d.getHours();
  const m = d.getMinutes();
  return m === 0 ? `${h}h` : `${h}h${pad(m)}`;
}

export function formatDayLabel(iso: string | Date, now = new Date()): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const diff = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / 86_400_000);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatWhen(iso: string, now = new Date()): string {
  return `${formatDayLabel(iso, now)} às ${formatTime(iso)}`;
}

export function formatTimeRange(startIso: string, endIso: string): string {
  return `${formatTime(startIso)} – ${formatTime(endIso)}`;
}

export function formatLongDate(iso: string): string {
  const d = new Date(iso);
  return `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

export type AgendaSectionKey = 'today' | 'tomorrow' | 'week' | 'later';

export const SECTION_TITLE: Record<AgendaSectionKey, string> = {
  today: 'Hoje',
  tomorrow: 'Amanhã',
  week: 'Esta semana',
  later: 'Próximos dias',
};

export function sectionFor(iso: string, now = new Date()): AgendaSectionKey {
  const d = new Date(iso);
  const today = startOfDay(now);
  if (d < addDays(today, 1)) return 'today';
  if (d < addDays(today, 2)) return 'tomorrow';
  if (d < endOfWeek(now)) return 'week';
  return 'later';
}

export function groupByAgendaSection<T extends { starts_at: string }>(
  items: T[],
  now = new Date(),
): { key: AgendaSectionKey; title: string; data: T[] }[] {
  const order: AgendaSectionKey[] = ['today', 'tomorrow', 'week', 'later'];
  const buckets = new Map<AgendaSectionKey, T[]>();
  for (const item of items) {
    const key = sectionFor(item.starts_at, now);
    buckets.set(key, [...(buckets.get(key) ?? []), item]);
  }
  return order
    .filter((k) => buckets.has(k))
    .map((k) => ({ key: k, title: SECTION_TITLE[k], data: buckets.get(k)! }));
}

/** Converte data local + hora para ISO com o offset do aparelho (o backend aceita). */
export function toIsoWithOffset(d: Date): string {
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

const MONTHS_LONG = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** "2026-12" do mês atual (horário do aparelho). */
export function currentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Soma meses a "AAAA-MM": shiftMonth("2026-01", -1) = "2025-12". */
export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** "2026-11" → "Novembro / 2026". */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS_LONG[m - 1]} / ${y}`;
}
