import { StyleSheet, View } from 'react-native';

import type { Modality } from '@/api/types';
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
import { colors, font, fonts, spacing } from '@/lib/theme';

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

/** Uma modalidade (cadastro do atleta). */
export function ModalitySelect({
  modalities,
  value,
  onChange,
  error,
}: {
  modalities: Modality[];
  value: number | null | undefined;
  onChange: (id: number) => void;
  error?: string;
}) {
  return (
    <View style={styles.block}>
      <Text style={font.label}>Modalidade</Text>
      <View style={styles.wrap}>
        {modalities.map((m) => {
          const f = FAMILY[familyOf(m.category)];
          return <Chip key={m.id} label={m.name} selected={value === m.id} color={f.color} tint={f.tint} onPress={() => onChange(m.id)} />;
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  age: { ...font.caption, color: colors.primary },
  category: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.textSecondary },
  error: { color: colors.accent },
});
