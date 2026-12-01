import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';

import { useModalities } from '@/api/queries';
import type { PriceType, SkillLevel, TrainingType } from '@/api/types';
import { ModalityChips } from '@/components/modality-picker';
import { Button, Chip, SectionTitle } from '@/components/ui';
import { LEVEL_LABEL, TRAINING_TYPE_LABEL } from '@/lib/format';
import { colors, spacing } from '@/lib/theme';
import { type Shift, useFilters } from '@/stores/filters';

const SHIFT_LABEL: Record<Shift, string> = { morning: 'Manhã', afternoon: 'Tarde', evening: 'Noite' };
const PRICE_LABEL: Record<PriceType, string> = { free: 'Grátis', day_use: 'Day use' };
const RADII = [5, 10, 25, 50, 100];

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export default function FiltersModal() {
  const router = useRouter();
  const modalities = useModalities();
  const f = useFilters();

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.container}>
        <SectionTitle>Modalidades</SectionTitle>
        {modalities.data ? (
          <ModalityChips
            modalities={modalities.data}
            selected={f.modalityIds}
            onChange={(modalityIds) => f.set({ modalityIds })}
          />
        ) : null}

        <SectionTitle>Tipo de treino</SectionTitle>
        <View style={styles.wrap}>
          {(Object.keys(TRAINING_TYPE_LABEL) as TrainingType[]).map((t) => (
            <Chip
              key={t}
              label={TRAINING_TYPE_LABEL[t]}
              selected={f.trainingTypes.includes(t)}
              onPress={() => f.set({ trainingTypes: toggle(f.trainingTypes, t) })}
            />
          ))}
        </View>

        <SectionTitle>Nível</SectionTitle>
        <View style={styles.wrap}>
          {(Object.keys(LEVEL_LABEL) as SkillLevel[]).map((l) => (
            <Chip
              key={l}
              label={LEVEL_LABEL[l]}
              selected={f.levels.includes(l)}
              onPress={() => f.set({ levels: toggle(f.levels, l) })}
            />
          ))}
        </View>

        <SectionTitle>Preço</SectionTitle>
        <View style={styles.wrap}>
          {(Object.keys(PRICE_LABEL) as PriceType[]).map((p) => (
            <Chip
              key={p}
              label={PRICE_LABEL[p]}
              selected={f.priceType === p}
              onPress={() => f.set({ priceType: f.priceType === p ? null : p })}
            />
          ))}
        </View>

        <SectionTitle>Turno</SectionTitle>
        <View style={styles.wrap}>
          {(Object.keys(SHIFT_LABEL) as Shift[]).map((s) => (
            <Chip
              key={s}
              label={SHIFT_LABEL[s]}
              selected={f.shift === s}
              onPress={() => f.set({ shift: f.shift === s ? null : s })}
            />
          ))}
        </View>

        <SectionTitle>Distância</SectionTitle>
        <Text style={styles.hint}>Vale para a busca ao redor de você.</Text>
        <View style={styles.wrap}>
          {RADII.map((r) => (
            <Chip key={r} label={`${r} km`} selected={f.radiusKm === r} onPress={() => f.set({ radiusKm: r })} />
          ))}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button title="Limpar" variant="secondary" style={{ flex: 1 }} onPress={f.reset} />
        <Button title="Ver treinos" style={{ flex: 2 }} onPress={() => router.back()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hint: { color: colors.textSecondary, fontSize: 13 },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
