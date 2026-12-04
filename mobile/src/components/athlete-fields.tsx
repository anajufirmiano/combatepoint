import { Pressable, StyleSheet, View } from 'react-native';

import type { Modality } from '@/api/types';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { FAMILY, familyOf } from '@/components/tags';
import { Chip, TextField } from '@/components/ui';
import {
  DEGREES,
  SEX_OPTIONS,
  type Sex,
  ageCategory,
  ageFromText,
  allowsDegrees,
  maskBirthDate,
  ranksForAge,
} from '@/lib/grading';
import { colors, font, fonts, radius, spacing } from '@/lib/theme';

/** Data de nascimento (DD/MM/AAAA) com a idade calculada logo abaixo. */
export function BirthDateField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const age = ageFromText(value);
  return (
    <View style={styles.block}>
      <TextField
        label="Data de nascimento"
        value={value}
        onChangeText={(t) => onChange(maskBirthDate(t))}
        keyboardType="number-pad"
        placeholder="DD/MM/AAAA"
        maxLength={10}
        error={error}
      />
      {age != null && !error ? <Text style={styles.age}>{age === 1 ? '1 ano' : `${age} anos`}</Text> : null}
    </View>
  );
}

export function SexPicker({ value, onChange, error }: { value: Sex | null | undefined; onChange: (v: Sex) => void; error?: string }) {
  return (
    <View style={styles.block}>
      <Text style={font.label}>Sexo</Text>
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Sexo">
        {SEX_OPTIONS.map((o) => (
          <Chip key={o.value} label={o.label} selected={value === o.value} onPress={() => onChange(o.value)} />
        ))}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export type ModalityGraduation = { modality_id: number; rank_id: number | null; degree: number | null };

/**
 * Modalidades do atleta no cadastro (uma ou mais). Primeiro só os chips
 * compactos; cada modalidade marcada ganha logo abaixo um card enxuto com a
 * graduação dela e um botão para remover.
 */
export function ModalityGraduationList({
  modalities,
  age,
  value,
  onChange,
  error,
  itemErrors,
}: {
  modalities: Modality[];
  age: number | null;
  value: ModalityGraduation[];
  onChange: (v: ModalityGraduation[]) => void;
  error?: string;
  itemErrors?: (string | undefined)[];
}) {
  const ids = value.map((v) => v.modality_id);
  const toggle = (id: number) =>
    onChange(
      ids.includes(id)
        ? value.filter((v) => v.modality_id !== id)
        : [...value, { modality_id: id, rank_id: null, degree: null }],
    );
  const update = (id: number, g: GraduationValue) =>
    onChange(value.map((v) => (v.modality_id === id ? { ...v, ...g } : v)));

  return (
    <View style={styles.list}>
      <View style={styles.block}>
        <Text style={font.label}>Modalidade</Text>
        <Text style={font.caption}>Marque uma ou mais. A graduação de cada uma aparece logo abaixo.</Text>
        <View style={styles.wrap}>
          {modalities.map((m) => {
            const f = FAMILY[familyOf(m.category)];
            return (
              <Chip
                key={m.id}
                label={m.name}
                selected={ids.includes(m.id)}
                color={f.color}
                tint={f.tint}
                onPress={() => toggle(m.id)}
              />
            );
          })}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      {value.map((v, i) => {
        const m = modalities.find((x) => x.id === v.modality_id);
        if (!m) return null;
        const f = FAMILY[familyOf(m.category)];
        return (
          <View key={m.id} style={styles.card} testID={`modality-card-${m.slug}`}>
            <View style={styles.cardHeader}>
              <View style={[styles.cardMark, { backgroundColor: f.color }]} />
              <Text style={styles.cardTitle} numberOfLines={1}>
                {m.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remover ${m.name}`}
                onPress={() => toggle(m.id)}
                style={({ pressed }) => [styles.remove, pressed && { opacity: 0.6 }]}>
                <Icon name="close" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>
            <GraduationPicker
              modality={m}
              age={age}
              value={{ rank_id: v.rank_id, degree: v.degree }}
              onChange={(g) => update(m.id, g)}
              error={itemErrors?.[i] ? `Escolha a ${m.rank_label.toLowerCase()} em ${m.name}` : undefined}
            />
          </View>
        );
      })}
    </View>
  );
}

export type GraduationValue = { rank_id: number | null; degree: number | null };

/**
 * Graduação / experiência da modalidade escolhida. O rótulo vem do catálogo
 * ("Faixa", "Prajied / Kruang", "Tempo de prática / Nível") e as opções
 * dependem da idade: sem data de nascimento, pede a data primeiro.
 */
export function GraduationPicker({
  modality,
  age,
  value,
  onChange,
  error,
}: {
  modality: Modality;
  age: number | null;
  value: GraduationValue;
  onChange: (v: GraduationValue) => void;
  error?: string;
}) {
  const f = FAMILY[familyOf(modality.category)];
  const ranks = ranksForAge(modality, age);
  const category = ageCategory(modality, age);
  const degrees = allowsDegrees(modality, age);
  return (
    <View style={styles.block} testID={`graduation-${modality.slug}`}>
      <Text style={font.label}>{modality.rank_label}</Text>
      {age == null ? (
        <Text style={font.caption}>Informe a data de nascimento para ver as opções.</Text>
      ) : (
        <>
          {category ? <Text style={styles.category}>{category}</Text> : null}
          <View style={styles.wrap}>
            {ranks.map((r) => (
              <Chip
                key={r.id}
                label={r.name}
                selected={value.rank_id === r.id}
                color={f.color}
                tint={f.tint}
                onPress={() => onChange({ rank_id: r.id, degree: degrees ? value.degree : null })}
              />
            ))}
          </View>
          {degrees && value.rank_id != null ? (
            <View style={styles.block}>
              <Text style={styles.category}>Graus / tarjas (opcional)</Text>
              <View style={styles.wrap} accessibilityLabel="Graus ou tarjas">
                {DEGREES.map((d) => (
                  <Chip
                    key={d}
                    label={String(d)}
                    selected={value.degree === d}
                    onPress={() => onChange({ ...value, degree: value.degree === d ? null : d })}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  list: { gap: spacing.md },
  card: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardMark: { width: 3, height: 16, borderRadius: 2 },
  cardTitle: { flex: 1, fontFamily: fonts.display, fontSize: 16, color: colors.textPrimary },
  // Remover: ícone discreto com 44 pt de área de toque
  remove: { width: 44, height: 44, marginRight: -spacing.sm, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  age: { ...font.caption, color: colors.primary },
  category: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.textSecondary },
  error: { color: colors.accent },
});
