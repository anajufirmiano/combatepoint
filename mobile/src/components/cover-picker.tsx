import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { chooseSource, pickImages, uploadImage } from '@/lib/upload';
import { colors, fonts, radius, spacing, states } from '@/lib/theme';

/**
 * Foto de capa da academia (16:9): tatame, fachada ou um open mat cheio.
 * Aparece nos cards da aba Academias e no topo do perfil da academia.
 */
export function CoverPicker({
  uri,
  onChange,
}: {
  uri: string | null;
  onChange: (mediaId: string | null, uri: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);

  const pick = async () => {
    const source = await chooseSource();
    if (!source) return;
    try {
      const [image] = await pickImages('gym_cover', source);
      if (!image) return;
      setBusy(true);
      const id = await uploadImage('gym_cover', image);
      onChange(id, image.uri);
    } catch (e) {
      Alert.alert('Não foi possível enviar', errorMessage(e, e instanceof Error ? e.message : undefined));
    } finally {
      setBusy(false);
    }
  };

  const options = () =>
    uri
      ? Alert.alert('Foto de capa', undefined, [
          { text: 'Trocar capa', onPress: pick },
          {
            text: 'Remover capa',
            style: 'destructive',
            onPress: () => onChange(null, null),
          },
          { text: 'Cancelar', style: 'cancel' },
        ])
      : void pick();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={uri ? 'Trocar foto de capa' : 'Adicionar foto de capa'}
      onPress={options}
      disabled={busy}
      style={({ pressed }) => [styles.box, pressed && { backgroundColor: states.surfacePressed }]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <View style={styles.empty}>
          <Icon name="camera" size={22} color={colors.textSecondary} />
          <Text style={styles.emptyTitle}>Adicionar foto de capa</Text>
          <Text style={styles.emptyText}>O tatame ou a fachada. Aparece nos cards da aba Academias.</Text>
        </View>
      )}
      {uri ? (
        <View style={styles.badge}>
          <Icon name="camera" size={14} color={colors.onPrimary} />
          <Text style={styles.badgeText}>Trocar capa</Text>
        </View>
      ) : null}
      {busy ? (
        <View style={styles.busy}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    aspectRatio: 16 / 9,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  empty: { alignItems: 'center', gap: spacing.xs, padding: spacing.lg },
  emptyTitle: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    color: colors.textPrimary,
  },
  emptyText: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  badge: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
  },
  badgeText: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    color: colors.onPrimary,
  },
  busy: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(7,17,19,0.6)',
  },
});
