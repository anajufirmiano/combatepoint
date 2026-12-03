import type { AttendanceStatus, Gym, PriceType, SkillLevel, TrainingType } from '@/api/types';

export const TRAINING_TYPE_LABEL: Record<TrainingType, string> = {
  open_mat: 'Open Mat',
  open_sparring: 'Sparring Aberto',
  randori_interclub: 'Randori / Interclubes',
  joint_training: 'Treino Conjunto',
};

export const LEVEL_LABEL: Record<SkillLevel, string> = {
  beginner: 'Iniciante',
  intermediate: 'Intermediário',
  advanced: 'Avançado',
  all_levels: 'Todos os níveis',
};

export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  pending: 'Aguardando aprovação',
  confirmed: 'Presença confirmada',
  rejected: 'Não aprovado',
  cancelled_by_athlete: 'Cancelado',
  removed_by_gym: 'Removido pela academia',
};

export function formatPrice(priceType: PriceType, priceCents?: number | null): string {
  if (priceType === 'free' || !priceCents) return 'Grátis';
  const reais = priceCents / 100;
  const value = Number.isInteger(reais) ? String(reais) : reais.toFixed(2).replace('.', ',');
  return `Day use R$ ${value}`;
}

export function formatDistance(meters?: number | null): string | null {
  if (meters == null) return null;
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km`;
}

export function formatExperience(months?: number | null): string | null {
  if (months == null) return null;
  if (months < 12) return `${months} ${months === 1 ? 'mês' : 'meses'}`;
  const years = Math.floor(months / 12);
  return `${years} ${years === 1 ? 'ano' : 'anos'}`;
}

export function formatAddress(g: Pick<Gym, 'street' | 'number' | 'neighborhood' | 'city' | 'state'>): string {
  const street = [g.street, g.number].filter(Boolean).join(', ');
  return [street, g.neighborhood, `${g.city}/${g.state}`].filter(Boolean).join(' · ');
}

/** Link do perfil no Instagram a partir do usuário salvo ("@academia" ou "academia"). */
export function instagramUrl(user: string): string {
  return `https://instagram.com/${user.replace(/^@+/, '')}`;
}

/** "Manilha · Itaboraí" (bairro e cidade, o que existir). */
export function formatPlace(g: { neighborhood?: string | null; city: string }): string {
  return [g.neighborhood, g.city].filter(Boolean).join(' · ');
}
