import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';

import { errorMessage } from '@/api/client';
import { useFavorites, useGym, useOccurrenceSearch, useToggleFavorite } from '@/api/queries';
import type { Gym } from '@/api/types';
import { HouseRules } from '@/components/gym/house-rules';
import { VerifiedBadge } from '@/components/gym/profile-extras';
import { VisitorFeeCard } from '@/components/gym/visitor-fee';
import { InstagramChip } from '@/components/gym/instagram-chip';
import { MapPreview } from '@/components/gym/map-preview';
import { Icon } from '@/components/icon';
import { OccurrenceCard } from '@/components/occurrence-card';
import { PhotoGallery } from '@/components/photo-gallery';
import { ModalityTag } from '@/components/tags';
import { Button, ErrorState, Loading, SectionTitle } from '@/components/ui';
import { toIsoWithOffset } from '@/lib/dates';
import { openDirections } from '@/lib/directions';
import { formatAddress } from '@/lib/format';
import { gymShareText } from '@/lib/share';
import { DEVICE_TZ } from '@/lib/map';
import { colors, font, fonts, radius, spacing } from '@/lib/theme';
import { useSession } from '@/stores/session';

export default function GymScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gym = useGym(id);

  if (gym.isPending) return <Loading />;
  if (gym.isError) return <ErrorState message={errorMessage(gym.error)} onRetry={() => gym.refetch()} />;
  return <GymDetail gym={gym.data} />;
}

function GymDetail({ gym }: { gym: Gym }) {
  const isAthlete = useSession((s) => s.user?.role === 'athlete');
  const isOwner = useSession((s) => s.user?.id === gym.owner_user_id);
  // Data fixada na montagem: uma data nova a cada render mudaria a chave da consulta.
  const [from] = useState(() => toIsoWithOffset(new Date()));
  const upcoming = useOccurrenceSearch({
    gym_id: gym.id,
    tz: DEVICE_TZ,
    date_from: from,
    limit: 20,
  });
  const address = formatAddress(gym);

  // Instagram tem chip próprio; os demais contatos ficam como botões discretos
  const contacts = [
    gym.whatsapp && {
      label: 'WhatsApp',
      url: `https://wa.me/${gym.whatsapp.replace(/\D/g, '')}`,
    },
    gym.phone && {
      label: 'Ligar',
      url: `tel:${gym.phone.replace(/[^\d+]/g, '')}`,
    },
    gym.website && {
      label: 'Site',
      url: gym.website.startsWith('http') ? gym.website : `https://${gym.website}`,
    },
  ].filter(Boolean) as { label: string; url: string }[];

  return (
    <>
      <Stack.Screen
        options={{
          title: gym.name,
          headerRight: () => (
            <View style={styles.headerActions}>
              <ShareButton message={gymShareText(gym, upcoming.data?.[0])} />
              {isAthlete ? <FavoriteButton gymId={gym.id} /> : null}
            </View>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.container}>
        {gym.cover_url ? (
          <Image source={{ uri: gym.cover_url }} style={styles.cover} contentFit="cover" accessibilityLabel={`Foto de capa de ${gym.name}`} />
        ) : null}
        <View style={{ gap: spacing.sm }}>
          <View style={styles.titleRow}>
            {gym.logo_url ? (
              <Image
                source={{ uri: gym.logo_url }}
                style={styles.logo}
                contentFit="cover"
                accessible
                accessibilityRole="image"
                accessibilityLabel={`Logo de ${gym.name}`}
              />
            ) : null}
            <Text style={[font.title, { flex: 1 }]}>{gym.name}</Text>
            <VerifiedBadge verified={gym.is_verified} />
          </View>
          <View style={styles.badges}>
            {gym.modalities.map((m) => (
              <ModalityTag key={m.id} modality={m} />
            ))}
          </View>
          {gym.head_instructor ? (
            <Text style={font.caption}>
              Professor(a) responsável: <Text style={styles.instructor}>{gym.head_instructor}</Text>
            </Text>
          ) : null}
          {gym.instagram ? <InstagramChip user={gym.instagram} /> : null}
        </View>

        <MapPreview location={gym.location} address={address} onOpen={() => openDirections(gym.location)} />

        {contacts.length ? (
          <View style={styles.contacts}>
            {contacts.map((c) => (
              <View key={c.label} style={{ flex: 1 }}>
                <Button title={c.label} variant="secondary" onPress={() => Linking.openURL(c.url).catch(() => Alert.alert('Não foi possível abrir.'))} />
              </View>
            ))}
          </View>
        ) : null}

        <VisitorFeeCard fee={gym} />

        {gym.house_rules ? <HouseRules text={gym.house_rules} /> : null}

        <View style={styles.block}>
          <SectionTitle>Próximos treinos</SectionTitle>
          {upcoming.isPending ? (
            <Loading />
          ) : upcoming.data?.length ? (
            upcoming.data.map((o) => (
              <OccurrenceCard key={o.id} occurrence={o} showGym={false} cta={isAthlete ? 'Ver treino e confirmar presença' : 'Ver treino'} />
            ))
          ) : (
            <Text style={font.caption}>Nenhum treino aberto marcado.</Text>
          )}
        </View>

        {gym.description ? (
          <View style={styles.block}>
            <SectionTitle>Sobre</SectionTitle>
            <Text style={font.body}>{gym.description}</Text>
          </View>
        ) : null}

        <PhotoGallery
          title="Fotos do tatame"
          target={{ gymId: gym.id }}
          ownerUserId={gym.owner_user_id}
          canAdd={isOwner}
          emptyText={isOwner ? 'Mostre o tatame: adicione fotos dos open mats.' : 'Esta academia ainda não tem fotos.'}
        />
      </ScrollView>
    </>
  );
}

function ShareButton({ message }: { message: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Compartilhar academia"
      hitSlop={12}
      onPress={() => void Share.share({ message }).catch(() => undefined)}>
      <Icon name="share" size={22} />
    </Pressable>
  );
}

function FavoriteButton({ gymId }: { gymId: string }) {
  const favorites = useFavorites();
  const toggle = useToggleFavorite(gymId);
  const isFavorite = !!favorites.data?.some((f) => f.gym.id === gymId);
  // Mostra o novo estado enquanto a requisição está em andamento
  const shown = toggle.isPending && toggle.variables !== undefined ? toggle.variables : isFavorite;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shown ? 'Remover dos favoritos' : 'Favoritar academia'}
      hitSlop={12}
      onPress={() =>
        toggle.mutate(!isFavorite, {
          onError: (e) => Alert.alert(errorMessage(e)),
        })
      }>
      <Icon name={shown ? 'heartFill' : 'heart'} color={shown ? colors.primary : colors.textPrimary} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  instructor: { fontFamily: fonts.bodySemi, color: colors.textPrimary },
  container: {
    padding: spacing.lg,
    gap: spacing.xl,
    paddingBottom: spacing.xxl * 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  cover: {
    height: 180,
    marginHorizontal: -spacing.lg,
    marginTop: -spacing.lg,
    backgroundColor: colors.surfaceElevated,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logo: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceElevated,
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  contacts: { flexDirection: 'row', gap: spacing.sm },
  block: { gap: spacing.sm },
});
