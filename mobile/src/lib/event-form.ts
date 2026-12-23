import type {
  AccessMode,
  EventCreate,
  EventOut,
  EventUpdate,
  LatLng,
  PriceType,
  SkillLevel,
  TrainingType,
  Weekday,
} from '@/api/types';
import { parseMoneyToCents } from '@/lib/money';

/** Estado do assistente de criar/editar treino. */
export type EventForm = {
  title: string;
  description: string;
  training_type: TrainingType;
  level: SkillLevel;
  modality_ids: number[];
  start: Date; // data e hora da primeira vez (fuso do aparelho)
  duration_minutes: number;
  repeat: boolean;
  by_weekday: Weekday[];
  until: Date | null;
  use_gym_location: boolean;
  location: LatLng | null;
  address_override: string;
  access_mode: AccessMode;
  price_type: PriceType;
  price: string; // em reais, digitado
  capacity: string;
  equipment: { equipment_id: number; is_required: boolean }[];
  safety_notes: string;
};

export const WEEKDAYS: { value: Weekday; label: string }[] = [
  { value: 'MO', label: 'Seg' },
  { value: 'TU', label: 'Ter' },
  { value: 'WE', label: 'Qua' },
  { value: 'TH', label: 'Qui' },
  { value: 'FR', label: 'Sex' },
  { value: 'SA', label: 'Sáb' },
  { value: 'SU', label: 'Dom' },
];

const JS_DAY_TO_WEEKDAY: Weekday[] = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function weekdayOf(d: Date): Weekday {
  return JS_DAY_TO_WEEKDAY[d.getDay()];
}

export const DURATIONS = [60, 90, 120, 150, 180];

const pad = (n: number) => String(n).padStart(2, '0');
export const toDateString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toTimeString = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Próximo sábado às 15h: um open mat típico. */
export function defaultForm(now = new Date()): EventForm {
  const start = new Date(now);
  start.setDate(start.getDate() + (((6 - start.getDay() + 7) % 7) || 7));
  start.setHours(15, 0, 0, 0);
  return {
    title: '',
    description: '',
    training_type: 'open_mat',
    level: 'all_levels',
    modality_ids: [],
    start,
    duration_minutes: 120,
    repeat: false,
    by_weekday: [weekdayOf(start)],
    until: null,
    use_gym_location: true,
    location: null,
    address_override: '',
    access_mode: 'open',
    price_type: 'free',
    price: '',
    capacity: '',
    equipment: [],
    safety_notes: '',
  };
}

export function formFromEvent(e: EventOut): EventForm {
  const [y, m, d] = e.start_date.split('-').map(Number);
  const [hh, mm] = e.start_time.split(':').map(Number);
  const start = new Date(y, m - 1, d, hh, mm);
  return {
    title: e.title,
    description: e.description ?? '',
    training_type: e.training_type,
    level: e.level,
    modality_ids: e.modalities.map((x) => x.id),
    start,
    duration_minutes: e.duration_minutes,
    repeat: !!e.recurrence,
    by_weekday: e.recurrence?.by_weekday ?? [weekdayOf(start)],
    until: e.recurrence?.until ? parseDate(e.recurrence.until) : null,
    use_gym_location:
      Math.abs(e.location.lat - e.gym.location.lat) < 1e-6 && Math.abs(e.location.lng - e.gym.location.lng) < 1e-6,
    location: e.location,
    address_override: e.address_override ?? '',
    access_mode: e.access_mode,
    price_type: e.price_type,
    price: e.price_cents ? centsToReais(e.price_cents) : '',
    capacity: e.capacity ? String(e.capacity) : '',
    equipment: e.equipment.map((x) => ({ equipment_id: x.item.id, is_required: x.is_required })),
    safety_notes: e.safety_notes ?? '',
  };
}

function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function centsToReais(cents: number): string {
  const r = cents / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2).replace('.', ',');
}

/** "25", "25,50", "25.5" ou "1.000,50" → centavos. Inválido ou zero → null. */
export function reaisToCents(text: string): number | null {
  return parseMoneyToCents(text) || null;
}

export const STEPS = ['Treino', 'Quando', 'Local', 'Acesso', 'Equipamentos', 'Revisão'] as const;

/**
 * O servidor devolve sempre a primeira data da série. Se ela já passou, a série
 * em andamento continua editável, desde que siga semanal e com o mesmo início.
 */
function keepsSeriesStart(f: EventForm, original?: EventForm): boolean {
  return !!original?.repeat && f.repeat && toDateString(f.start) === toDateString(original.start);
}

/**
 * Mensagem do primeiro problema do passo, ou null se dá para avançar.
 * `original` só vem na edição: é o treino como estava salvo.
 */
export function validateStep(step: number, f: EventForm, now = new Date(), original?: EventForm): string | null {
  switch (step) {
    case 0:
      if (f.title.trim().length < 3) return 'Dê um nome ao treino (mínimo 3 letras).';
      if (!f.modality_ids.length) return 'Escolha pelo menos uma modalidade.';
      return null;
    case 1:
      if (f.start.getTime() <= now.getTime() && !keepsSeriesStart(f, original)) return 'Escolha uma data e hora no futuro.';
      if (f.repeat && !f.by_weekday.length) return 'Escolha os dias da semana em que repete.';
      if (f.repeat && f.until && f.until < f.start) return 'O fim da repetição vem antes do início.';
      return null;
    case 2:
      if (!f.use_gym_location && !f.location) return 'Marque o local no mapa.';
      return null;
    case 3:
      if (f.price_type === 'day_use' && reaisToCents(f.price) == null) return 'Informe o valor do day use.';
      if (f.capacity.trim()) {
        const n = Number(f.capacity);
        if (!Number.isInteger(n) || n < 1 || n > 1000) return 'Vagas: um número de 1 a 1000 (ou deixe vazio).';
      }
      return null;
    default:
      return null;
  }
}

export function toCreatePayload(f: EventForm, publish: boolean): EventCreate {
  return {
    title: f.title.trim(),
    description: f.description.trim() || null,
    training_type: f.training_type,
    level: f.level,
    modality_ids: f.modality_ids,
    start_date: toDateString(f.start),
    start_time: toTimeString(f.start),
    duration_minutes: f.duration_minutes,
    recurrence: f.repeat
      ? { freq: 'weekly', interval: 1, by_weekday: f.by_weekday, until: f.until ? toDateString(f.until) : null }
      : null,
    location: f.use_gym_location ? null : f.location,
    address_override: f.use_gym_location ? null : f.address_override.trim() || null,
    access_mode: f.access_mode,
    price_type: f.price_type,
    price_cents: f.price_type === 'day_use' ? reaisToCents(f.price) : null,
    capacity: f.capacity.trim() ? Number(f.capacity) : null,
    equipment: f.equipment,
    safety_notes: f.safety_notes.trim() || null,
    publish,
  };
}

/**
 * Na edição, os campos de horário só vão se mudaram: mexer neles faz o
 * servidor recriar as próximas datas sem inscritos.
 */
export function toUpdatePayload(f: EventForm, original: EventForm): EventUpdate {
  const c = toCreatePayload(f, false);
  const o = toCreatePayload(original, false);
  const scheduleChanged =
    c.start_date !== o.start_date ||
    c.start_time !== o.start_time ||
    c.duration_minutes !== o.duration_minutes ||
    JSON.stringify(c.recurrence) !== JSON.stringify(o.recurrence);
  const locationChanged =
    f.use_gym_location !== original.use_gym_location ||
    JSON.stringify(c.location) !== JSON.stringify(o.location) ||
    c.address_override !== o.address_override;

  const body: EventUpdate = {
    title: c.title,
    description: c.description,
    training_type: c.training_type,
    level: c.level,
    modality_ids: c.modality_ids,
    access_mode: c.access_mode,
    price_type: c.price_type,
    price_cents: c.price_cents,
    capacity: c.capacity,
    equipment: c.equipment,
    safety_notes: c.safety_notes,
    clear_recurrence: false,
  };
  if (scheduleChanged) {
    body.start_date = c.start_date;
    body.start_time = c.start_time;
    body.duration_minutes = c.duration_minutes;
    if (c.recurrence) body.recurrence = c.recurrence;
    else if (o.recurrence) body.clear_recurrence = true;
  }
  if (locationChanged) {
    body.location = c.location;
    body.address_override = c.address_override;
  }
  return body;
}

export function durationLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${pad(m)}` : `${h}h`;
}
