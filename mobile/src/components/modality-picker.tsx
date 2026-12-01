import { StyleSheet, Text, View } from 'react-native';

import type { Modality } from '@/api/types';
import { Chip, TextField } from '@/components/ui';
import { colors, spacing } from '@/lib/theme';

export const CATEGORY_COLOR = {
  grappling: colors.grappling,
  striking: colors.striking,
  hybrid: colors.hybrid,
} as const;

export type AthleteModalityValue = {
  modality_id: number;
  rank_id: number | null;
  experience_months: number | null;
};

/** Escolha simples de modalidades (perfil da academia, filtros). */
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
    <View style={styles.wrap}>
      {modalities.map((m) => {
        const on = selected.includes(m.id);
        return (
          <Chip
            key={m.id}
            label={m.name}
            selected={on}
            color={CATEGORY_COLOR[m.category]}
            onPress={() => onChange(on ? selected.filter((id) => id !== m.id) : [...selected, m.id])}
          />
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
                      color={CATEGORY_COLOR[m.category]}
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
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  name: { color: colors.text, fontWeight: '700', fontSize: 15 },
  hint: { color: colors.textMuted, fontSize: 13 },
});
