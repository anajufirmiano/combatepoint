import type { Gym, Occurrence } from '@/api/types';
import { formatWhen } from '@/lib/dates';
import { directionUrls } from '@/lib/directions';
import { formatAddress, instagramUrl } from '@/lib/format';

/** Texto do menu de compartilhar (WhatsApp, Instagram, etc.). */
export function gymShareText(gym: Gym, next?: Occurrence): string {
  const lines = [
    `${gym.name} no CombatePoint`,
    gym.modalities.map((m) => m.name).join(' · '),
    formatAddress(gym),
    next ? `Próximo treino: ${next.title}, ${formatWhen(next.starts_at)}` : null,
    gym.instagram ? `Instagram: ${instagramUrl(gym.instagram)}` : null,
    `Rota: ${directionUrls(gym.location).google}`,
  ];
  return lines.filter(Boolean).join('\n');
}

