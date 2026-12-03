import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';

import type { Modality } from '@/api/types';
import { FAMILY, FamilyTag, familyOf } from '@/components/tags';
import { GraduationPicker } from '@/components/athlete-fields';
import { Chip, TextField } from '@/components/ui';
import { ATHLETE_MODALITY_SLUGS } from '@/lib/grading';
import { colors, fonts, radius, spacing } from '@/lib/theme';

const familyStyle = (m: Modality) => FAMILY[familyOf(m.category)];

export type AthleteModalityValue = {
  modality_id: number;
  rank_id: number | null;
  degree?: number | null;
  experience_months: number | null;
};

/** Escolha de modalidades separada em Grappling e Trocação. */
export function ModalityChips({
  modalities,
  selected,
  onChange,
}: {
  modalities: Modality[];
  selected: number[];
  onChange: (ids: number[]) => void;
}) {
  return (
    <View style={{ gap: spacing.md }}>
      {(['grappling', 'striking'] as const).map((family) => {
        const items = modalities.filter((m) => familyOf(m.category) === family);
        if (!items.length) return null;
        return (
          <View key={family} style={{ gap: spacing.sm }}>
            <FamilyTag family={family} />
            <View style={styles.wrap}>
              {items.map((m) => {
                const on = selected.includes(m.id);
                return (
                  <Chip
                    key={m.id}
                    label={m.name}
                    selected={on}
                    color={FAMILY[family].color}
                    tint={FAMILY[family].tint}
                    onPress={() => onChange(on ? selected.filter((id) => id !== m.id) : [...selected, m.id])}
                  />
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Modalidades do atleta (Editar perfil): cada uma com a graduação da
 * modalidade e da idade (faixa, prajied ou nível do boxe). Modalidades
 * antigas sem graduação (wrestling, MMA) seguem com tempo de prática.
 */
export function AthleteModalityPicker({
  modalities,
  value,
  onChange,
  age,
}: {
  modalities: Modality[];
  value: AthleteModalityValue[];
  onChange: (v: AthleteModalityValue[]) => void;
  age: number | null;
}) {
  const ids = value.map((v) => v.modality_id);
  const offered = modalities.filter(
    (m) => (ATHLETE_MODALITY_SLUGS as readonly string[]).includes(m.slug) || ids.includes(m.id),
  );
  const update = (id: number, patch: Partial<AthleteModalityValue>) =>
    onChange(value.map((v) => (v.modality_id === id ? { ...v, ...patch } : v)));

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={styles.wrap}>
        {offered.map((m) => {
          const on = ids.includes(m.id);
          return (
            <Chip
              key={m.id}
              label={m.name}
              selected={on}
              color={familyStyle(m).color}
              tint={familyStyle(m).tint}
              onPress={() =>
                onChange(
                  on
                    ? value.filter((v) => v.modality_id !== m.id)
                    : [...value, { modality_id: m.id, rank_id: null, degree: null, experience_months: null }],
                )
              }
            />
          );
        })}
      </View>
      {value.map((v) => {
        const m = modalities.find((x) => x.id === v.modality_id);
        if (!m) return null;
        return (
          <View key={m.id} style={styles.detail}>
            <Text style={styles.name}>{m.name}</Text>
            {m.ranks.length ? (
              <GraduationPicker
                modality={m}
                age={age}
                value={{ rank_id: v.rank_id, degree: v.degree ?? null }}
                onChange={(g) => update(m.id, { ...g, experience_months: null })}
              />
            ) : (
              <TextField
                label="Tempo de prática (meses)"
                keyboardType="number-pad"
                placeholder="Ex.: 18"
                value={v.experience_months != null ? String(v.experience_months) : ''}
                onChangeText={(t) => {
                  const n = parseInt(t.replace(/\D/g, ''), 10);
                  update(m.id, { experience_months: Number.isNaN(n) ? null : Math.min(n, 900) });
                }}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

/** Mensagem de erro quando falta graduação (ou tempo) em alguma modalidade escolhida. */
export function missingGraduation(modalities: Modality[], value: AthleteModalityValue[]): string | null {
  for (const v of value) {
    const m = modalities.find((x) => x.id === v.modality_id);
    if (!m) continue;
    if (m.ranks.length && v.rank_id == null) return `Escolha a ${m.rank_label.toLowerCase()} em ${m.name}.`;
    if (!m.ranks.length && v.experience_months == null) return `Informe o tempo de prática em ${m.name}.`;
  }
  return null;
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  detail: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  name: { color: colors.textPrimary, fontFamily: fonts.display, fontSize: 16 },
  hint: { color: colors.textSecondary, fontSize: 13 },
});
