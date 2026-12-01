import type { SearchQuery } from '@/api/queries';

import { addDays, endOfWeek, startOfDay, toIsoWithOffset } from './dates';

function endOfDay(d: Date): Date {
  const e = new Date(d);
  e.setHours(23, 59, 59, 0);
  return e;
}

/** Domingo 23:59:59 (endOfWeek devolve o início da segunda seguinte). */
function lastSecondOfWeek(d: Date): Date {
  return new Date(endOfWeek(d).getTime() - 1000);
}

export type When = 'next' | 'today' | 'week';

type RegionLike = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };

/** Intervalo de datas dos atalhos do mapa (no fuso do aparelho). */
export function dateRange(when: When, now = new Date()): Pick<SearchQuery, 'date_from' | 'date_to'> {
  if (when === 'next') return {};
  const end = when === 'today' ? endOfDay(now) : lastSecondOfWeek(now);
  return { date_from: toIsoWithOffset(now), date_to: toIsoWithOffset(end) };
}

/** Área visível do mapa no formato da API: min_lng,min_lat,max_lng,max_lat. */
export function regionToBbox(r: RegionLike): string {
  const minLng = r.longitude - r.longitudeDelta / 2;
  const maxLng = r.longitude + r.longitudeDelta / 2;
  const minLat = r.latitude - r.latitudeDelta / 2;
  const maxLat = r.latitude + r.latitudeDelta / 2;
  return [minLng, minLat, maxLng, maxLat].map((n) => n.toFixed(5)).join(',');
}

export const DEVICE_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Períodos da agenda. */
export type AgendaRange = 'today' | 'tomorrow' | 'week' | 'all';

export const AGENDA_RANGE_LABEL: Record<AgendaRange, string> = {
  today: 'Hoje',
  tomorrow: 'Amanhã',
  week: 'Esta semana',
  all: 'Próximas',
};

export function agendaRange(range: AgendaRange, now = new Date()) {
  const today = startOfDay(now);
  switch (range) {
    case 'today':
      return { date_from: toIsoWithOffset(now), date_to: toIsoWithOffset(endOfDay(today)) };
    case 'tomorrow': {
      const t = addDays(today, 1);
      return { date_from: toIsoWithOffset(t), date_to: toIsoWithOffset(endOfDay(t)) };
    }
    case 'week':
      return { date_from: toIsoWithOffset(now), date_to: toIsoWithOffset(lastSecondOfWeek(now)) };
    case 'all':
      return { date_from: toIsoWithOffset(now), date_to: toIsoWithOffset(endOfDay(addDays(today, 30))) };
  }
}

