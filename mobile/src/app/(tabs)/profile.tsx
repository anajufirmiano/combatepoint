import {
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Text } from '@/components/text';

import { API_URL } from '@/api/config';
import { useAthleteProfile, useMyGyms } from '@/api/queries';
import { TabScreen } from '@/components/screen';
import { Badge, Button, Card, Loading, SectionTitle } from '@/components/ui';
import { formatAddress, formatExperience } from '@/lib/format';
import { colors, font, spacing, TAB_BAR_CLEARANCE } from '@/lib/theme';
import { useSession } from '@/stores/session';

export default function Profile() {
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const isGym = user?.role === 'gym';

  const confirmSignOut = () =>
    Alert.alert('Sair da conta?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => void signOut() },
    ]);

  return (
    <TabScreen title="Perfil">
      <ScrollView contentContainerStyle={styles.container}>
        {isGym ? <GymSummary /> : <AthleteSummary />}
        <Card>
          <Text style={font.caption}>Conta</Text>
          <Text style={font.body}>{user?.email}</Text>
          <Badge label={isGym ? 'Academia' : 'Atleta'} />
        </Card>
        <Text style={styles.hint}>Edição de perfil e configurações chegam na próxima fase.</Text>
        <Button title="Sair" variant="danger" onPress={confirmSignOut} />
        {__DEV__ ? <Text style={styles.hint}>API: {API_URL}</Text> : null}
      </ScrollView>
    </TabScreen>
  );
}

function AthleteSummary() {
  const profile = useAthleteProfile();
  if (profile.isPending) return <Loading />;
  const p = profile.data;
  if (!p) return null;
  return (
    <Card>
      <Text style={font.heading}>{p.full_name}</Text>
      {p.city || p.neighborhood ? (
        <Text style={font.caption}>{[p.neighborhood, p.city].filter(Boolean).join(', ')}</Text>
      ) : null}
      {p.approx_weight_kg ? <Text style={font.caption}>~{p.approx_weight_kg} kg</Text> : null}
      <SectionTitle>Modalidades</SectionTitle>
      {p.modalities.map((m) => (
        <View key={m.modality.id} style={styles.modality}>
          <Text style={font.body}>{m.modality.name}</Text>
          <Text style={font.caption}>
            {[m.rank?.name, formatExperience(m.experience_months)].filter(Boolean).join(' · ')}
          </Text>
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
      <Text style={font.heading}>{gym.name}</Text>
      <Text style={font.caption}>{formatAddress(gym)}</Text>
      <Text style={font.caption}>{gym.modalities.map((m) => m.name).join(', ')}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: TAB_BAR_CLEARANCE },
  modality: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hint: { color: colors.borderStrong, fontSize: 12, textAlign: 'center' },
});
