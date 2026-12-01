import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useFavorites, useGym, useOccurrenceSearch, useToggleFavorite } from '@/api/queries';
import type { Gym } from '@/api/types';
import { Icon } from '@/components/icon';
import { CATEGORY_COLOR } from '@/components/modality-picker';
import { OccurrenceCard } from '@/components/occurrence-card';
import { Badge, Button, Card, ErrorState, Loading, SectionTitle } from '@/components/ui';
import { toIsoWithOffset } from '@/lib/dates';
import { openDirections } from '@/lib/directions';
import { formatAddress } from '@/lib/format';
import { DEVICE_TZ } from '@/lib/map';
import { colors, font, spacing } from '@/lib/theme';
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
  // Data fixada na montagem: uma data nova a cada render mudaria a chave da consulta.
  const [from] = useState(() => toIsoWithOffset(new Date()));
  const upcoming = useOccurrenceSearch({ gym_id: gym.id, tz: DEVICE_TZ, date_from: from, limit: 20 });

  const contacts = [
    gym.whatsapp && { label: 'WhatsApp', url: `https://wa.me/${gym.whatsapp.replace(/\D/g, '')}` },
    gym.instagram && { label: 'Instagram', url: `https://instagram.com/${gym.instagram.replace(/^@/, '')}` },
    gym.phone && { label: 'Ligar', url: `tel:${gym.phone.replace(/[^\d+]/g, '')}` },
    gym.website && { label: 'Site', url: gym.website.startsWith('http') ? gym.website : `https://${gym.website}` },
  ].filter(Boolean) as { label: string; url: string }[];

  return (
    <>
      <Stack.Screen options={{ title: gym.name, headerRight: isAthlete ? () => <FavoriteButton gymId={gym.id} /> : undefined }} />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={{ gap: spacing.sm }}>
          <View style={styles.titleRow}>
            <Text style={[font.title, { flex: 1 }]}>{gym.name}</Text>
            {gym.is_verified ? <Badge label="Verificada" tone="success" /> : null}
          </View>
          <View style={styles.badges}>
            {gym.modalities.map((m) => (
              <View key={m.id} style={[styles.dot, { borderColor: CATEGORY_COLOR[m.category] }]}>
                <Text style={styles.dotText}>{m.name}</Text>
              </View>
            ))}
          </View>
        </View>

        <Card>
          <Text style={font.body}>{formatAddress(gym)}</Text>
          <Button title="Abrir rota" variant="secondary" onPress={() => openDirections(gym.location)} />
          {contacts.length ? (
            <View style={styles.contacts}>
              {contacts.map((c) => (
                <Button
                  key={c.label}
                  title={c.label}
                  variant="ghost"
                  onPress={() => Linking.openURL(c.url).catch(() => Alert.alert('Não foi possível abrir.'))}
                />
              ))}
            </View>
          ) : null}
        </Card>

        {gym.description ? (
          <View style={styles.block}>
            <SectionTitle>Sobre</SectionTitle>
            <Text style={font.body}>{gym.description}</Text>
          </View>
        ) : null}

        {gym.house_rules ? (
          <View style={styles.block}>
            <SectionTitle>Regras da casa</SectionTitle>
            <Text style={font.body}>{gym.house_rules}</Text>
          </View>
        ) : null}

        <View style={styles.block}>
          <SectionTitle>Próximos treinos</SectionTitle>
          {upcoming.isPending ? (
            <Loading />
          ) : upcoming.data?.length ? (
            upcoming.data.map((o) => <OccurrenceCard key={o.id} occurrence={o} showGym={false} />)
          ) : (
            <Text style={font.caption}>Nenhum treino aberto marcado.</Text>
          )}
        </View>
      </ScrollView>
    </>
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
      onPress={() => toggle.mutate(!isFavorite, { onError: (e) => Alert.alert(errorMessage(e)) })}>
      <Icon name={shown ? 'heartFill' : 'heart'} color={shown ? colors.accent : colors.text} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl * 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  dot: { borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  dotText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  contacts: { flexDirection: 'row', flexWrap: 'wrap' },
  block: { gap: spacing.sm },
});
