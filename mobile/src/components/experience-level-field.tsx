import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { Chip, TextField } from '@/components/ui';
import { font, spacing } from '@/lib/theme';

/** Atalhos comuns; o atleta pode digitar qualquer outro (ex.: "Kru", "Faixa azul 2 graus"). */
export const EXPERIENCE_LEVELS = [
  'Iniciante',
  'Intermediário',
  'Avançado',
  'Faixa branca',
  'Faixa azul',
  'Faixa roxa',
  'Faixa marrom',
  'Faixa preta',
];

export const EXPERIENCE_LEVEL_MAX = 60;

/** Faixa / nível de experiência: opcional, com chips rápidos e campo livre. */
export function ExperienceLevelField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <View style={styles.block}>
      <TextField
        label="Faixa / nível de experiência (opcional)"
        value={value}
        onChangeText={onChange}
        maxLength={EXPERIENCE_LEVEL_MAX}
        placeholder="Ex.: Faixa azul, Iniciante"
        error={error}
      />
      <View style={styles.wrap}>
        {EXPERIENCE_LEVELS.map((l) => (
          <Chip key={l} label={l} selected={value.trim() === l} onPress={() => onChange(value.trim() === l ? '' : l)} />
        ))}
      </View>
      <Text style={font.caption}>As academias veem isso quando você confirma presença.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
