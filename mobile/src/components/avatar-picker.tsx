import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { colors, fonts, radius, spacing } from '@/lib/theme';
import { type MediaPurpose, chooseSource, pickImages, uploadImage } from '@/lib/upload';

/**
 * Foto de perfil do atleta ou logo da academia. A imagem é enviada na hora;
 * o id da mídia só vale depois que a pessoa salva o formulário.
 */
export function AvatarPicker({
  uri,
  fallback,
  purpose,
  onChange,
}: {
  uri: string | null;
  fallback: string;
  purpose: Extract<MediaPurpose, 'avatar' | 'gym_logo'>;
  onChange: (mediaId: string | null, uri: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const noun = purpose === 'avatar' ? 'foto' : 'logo';

  const pick = async () => {
    const source = await chooseSource();
    if (!source) return;
    try {
      const [image] = await pickImages(purpose, source);
      if (!image) return;
      setBusy(true);
      const id = await uploadImage(purpose, image);
      onChange(id, image.uri);
    } catch (e) {
      Alert.alert('Não foi possível enviar', errorMessage(e, e instanceof Error ? e.message : undefined));
    } finally {
      setBusy(false);
    }
  };

  const options = () =>
    uri
      ? Alert.alert(purpose === 'avatar' ? 'Foto de perfil' : 'Logo', undefined, [
          { text: `Trocar ${noun}`, onPress: pick },
          { text: `Remover ${noun}`, style: 'destructive', onPress: () => onChange(null, null) },
          { text: 'Cancelar', style: 'cancel' },
        ])
      : void pick();

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={uri ? `Trocar ${noun}` : `Adicionar ${noun}`}
        onPress={options}
        disabled={busy}
        style={styles.circle}>
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <Text style={styles.initial}>{fallback.slice(0, 1).toUpperCase() || '?'}</Text>
        )}
        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : null}
        <View style={styles.badge}>
          <Icon name="camera" size={14} color={colors.onPrimary} />
        </View>
      </Pressable>
      <Text style={styles.hint}>{uri ? `Toque para trocar a ${noun}` : `Adicionar ${noun}`}</Text>
    </View>
  );
}

const SIZE = 96;

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.sm },
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  initial: { fontFamily: fonts.display, fontSize: 36, color: colors.textSecondary },
  busy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  badge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  hint: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.primary },
});
