import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';

import type { Modality } from '@/api/types';
import { FAMILY, FamilyTag, familyOf } from '@/components/tags';
import { Chip, TextField } from '@/components/ui';
import { colors, fonts, radius, spacing } from '@/lib/theme';

const familyStyle = (m: Modality) => FAMILY[familyOf(m.category)];

export type AthleteModalityValue = {
  modality_id: number;
  rank_id: number | null;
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
 * Modalidades do atleta: cada uma com graduação (quando a modalidade tem
 * faixas/graus) ou tempo de prática em meses.
 */
export function AthleteModalityPicker({
  modalities,
  value,
  onChange,
}: {
  modalities: Modality[];
  value: AthleteModalityValue[];
  onChange: (v: AthleteModalityValue[]) => void;
}) {
  const ids = value.map((v) => v.modality_id);
  const update = (id: number, patch: Partial<AthleteModalityValue>) =>
    onChange(value.map((v) => (v.modality_id === id ? { ...v, ...patch } : v)));

  return (
    <View style={{ gap: spacing.lg }}>
      <ModalityChips
        modalities={modalities}
        selected={ids}
        onChange={(next) =>
          onChange(
            next.map(
              (id) =>
                value.find((v) => v.modality_id === id) ?? {
                  modality_id: id,
                  rank_id: null,
                  experience_months: null,
                },
            ),
          )
        }
      />
      {value.map((v) => {
        const m = modalities.find((x) => x.id === v.modality_id);
        if (!m) return null;
        return (
          <View key={m.id} style={styles.detail}>
            <Text style={styles.name}>{m.name}</Text>
            {m.ranks.length ? (
              <>
                <Text style={styles.hint}>Graduação</Text>
                <View style={styles.wrap}>
                  {m.ranks.map((r) => (
                    <Chip
                      key={r.id}
                      label={r.name}
                      selected={v.rank_id === r.id}
                      color={familyStyle(m).color}
                      tint={familyStyle(m).tint}
                      onPress={() => update(m.id, { rank_id: v.rank_id === r.id ? null : r.id })}
                    />
                  ))}
                </View>
              </>
            ) : null}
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
          </View>
        );
      })}
    </View>
  );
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
