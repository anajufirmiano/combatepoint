import { type ComponentRef, useRef, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useAthleteProfile } from '@/api/queries';
import type { AthleteProfile, UnlockedMilestone } from '@/api/types';
import { APP_NAME, TatameMark } from '@/components/logo';
import { FAMILY, familyOf } from '@/components/tags';
import { Text } from '@/components/text';
import { Button } from '@/components/ui';
import { formatGraduation } from '@/lib/grading';
import { milestoneHeadline, shareMilestoneCard } from '@/lib/milestones';
import { colors, fonts, radius, spacing, tints } from '@/lib/theme';

const SLOGAN = 'Seu próximo treino está no mapa';

/** Medalha: anel âmbar com o número de open mats e duas fitas (grappling e trocação). */
function Medal({ count }: { count: number }) {
  return (
    <View style={styles.medal} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={132} height={150} viewBox="0 0 132 150" style={StyleSheet.absoluteFill}>
        <Path d="M40 96 L28 146 L50 134 L60 150 L66 104 Z" fill={colors.grapplingTag} />
        <Path d="M92 96 L104 146 L82 134 L72 150 L66 104 Z" fill={colors.strikingTag} />
        <Circle cx={66} cy={62} r={58} fill={colors.background} />
        <Circle cx={66} cy={62} r={56} fill={tints.primary} stroke={colors.primary} strokeWidth={4} />
        <Circle cx={66} cy={62} r={46} fill="none" stroke={colors.primary} strokeWidth={1} strokeDasharray="3 5" />
      </Svg>
      <View style={styles.medalCenter}>
        <Text style={styles.medalNumber}>{count}</Text>
        <Text style={styles.medalUnit}>{count === 1 ? 'OPEN MAT' : 'OPEN MATS'}</Text>
      </View>
    </View>
  );
}

function athleteLine(profile?: AthleteProfile): { name: string | null; detail: string | null; color: string } {
  const main = profile?.modalities?.[0];
  const graduation = main ? formatGraduation(main) : null;
  return {
    name: profile?.full_name?.trim() || null,
    detail: main ? [main.modality.name, graduation].filter(Boolean).join(' · ') : null,
    color: main ? FAMILY[familyOf(main.modality.category)].color : colors.textSecondary,
  };
}

/** Card da conquista: pensado para print e compartilhamento (proporção de story curto). */
export function MilestoneCard({ milestone, profile }: { milestone: UnlockedMilestone; profile?: AthleteProfile }) {
  const athlete = athleteLine(profile);
  const headline = milestoneHeadline(milestone);
  return (
    <View style={styles.card}>
      <View style={styles.topStripe} />
      <Text style={styles.kicker}>Conquista desbloqueada</Text>
      <Medal count={milestone.checkin_count} />
      <Text style={styles.title}>{milestone.title}</Text>
      <Text style={styles.headline} accessibilityRole="header">
        {headline}
      </Text>
      <Text style={styles.message}>{milestone.message}</Text>

      {athlete.name || athlete.detail ? (
        <View style={styles.athlete}>
          <View style={[styles.athleteDot, { backgroundColor: athlete.color }]} />
          <View style={{ flex: 1 }}>
            {athlete.name ? <Text style={styles.athleteName}>{athlete.name}</Text> : null}
            {athlete.detail ? <Text style={styles.athleteDetail}>{athlete.detail}</Text> : null}
          </View>
        </View>
      ) : null}

      <View style={styles.signature}>
        <TatameMark size={18} />
        <Text style={styles.brand}>{APP_NAME}</Text>
        <Text style={styles.slogan}>{SLOGAN}</Text>
      </View>
    </View>
  );
}

/** Modal de parabéns exibido quando o check-in desbloqueia um novo marco. */
export function MilestoneModal({ milestone, onContinue }: { milestone: UnlockedMilestone | null; onContinue: () => void }) {
  const { data: profile } = useAthleteProfile(!!milestone);
  const card = useRef<ComponentRef<typeof View>>(null);
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    if (!milestone) return;
    setSharing(true);
    try {
      await shareMilestoneCard(card, milestone);
    } catch {
      // usuário fechou o menu ou o sistema recusou: nada a fazer
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal visible={!!milestone} transparent animationType="fade" statusBarTranslucent onRequestClose={onContinue}>
      <View style={styles.backdrop}>
        {milestone ? (
          <View style={styles.content}>
            {/* collapsable={false}: no Android a view precisa existir de verdade para a captura */}
            <View ref={card} collapsable={false} testID="milestone-card">
              <MilestoneCard milestone={milestone} profile={profile} />
            </View>
            <Button title="Compartilhar conquista" loading={sharing} onPress={share} />
            <Button title="Continuar" variant="secondary" onPress={onContinue} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 17, 19, 0.94)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  content: { gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl + 4,
    paddingBottom: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
    overflow: 'hidden',
  },
  topStripe: { position: 'absolute', top: 0, left: 0, right: 0, height: 4, backgroundColor: colors.primary },
  kicker: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.primary,
  },
  medal: { width: 132, height: 150, marginVertical: spacing.sm },
  medalCenter: { position: 'absolute', top: 6, left: 10, width: 112, height: 112, alignItems: 'center', justifyContent: 'center' },
  medalNumber: { fontFamily: fonts.display, fontSize: 44, lineHeight: 48, letterSpacing: -1, color: colors.primary },
  medalUnit: { fontFamily: fonts.bodySemi, fontSize: 10, letterSpacing: 1, color: colors.textSecondary },
  title: { fontFamily: fonts.displaySemi, fontSize: 15, color: colors.textSecondary, textAlign: 'center' },
  headline: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.4,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  message: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textSecondary, textAlign: 'center' },
  athlete: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    alignSelf: 'stretch',
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
  },
  athleteDot: { width: 10, height: 10, borderRadius: 5 },
  athleteName: { fontFamily: fonts.displaySemi, fontSize: 16, color: colors.textPrimary },
  athleteDetail: { fontFamily: fonts.body, fontSize: 13, color: colors.textSecondary },
  signature: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'stretch',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  brand: { fontFamily: fonts.display, fontSize: 13, letterSpacing: -0.2, color: colors.textPrimary },
  slogan: { fontFamily: fonts.body, fontSize: 11, color: colors.textSecondary },
});
