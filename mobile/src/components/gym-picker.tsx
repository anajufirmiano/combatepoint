import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useGymLookup } from '@/api/queries';
import type { GymLookup } from '@/api/types';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { TextField } from '@/components/ui';
import { colors, fonts, radius, spacing, tints } from '@/lib/theme';

export type HomeGymValue = { id: string | null; name: string };

const place = (g: Pick<GymLookup, 'neighborhood' | 'city' | 'state'>) =>
  [g.neighborhood, `${g.city} - ${g.state}`].filter(Boolean).join(' · ');

/**
 * "Academia que frequenta": busca as academias cadastradas enquanto digita.
 * Tocar numa sugestão vincula a academia (id); só digitar guarda o nome.
 */
export function HomeGymPicker({
  value,
  onChange,
  label = 'Academia que frequenta (opcional)',
}: {
  value: HomeGymValue | undefined;
  onChange: (v: HomeGymValue | undefined) => void;
  label?: string;
}) {
  const [focused, setFocused] = useState(false);
  const text = value?.name ?? '';
  const lookup = useGymLookup(value?.id ? '' : text);
  const suggestions = !value?.id && focused ? (lookup.data ?? []) : [];

  if (value?.id) {
    return (
      <View style={{ gap: spacing.xs }}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.linked} accessibilityLabel={`Academia vinculada: ${value.name}`}>
          <Icon name="check" size={18} color={colors.primary} />
          <Text style={styles.linkedName} numberOfLines={1}>
            {value.name}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Trocar academia"
            hitSlop={8}
            onPress={() => onChange(undefined)}>
            <Icon name="close" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <TextField
        label={label}
        placeholder="Busque pelo nome ou digite"
        autoCapitalize="words"
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        onChangeText={(name) => onChange(name ? { id: null, name } : undefined)}
      />
      {suggestions.length ? (
        <View style={styles.list} accessibilityRole="list">
          {suggestions.map((g) => (
            <Pressable
              key={g.id}
              accessibilityRole="button"
              accessibilityLabel={g.name}
              onPress={() => onChange({ id: g.id, name: g.name })}
              style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.surfaceElevated }]}>
              <Icon name="pin" size={16} color={colors.textSecondary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.optionName}>{g.name}</Text>
                <Text style={styles.optionPlace}>{place(g)}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : text.trim().length >= 2 && focused && !lookup.isFetching ? (
        <Text style={styles.hint}>Não achou? Tudo bem, guardamos o nome que você digitou.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  },
  linked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 50,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: tints.primary,
  },
  linkedName: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.textPrimary },
  list: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  optionName: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.textPrimary },
  optionPlace: { fontFamily: fonts.body, fontSize: 13, color: colors.textSecondary },
  hint: { fontFamily: fonts.body, fontSize: 12, color: colors.textSecondary },
});
