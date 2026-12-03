import type { AthleteProfile, Modality } from '@/api/types';
import { formatExperience } from '@/lib/format';

type AthleteModality = AthleteProfile['modalities'][number];
type Rank = Modality['ranks'][number];
export type Sex = 'male' | 'female';

/** Modalidades oferecidas ao atleta, na ordem do cadastro. */
export const ATHLETE_MODALITY_SLUGS = ['bjj', 'luta_livre', 'judo', 'muay_thai', 'taekwondo', 'boxing'] as const;

export const SEX_OPTIONS: { value: Sex; label: string }[] = [
  { value: 'male', label: 'Masculino' },
  { value: 'female', label: 'Feminino' },
];
export const SEX_LABEL: Record<Sex, string> = { male: 'Masculino', female: 'Feminino' };

export const DEGREES = [0, 1, 2, 3, 4] as const;

export function athleteModalities(all: Modality[]): Modality[] {
  return ATHLETE_MODALITY_SLUGS.map((slug) => all.find((m) => m.slug === slug)).filter((m): m is Modality => !!m);
}

// ---------------------------------------------------------------- data de nascimento

/** Máscara DD/MM/AAAA enquanto a pessoa digita. */
export function maskBirthDate(text: string): string {
  const d = text.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** "20/05/1995" → "1995-05-20"; null se a data não existe. */
export function parseBirthDate(text?: string | null): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((text ?? '').trim());
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${yyyy}-${mm}-${dd}`;
}

/** "1995-05-20" → "20/05/1995". */
export function formatBirthDate(iso?: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Idade em anos completos (mesma conta do backend). */
export function ageOn(birthIso: string, today: Date = new Date()): number {
  const [y, m, d] = birthIso.split('-').map(Number);
  const before = today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d);
  return today.getFullYear() - y - (before ? 1 : 0);
}

/** Idade a partir do texto digitado; null enquanto a data estiver incompleta ou fora do razoável. */
export function ageFromText(text?: string | null, today: Date = new Date()): number | null {
  const iso = parseBirthDate(text);
  if (!iso) return null;
  const age = ageOn(iso, today);
  return age >= 4 && age <= 100 ? age : null;
}

// ---------------------------------------------------------------- graduação

export function rankFitsAge(rank: Pick<Rank, 'min_age' | 'max_age'>, age: number): boolean {
  if (rank.min_age != null && age < rank.min_age) return false;
  return !(rank.max_age != null && age > rank.max_age);
}

export function ranksForAge(modality: Modality, age: number | null): Rank[] {
  if (age == null) return [];
  return modality.ranks.filter((r) => rankFitsAge(r, age));
}

export function allowsDegrees(modality: Modality, age: number | null): boolean {
  return modality.degrees_min_age != null && age != null && age >= modality.degrees_min_age;
}

/** Categoria por idade, mostrada acima das faixas (Jiu-Jitsu e Luta Livre). */
export function ageCategory(modality: Pick<Modality, 'slug'>, age: number | null): string | null {
  if (age == null) return null;
  if (modality.slug === 'bjj') {
    if (age <= 15) return 'Infantil / Infanto-Juvenil (até 15 anos)';
    if (age <= 17) return 'Juvenil (16 e 17 anos)';
    return 'Adulto (18 anos ou mais)';
  }
  if (modality.slug === 'luta_livre') return age <= 15 ? 'Infantil (até 15 anos)' : '16 anos ou mais';
  return null;
}

export function formatDegree(degree?: number | null): string | null {
  if (degree == null) return null;
  return degree === 1 ? '1 grau' : `${degree} graus`;
}

/** "Roxa · 2 graus", "Vermelha" ou "18 meses" (modalidades sem graduação). */
export function formatGraduation(m: Pick<AthleteModality, 'rank' | 'degree' | 'experience_months'>): string | null {
  if (m.rank) return [m.rank.name, formatDegree(m.degree)].filter(Boolean).join(' · ');
  return formatExperience(m.experience_months);
}

/** Uma linha por atleta: "Jiu-Jitsu Roxa · 2 graus · Muay Thai Vermelha". */
export function formatModalities(list: AthleteModality[]): string {
  return list.map((m) => [m.modality.name, formatGraduation(m)].filter(Boolean).join(' ')).join(' · ');
}

/** Ao mudar a idade, a graduação que deixou de valer some (e os graus também). */
export function keepValidGraduation<T extends { rank_id: number | null; degree?: number | null }>(
  modality: Modality,
  age: number | null,
  value: T,
): T {
  const rank = modality.ranks.find((r) => r.id === value.rank_id);
  const rankOk = !!rank && age != null && rankFitsAge(rank, age);
  const degree = rankOk && allowsDegrees(modality, age) ? (value.degree ?? null) : null;
  return { ...value, rank_id: rankOk ? value.rank_id : null, degree };
}
