import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useAthleteProfile, useMyGyms } from '@/api/queries';
import { Icon } from '@/components/icon';
import { InboxButton } from '@/components/inbox-button';
import { TabScreen } from '@/components/screen';
import { FamilyTag, familyOf } from '@/components/tags';
import { Text } from '@/components/text';
import { Badge, Button, Card, Loading, SectionTitle } from '@/components/ui';
import { formatAddress } from '@/lib/format';
import { SEX_LABEL, formatGraduation } from '@/lib/grading';
import { colors, font, fonts, radius, spacing, states, TAB_BAR_CLEARANCE } from '@/lib/theme';
import { useSession } from '@/stores/session';

export default function Profile() {
  const router = useRouter();
  const isGym = useSession((s) => s.user?.role === 'gym');

  return (
    <TabScreen
      title="Perfil"
      right={
        <View style={styles.actions}>
          <InboxButton />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Configurações"
            hitSlop={4}
            onPress={() => router.push('/settings')}
            style={({ pressed }) => [styles.gear, pressed && { backgroundColor: states.surfacePressed }]}>
            <Icon name="settings" size={22} />
          </Pressable>
        </View>
      }>
      <ScrollView contentContainerStyle={styles.container}>
        {isGym ? <GymSummary /> : <AthleteSummary />}
        <Button
          title={isGym ? 'Editar academia' : 'Editar perfil'}
          onPress={() => router.push(isGym ? '/settings/gym' : '/settings/profile')}
        />
      </ScrollView>
    </TabScreen>
  );
}

function Picture({ uri, name }: { uri?: string | null; name: string }) {
  return (
    <View style={styles.picture}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <Text style={styles.initial}>{name.slice(0, 1).toUpperCase()}</Text>
      )}
    </View>
  );
}

function AthleteSummary() {
  const profile = useAthleteProfile();
  if (profile.isPending) return <Loading />;
  const p = profile.data;
  if (!p) return null;
  return (
    <Card>
      <View style={styles.head}>
        <Picture uri={p.avatar_url} name={p.full_name} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={font.heading}>{p.full_name}</Text>
          {p.city || p.neighborhood ? (
            <Text style={font.caption}>{[p.neighborhood, p.city].filter(Boolean).join(', ')}</Text>
          ) : null}
          {p.sex || p.age != null ? (
            <Text style={styles.weight}>{[p.sex ? SEX_LABEL[p.sex] : null, p.age != null ? `${p.age} anos` : null].filter(Boolean).join(' · ')}</Text>
          ) : null}
          {p.approx_weight_kg ? <Text style={styles.weight}>~{Number(p.approx_weight_kg)} kg</Text> : null}
        </View>
      </View>
      {p.bio ? <Text style={font.body}>{p.bio}</Text> : null}
      <SectionTitle>Modalidades</SectionTitle>
      {p.modalities.map((m) => (
        <View key={m.modality.id} style={styles.modality}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.modalityName}>{m.modality.name}</Text>
            <Text style={font.caption}>
              {formatGraduation(m)}
            </Text>
          </View>
          <FamilyTag family={familyOf(m.modality.category)} />
        </View>
      ))}
    </Card>
  );
}

function GymSummary() {
  const gyms = useMyGyms();
  if (gyms.isPending) return <Loading />;
  const gym = gyms.data?.[0];
  if (!gym) return null;
  return (
    <Card>
      <View style={styles.head}>
        <Picture uri={gym.logo_url} name={gym.name} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={font.heading}>{gym.name}</Text>
          {gym.is_verified ? <Badge label="Verificada" tone="success" /> : null}
        </View>
      </View>
      <Text style={font.caption}>{formatAddress(gym)}</Text>
      <Text style={font.caption}>{gym.modalities.map((m) => m.name).join(', ')}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // Mesmo tamanho do sino (44 pt) para os dois botões do cabeçalho ficarem em esquadro
  gear: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: TAB_BAR_CLEARANCE },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  picture: {
    width: 72,
    height: 72,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  initial: { fontFamily: fonts.display, fontSize: 28, color: colors.textSecondary },
  weight: { ...font.numeric, fontSize: 13, color: colors.textSecondary },
  modality: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  modalityName: { fontFamily: fonts.bodySemi, color: colors.textPrimary },
});
