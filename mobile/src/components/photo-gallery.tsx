import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/client';
import { type PhotoTarget, useAddPhotos, useBlockUser, useDeletePhoto, usePhotos, useReport } from '@/api/queries';
import type { Photo } from '@/api/types';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Badge, Loading, SectionTitle } from '@/components/ui';
import { formatDayLabel } from '@/lib/dates';
import { colors, font, fonts, radius, spacing } from '@/lib/theme';
import { chooseSource, pickImages, uploadImage } from '@/lib/upload';
import { useSession } from '@/stores/session';

const COLUMNS = 3;
const GAP = 4;

/**
 * Galeria de um treino ou de uma academia. Quem pode adicionar decide a tela
 * (dona da academia, ou atleta com check-in); quem pode apagar decide a foto:
 * o autor apaga a própria, a academia oculta qualquer uma da sua vitrine.
 */
export function PhotoGallery({
  target,
  ownerUserId,
  canAdd,
  title = 'Fotos',
  emptyText,
  maxPerUser,
}: {
  target: PhotoTarget;
  ownerUserId: string;
  canAdd: boolean;
  title?: string;
  emptyText: string;
  /** Cota por pessoa (mural do treino). Sem ela, não há limite na tela. */
  maxPerUser?: number;
}) {
  const me = useSession((s) => s.user?.id);
  const photos = usePhotos(target);
  const add = useAddPhotos(target);
  const [progress, setProgress] = useState<string | null>(null);
  const [open, setOpen] = useState<Photo | null>(null);
  const { width } = useWindowDimensions();
  // A tela tem padding de 16 de cada lado
  const size = Math.floor((width - spacing.lg * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const items = photos.data?.items ?? [];
  const mine = items.filter((p) => p.author.user_id === me).length;
  const left = maxPerUser == null ? null : Math.max(maxPerUser - mine, 0);
  const showAdd = canAdd && left !== 0;

  const addPhotos = async () => {
    const source = await chooseSource();
    if (!source) return;
    try {
      const picked = await pickImages('gallery', source, left ?? true);
      if (!picked.length) return;
      const ids: string[] = [];
      for (const [i, image] of picked.entries()) {
        setProgress(`Enviando ${i + 1} de ${picked.length}…`);
        ids.push(await uploadImage('gallery', image));
      }
      setProgress('Publicando…');
      await add.mutateAsync({ media_ids: ids });
    } catch (e) {
      Alert.alert('Não foi possível enviar', errorMessage(e, e instanceof Error ? e.message : undefined));
    } finally {
      setProgress(null);
    }
  };

  return (
    <View style={styles.block}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <SectionTitle>{title}</SectionTitle>
        </View>
        {showAdd ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Adicionar fotos"
            disabled={!!progress}
            onPress={addPhotos}
            style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.7 }]}>
            <Icon name="camera" size={16} color={colors.primary} />
            <Text style={styles.addText}>Adicionar</Text>
          </Pressable>
        ) : null}
      </View>
      {canAdd && left != null && maxPerUser != null ? (
        <Text style={font.caption}>
          {left === 0
            ? `Você já postou ${maxPerUser} fotos neste mural. Apague uma para postar outra.`
            : `Até ${maxPerUser} fotos por pessoa. Você ainda pode postar ${left}.`}
        </Text>
      ) : null}
      {progress ? <Text style={styles.progress}>{progress}</Text> : null}

      {photos.isPending ? (
        <Loading />
      ) : items.length === 0 ? (
        <Text style={font.caption}>{emptyText}</Text>
      ) : (
        <View style={styles.grid}>
          {items.map((p) => (
            <Pressable key={p.id} accessibilityRole="imagebutton" accessibilityLabel={`Foto de ${p.author.name}`} onPress={() => setOpen(p)}>
              <Image source={p.url ? { uri: p.url } : null} style={[styles.thumb, { width: size, height: size }]} contentFit="cover" transition={150} />
            </Pressable>
          ))}
        </View>
      )}

      <PhotoViewer photo={open} ownerUserId={ownerUserId} onClose={() => setOpen(null)} />
    </View>
  );
}

/** Motivos de denúncia de foto: o segundo cobre direito de imagem e direito autoral. */
export const REPORT_IMPROPER = 'Conteúdo impróprio (denúncia pelo app)';
export const REPORT_RIGHTS = 'Uso de imagem sem autorização / direito autoral (denúncia pelo app)';

function PhotoViewer({ photo, ownerUserId, onClose }: { photo: Photo | null; ownerUserId: string; onClose: () => void }) {
  const me = useSession((s) => s.user?.id);
  const remove = useDeletePhoto();
  const report = useReport();
  const block = useBlockUser();
  if (!photo) return null;

  const isAuthor = photo.author.user_id === me;
  const isOwner = ownerUserId === me;
  const ratio = photo.width && photo.height ? photo.width / photo.height : 1;

  const confirmDelete = () =>
    Alert.alert(
      isAuthor ? 'Apagar foto?' : 'Ocultar foto?',
      isAuthor ? 'Ela sai do app para todo mundo.' : 'Ela deixa de aparecer na vitrine da sua academia.',
      [
        { text: 'Voltar', style: 'cancel' },
        {
          text: isAuthor ? 'Apagar' : 'Ocultar',
          style: 'destructive',
          onPress: () => remove.mutate(photo.id, { onSuccess: onClose, onError: (e) => Alert.alert(errorMessage(e)) }),
        },
      ],
    );

  const sendReport = (reason: string) =>
    report.mutate(
      { target_type: 'photo', target_id: photo.id, reason },
      {
        onSuccess: () => Alert.alert('Denúncia enviada', 'Obrigado. Vamos analisar.'),
        onError: (e) => Alert.alert(errorMessage(e)),
      },
    );

  const moreOptions = () =>
    Alert.alert('Esta foto', undefined, [
      { text: 'Denunciar conteúdo impróprio', onPress: () => sendReport(REPORT_IMPROPER) },
      { text: 'Foto minha ou de minha autoria sem autorização', onPress: () => sendReport(REPORT_RIGHTS) },
      {
        text: `Bloquear ${photo.author.name}`,
        style: 'destructive',
        onPress: () =>
          block.mutate(
            { userId: photo.author.user_id, block: true },
            { onSuccess: onClose, onError: (e) => Alert.alert(errorMessage(e)) },
          ),
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={styles.viewer}>
        <View style={styles.viewerBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar" hitSlop={12} onPress={onClose}>
            <Icon name="close" size={24} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {isAuthor || isOwner ? (
            <Pressable accessibilityRole="button" accessibilityLabel={isAuthor ? 'Apagar foto' : 'Ocultar foto'} hitSlop={12} onPress={confirmDelete}>
              <Icon name="trash" size={22} color={colors.accent} />
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Mais opções" hitSlop={12} onPress={moreOptions}>
              <Icon name="more" size={24} />
            </Pressable>
          )}
        </View>
        <View style={styles.viewerImage}>
          <Image
            source={photo.url ? { uri: photo.url } : null}
            style={{ width: '100%', aspectRatio: ratio }}
            contentFit="contain"
            accessible
            accessibilityRole="image"
            accessibilityLabel={photo.caption ? `Foto de ${photo.author.name}: ${photo.caption}` : `Foto de ${photo.author.name}`}
          />
        </View>
        <View style={styles.viewerInfo}>
          <View style={styles.authorRow}>
            <Text style={styles.author}>{photo.author.name}</Text>
            {photo.kind === 'official' ? <Badge label="Oficial" tone="primary" /> : null}
          </View>
          {photo.caption ? <Text style={font.body}>{photo.caption}</Text> : null}
          <Text style={font.caption}>{formatDayLabel(photo.created_at)}</Text>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center' },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  addText: { fontFamily: fonts.displaySemi, color: colors.primary, fontSize: 13 },
  progress: { ...font.caption, color: colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  thumb: { borderRadius: radius.sm, backgroundColor: colors.surfaceElevated },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerBar: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, gap: spacing.lg },
  viewerImage: { flex: 1, justifyContent: 'center' },
  viewerInfo: { padding: spacing.lg, gap: spacing.xs },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  author: { fontFamily: fonts.displaySemi, color: colors.textPrimary, fontSize: 15 },
});
