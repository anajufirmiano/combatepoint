import { StyleSheet, View } from 'react-native';

import type { ModalityBrief, Occurrence } from '@/api/types';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { colors, fonts, radius, spacing, tints } from '@/lib/theme';

export type Family = 'grappling' | 'striking';

/** MMA (híbrida) entra como trocação, como na paleta oficial. */
export function familyOf(category: ModalityBrief['category']): Family {
  return category === 'grappling' ? 'grappling' : 'striking';
}

export const FAMILY = {
  grappling: { label: 'Grappling', color: colors.grapplingTag, tint: tints.grappling },
  striking: { label: 'Trocação', color: colors.strikingTag, tint: tints.striking },
} as const;

function Tag({ label, color, bg, outline, icon }: { label: string; color: string; bg?: string; outline?: boolean; icon?: 'ticket' | 'bolt' }) {
  return (
    <View
      style={[
        styles.tag,
        { backgroundColor: bg ?? 'transparent' },
        outline && { borderWidth: 1, borderColor: color },
      ]}>
      {icon ? <Icon name={icon} size={12} color={color} /> : null}
      <Text style={[styles.tagText, { color }]}>{label}</Text>
    </View>
  );
}

/** Selo de família da modalidade: "GRAPPLING" roxo ou "TROCAÇÃO" azul. */
export function FamilyTag({ family }: { family: Family }) {
  const f = FAMILY[family];
  return <Tag label={f.label} color={f.color} bg={f.tint} />;
}

/** Modalidade com uma barrinha da cor da família. */
export function ModalityTag({ modality }: { modality: ModalityBrief }) {
  const f = FAMILY[familyOf(modality.category)];
  return (
    <View style={[styles.modality, { backgroundColor: f.tint }]}>
      <View style={[styles.modalityBar, { backgroundColor: f.color }]} />
      <Text style={[styles.modalityText, { color: f.color }]}>{modality.name}</Text>
    </View>
  );
}

/** Grátis (verde), Day use (outline com ticket) e Sob aprovação (amarelo). */
export function AccessTags({ o }: { o: Pick<Occurrence, 'price_type' | 'price_cents' | 'access_mode'> }) {
  const price =
    o.price_type === 'free' || !o.price_cents ? (
      <Tag label="Entrada gratuita" color={colors.success} bg={tints.success} />
    ) : (
      <Tag label={`Day use R$ ${formatReais(o.price_cents)}`} color={colors.dayUse} outline icon="ticket" />
    );
  return (
    <>
      {price}
      {o.access_mode === 'approval_required' ? <Tag label="Sob aprovação" color={colors.warning} bg={tints.warning} /> : null}
    </>
  );
}

export function TodayTag() {
  return <Tag label="Acontecendo hoje" color={colors.onPrimary} bg={colors.primary} icon="bolt" />;
}

export function StatusTag({ label, tone }: { label: string; tone: 'accent' | 'neutral' }) {
  return tone === 'accent' ? (
    <Tag label={label} color={colors.accent} bg={tints.accent} />
  ) : (
    <Tag label={label} color={colors.textSecondary} bg={colors.surfaceElevated} />
  );
}

function formatReais(cents: number): string {
  const reais = cents / 100;
  return Number.isInteger(reais) ? String(reais) : reais.toFixed(2).replace('.', ',');
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  tagText: { fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase' },
  modality: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: spacing.sm,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  modalityBar: { width: 3, alignSelf: 'stretch' },
  modalityText: { fontFamily: fonts.bodySemi, fontSize: 12, paddingVertical: 3 },
});
