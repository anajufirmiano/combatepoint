import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { Share, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import type { UnlockedMilestone } from '@/api/types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Parabéns! Em 30 dias você completou 5 open mats" (singular quando é 1). */
export function milestoneHeadline(m: Pick<UnlockedMilestone, 'days_since_first_checkin' | 'checkin_count'>): string {
  const days = plural(m.days_since_first_checkin, 'dia', 'dias');
  const mats = plural(m.checkin_count, 'open mat', 'open mats');
  return `Parabéns! Em ${days} você completou ${mats}`;
}

/** Texto que acompanha a imagem (ou vai sozinho, se não der para gerar a imagem). */
export function milestoneShareText(m: Pick<UnlockedMilestone, 'days_since_first_checkin' | 'checkin_count'>): string {
  const days = plural(m.days_since_first_checkin, 'dia', 'dias');
  const mats = plural(m.checkin_count, 'open mat', 'open mats');
  return `Em ${days} completei ${mats} no CombatePoint. Seu próximo treino está no mapa.`;
}

/**
 * Compartilha o card como imagem (captura da view + menu nativo do Expo).
 * Se a captura ou o compartilhamento de arquivo não estiver disponível, cai para o
 * menu de texto do sistema. Devolve o que foi usado.
 */
export async function shareMilestoneCard(
  card: RefObject<ComponentRef<typeof View> | null>,
  m: Pick<UnlockedMilestone, 'days_since_first_checkin' | 'checkin_count'>,
): Promise<'image' | 'text'> {
  try {
    if (card.current && (await Sharing.isAvailableAsync())) {
      const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: 'Compartilhar conquista',
      });
      return 'image';
    }
  } catch {
    // sem módulo nativo (ou captura falhou): segue para o texto
  }
  await Share.share({ message: milestoneShareText(m) });
  return 'text';
}
